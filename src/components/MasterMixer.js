import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useSharedValue, useAnimatedStyle, useFrameCallback, runOnJS, withTiming } from 'react-native-reanimated';
import { MIXER_WIDTH, PAD_MARGIN, MASTER_TOTAL_HEIGHT, FADER_TRACK_HEIGHT, KNOB_HEIGHT, KNOB_WIDTH, FADER_MAX_TRAVEL } from '../constants/layout';
import { FADER_LABELS, positionToDb, dbToPosition, dbToGain, formatDb } from '../constants/fader';
import { useStore } from '../services/store';
import SilentTouchable from './SilentTouchable';
import { meterState } from '../services/meter';

// dB <-> posição vertical do botão (0 = topo = 0 dB)
const dbToY = (db) => {
  'worklet';
  return (1 - dbToPosition(db)) * FADER_MAX_TRAVEL;
};
// Medidor (estilo Reaper): sobe na hora, desce a 24 dB/s; marca de pico segura 1 s
// (o motor nativo já manda o nível atrasado pela latência da saída, casando com o ouvido)
const METER_RELEASE_DB_PER_S = 24;
const PEAK_HOLD_MS = 1000;
const PEAK_RELEASE_DB_PER_S = 30;
const METER_FLOOR_DB = -90;

const gainToDb = (gain) => {
  'worklet';
  return gain > 0 ? 20 * Math.log10(gain) : -Infinity;
};

// Um canal do medidor: barra colorida (verde/amarelo/vermelho) coberta de cima para baixo,
// com o LED de clip em cima (fica aceso até zerar)
function MeterBar({ level, peak, clipped }) {
  const coverStyle = useAnimatedStyle(() => ({ height: (1 - dbToPosition(level.value)) * FADER_MAX_TRAVEL }));
  const peakStyle = useAnimatedStyle(() => ({
    top: (1 - dbToPosition(peak.value)) * FADER_MAX_TRAVEL,
    opacity: peak.value > METER_FLOOR_DB ? 1 : 0,
  }));
  return (
    <View style={styles.meterColumn}>
    <View style={[styles.clipLed, clipped && styles.clipLedOn]} />
    <View style={styles.meterBar}>
      <View style={[styles.meterZone, { top: 0, height: METER_RED_HEIGHT, backgroundColor: '#e8332b' }]} />
      <View style={[styles.meterZone, { top: METER_RED_HEIGHT, height: METER_YELLOW_HEIGHT, backgroundColor: '#e8d22b' }]} />
      <View style={[styles.meterZone, { top: METER_RED_HEIGHT + METER_YELLOW_HEIGHT, bottom: 0, backgroundColor: '#2fc94a' }]} />
      <Animated.View style={[styles.meterCover, coverStyle]} />
      <Animated.View style={[styles.meterPeak, peakStyle]} />
    </View>
    </View>
  );
}

// Faixas de cor alinhadas à escala (como no Reaper): vermelho acima de 0 dBFS (clip),
// amarelo de -6 a 0, verde abaixo
const METER_RED_HEIGHT = (1 - dbToPosition(0)) * FADER_MAX_TRAVEL;
const METER_YELLOW_HEIGHT = (dbToPosition(0) - dbToPosition(-6)) * FADER_MAX_TRAVEL;

const yToDb = (y) => {
  'worklet';
  const db = positionToDb(1 - y / FADER_MAX_TRAVEL);
  // 2 casas bastam (é o que aparece) e evita mandar o mesmo volume várias vezes
  return db === -Infinity ? db : Math.round(db * 100) / 100;
};

/**
 * Fader MASTER no estilo do Reaper:
 * - arrasta em qualquer ponto da faixa (o botão acompanha o dedo, sem pular);
 * - toque duplo em cima do fader (trilha/botão) volta para 0 dB; na escala e nos medidores não faz nada;
 * - escala +12 / +6 / 0 / -6 / ... / -54 / -inf, com mais precisão perto do 0;
 * - medidor estéreo com o nível real da saída; passou de 0 dBFS = clip: os LEDs acendem e o topo
 *   mostra o maior pico (toque nele para zerar, como no Reaper).
 * O volume é salvo no projeto em dB (masterDb).
 */
export default function MasterMixer({ onVolumeChange }) {
  const masterDb = useStore((state) => state.masterDb);
  const setMasterDb = useStore((state) => state.setMasterDb);
  const [displayDb, setDisplayDb] = useState(masterDb);

  const knobY = useSharedValue(dbToY(masterDb));
  const startY = useSharedValue(0);
  const lastDb = useSharedValue(masterDb);
  // Início (x) da trilha do fader dentro da área de toque: o toque duplo só vale dali para a direita
  const trackLeft = useSharedValue(0);

  // --- Medidor: anima na thread de interface só enquanto há som (ou caindo até zerar) ---
  const levelL = useSharedValue(-Infinity);
  const levelR = useSharedValue(-Infinity);
  const peakL = useSharedValue(-Infinity);
  const peakR = useSharedValue(-Infinity);
  const holdUntilL = useSharedValue(0);
  const holdUntilR = useSharedValue(0);
  const isPlaying = useStore((state) => state.playingIndex !== null);
  const clip = useStore((state) => state.clip);
  const resetClip = useStore((state) => state.resetClip);

  const meterFrame = useFrameCallback((frame) => {
    'worklet';
    const now = frame.timestamp;
    const dt = (frame.timeSincePreviousFrame ?? 16) / 1000;
    // Pico real da saída (já com o ganho do fader), atualizado pelo motor ~30x/s
    const targetL = gainToDb(meterState.left.value);
    const targetR = gainToDb(meterState.right.value);
    const step = (level, target) => {
      'worklet';
      if (target >= level.value) level.value = target;
      else level.value = Math.max(target, level.value - METER_RELEASE_DB_PER_S * dt);
      if (level.value < METER_FLOOR_DB) level.value = -Infinity;
    };
    const stepPeak = (peak, holdUntil, level) => {
      'worklet';
      if (level.value >= peak.value) {
        peak.value = level.value;
        holdUntil.value = now + PEAK_HOLD_MS;
      } else if (now > holdUntil.value) {
        peak.value = peak.value - PEAK_RELEASE_DB_PER_S * dt;
        if (peak.value < METER_FLOOR_DB) peak.value = -Infinity;
      }
    };
    step(levelL, targetL);
    step(levelR, targetR);
    stepPeak(peakL, holdUntilL, levelL);
    stepPeak(peakR, holdUntilR, levelR);
    // Parado e zerado: desliga a animação (não gasta bateria/CPU com o app parado)
    if (!meterState.playing.value && meterState.left.value === 0 && meterState.right.value === 0
      && levelL.value === -Infinity && levelR.value === -Infinity
      && peakL.value === -Infinity && peakR.value === -Infinity) {
      runOnJS(stopMeterFrames)();
    }
  }, false);

  function stopMeterFrames() {
    meterFrame.setActive(false);
  }

  useEffect(() => {
    if (isPlaying) meterFrame.setActive(true);
  }, [isPlaying]); // eslint-disable-line react-hooks/exhaustive-deps

  const applyDb = useCallback((db) => {
    setDisplayDb(db);
    onVolumeChange(dbToGain(db));
  }, [onVolumeChange]);

  // Projeto carregado (ou valor salvo ao soltar o fader): posiciona o botão e aplica o volume
  useEffect(() => {
    knobY.value = dbToY(masterDb);
    lastDb.value = masterDb;
    applyDb(masterDb);
  }, [masterDb]); // eslint-disable-line react-hooks/exhaustive-deps

  const pan = Gesture.Pan()
    .activeOffsetY([-2, 2])
    .onStart(() => {
      startY.value = knobY.value;
    })
    .onUpdate((event) => {
      const y = Math.min(FADER_MAX_TRAVEL, Math.max(0, startY.value + event.translationY));
      knobY.value = y;
      const db = yToDb(y);
      if (db !== lastDb.value) {
        lastDb.value = db;
        runOnJS(applyDb)(db);
      }
    })
    .onEnd((event) => {
      // Movimento rápido: o último deslocamento pode chegar só no evento de soltar
      const y = Math.min(FADER_MAX_TRAVEL, Math.max(0, startY.value + event.translationY));
      knobY.value = y;
      const db = yToDb(y);
      if (db !== lastDb.value) {
        lastDb.value = db;
        runOnJS(applyDb)(db);
      }
      runOnJS(setMasterDb)(db);
    });

  // Toque duplo em cima do fader: volta para 0 dB (como o duplo clique no Reaper)
  const resetTap = Gesture.Tap()
    .numberOfTaps(2)
    .maxDelay(300)
    .onEnd((event, success) => {
      if (!success) return;
      if (event.x < trackLeft.value) return; // na escala ou nos medidores: ignora
      // Posição do 0 dB na escala (o topo é +12 dB)
      knobY.value = withTiming(dbToY(0), { duration: 120 });
      lastDb.value = 0;
      runOnJS(applyDb)(0);
      runOnJS(setMasterDb)(0);
    });

  const gesture = Gesture.Race(pan, resetTap);

  const knobStyle = useAnimatedStyle(() => ({ transform: [{ translateY: knobY.value }] }));

  return (
    <View style={styles.container}>
      {/* Topo: nome, ou o maior pico acima de 0 dBFS em vermelho (toque para zerar) */}
      <SilentTouchable
        style={[styles.header, clip && styles.headerClip]}
        activeOpacity={0.7}
        onPress={resetClip}
        disabled={!clip}
        hitSlop={{ top: 6 }}
      >
        <Text style={[styles.title, clip && styles.titleClip]}>{clip ? `CLIP +${clip.db.toFixed(1)}` : 'MASTER'}</Text>
      </SilentTouchable>

      <GestureDetector gesture={gesture}>
        <View style={styles.body} hitSlop={{ left: 6, right: 6 }}>
          {/* Escala com marcas, posicionada pela mesma curva do volume */}
          <View style={styles.scale}>
            {FADER_LABELS.map((db) => {
              const top = KNOB_HEIGHT / 2 + (1 - dbToPosition(db)) * FADER_MAX_TRAVEL;
              const unity = db === 0;
              return (
                <View key={String(db)} style={[styles.scaleMark, { top }]}>
                  <Text style={[styles.scaleText, unity && styles.scaleTextUnity]}>
                    {db === -Infinity ? 'inf' : db > 0 ? `+${db}` : String(db)}
                  </Text>
                  <View style={[styles.tick, unity && styles.tickUnity]} />
                </View>
              );
            })}
          </View>

          <View style={styles.meters}>
            <MeterBar level={levelL} peak={peakL} clipped={!!clip?.left} />
            <MeterBar level={levelR} peak={peakR} clipped={!!clip?.right} />
          </View>

          <View style={styles.track} onLayout={(e) => { trackLeft.value = e.nativeEvent.layout.x; }}>
            <View style={styles.groove} />
            <Animated.View style={[styles.knob, knobStyle]}>
              <View style={styles.knobGrip} />
              <View style={styles.knobLine} />
              <View style={styles.knobGrip} />
            </Animated.View>
          </View>
        </View>
      </GestureDetector>

      <View style={styles.readout}>
        <Text style={styles.readoutText}>{formatDb(displayDb)}</Text>
      </View>
    </View>
  );
}

const SCALE_WIDTH = 26;
const CLIP_LED_SPACE = 7;

const styles = StyleSheet.create({
  container: {
    width: MIXER_WIDTH, height: MASTER_TOTAL_HEIGHT, margin: PAD_MARGIN,
    backgroundColor: '#1b1b1b', borderRadius: 8, overflow: 'hidden', borderWidth: 1, borderColor: '#2c2c2c',
  },
  header: {
    height: 24, backgroundColor: '#262626', justifyContent: 'center', alignItems: 'center',
    borderBottomWidth: 1, borderBottomColor: '#0e0e0e',
  },
  headerClip: { backgroundColor: '#c0201a' },
  title: { color: '#b0b0b0', fontSize: 9, fontWeight: 'bold', letterSpacing: 1 },
  titleClip: { color: '#fff', letterSpacing: 0 },
  body: { flex: 1, flexDirection: 'row', marginTop: 4 },

  scale: { width: SCALE_WIDTH, height: FADER_TRACK_HEIGHT },
  scaleMark: {
    position: 'absolute', right: 0, flexDirection: 'row', alignItems: 'center',
    transform: [{ translateY: -6 }], height: 12,
  },
  scaleText: { color: '#7a7a7a', fontSize: 8, fontFamily: 'monospace', marginRight: 2 },
  scaleTextUnity: { color: '#d8d8d8', fontWeight: 'bold' },
  tick: { width: 4, height: 1, backgroundColor: '#5a5a5a' },
  tickUnity: { width: 6, backgroundColor: '#d8d8d8' },

  // O LED de clip ocupa o espaço acima do topo da escala (meio botão do fader)
  meters: { flexDirection: 'row', marginTop: KNOB_HEIGHT / 2 - CLIP_LED_SPACE, marginLeft: 2 },
  meterColumn: { marginRight: 2 },
  clipLed: { width: 4, height: CLIP_LED_SPACE - 2, marginBottom: 2, backgroundColor: '#3a1210' },
  clipLedOn: { backgroundColor: '#ff3b30' },
  meterBar: { width: 4, height: FADER_MAX_TRAVEL, backgroundColor: '#000', overflow: 'hidden' },
  meterZone: { position: 'absolute', left: 0, right: 0 },
  meterCover: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: '#0b0b0b' },
  meterPeak: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: '#fff' },

  track: { flex: 1, height: FADER_TRACK_HEIGHT, alignItems: 'center' },
  groove: {
    position: 'absolute', top: KNOB_HEIGHT / 2 - 2, bottom: KNOB_HEIGHT / 2 - 2, width: 6,
    backgroundColor: '#070707', borderRadius: 3, borderWidth: 1, borderColor: '#333',
  },
  // Botão do fader no estilo do Reaper: tampa cinza com relevo e linha central
  knob: {
    position: 'absolute', top: 0, width: KNOB_WIDTH, height: KNOB_HEIGHT, borderRadius: 4,
    backgroundColor: '#a3a3a3', borderWidth: 1,
    borderTopColor: '#dcdcdc', borderLeftColor: '#bdbdbd', borderRightColor: '#5e5e5e', borderBottomColor: '#4a4a4a',
    justifyContent: 'space-evenly', alignItems: 'center', elevation: 4,
  },
  knobGrip: { width: '70%', height: 1, backgroundColor: '#c4c4c4' },
  knobLine: { width: '100%', height: 2, backgroundColor: '#1a1a1a' },

  readout: {
    height: 26, backgroundColor: '#0d0d0d', justifyContent: 'center', alignItems: 'center',
    borderTopWidth: 1, borderTopColor: '#000',
  },
  readoutText: { color: '#d0d0d0', fontSize: 10, fontWeight: 'bold', fontFamily: 'monospace' },
});
