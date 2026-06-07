import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native'; 
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useSharedValue, useAnimatedStyle, runOnJS } from 'react-native-reanimated';
import { PAD_WIDTH, PAD_MARGIN, MASTER_TOTAL_HEIGHT, FADER_TRACK_HEIGHT, KNOB_HEIGHT, FADER_MAX_TRAVEL, DB_LEVELS, DB_LABELS } from '../constants/metrics';
import { useStore } from '../services/store';

export default function MasterMixer({ onVolumeChange }) {
  const [displayVolume, setDisplayVolume] = useState(1.0);
  
  const faderYPosition = useStore((state) => state.faderYPosition);
  const setFaderYPosition = useStore((state) => state.setFaderYPosition);
  
  const faderY = useSharedValue(0);
  const contextY = useSharedValue(0);

  useEffect(() => {
    // CORREÇÃO 1: Adicionado fallback (?? 0) para evitar valores undefined do Zustand
    const safePosition = faderYPosition ?? 0;
    faderY.value = safePosition;
    
    const ratio = safePosition / FADER_MAX_TRAVEL;
    const segment = Math.floor(ratio * (DB_LEVELS.length - 1));
    const segmentProgress = (ratio * (DB_LEVELS.length - 1)) - segment;

    let currentDb = segment >= DB_LEVELS.length - 1 
      ? DB_LEVELS[DB_LEVELS.length - 1] 
      : DB_LEVELS[segment] + (DB_LEVELS[segment + 1] - DB_LEVELS[segment]) * segmentProgress;
      
    const rawVolume = currentDb <= -90 ? 0 : Math.pow(10, currentDb / 20);
    const finalVolume = Math.max(0, Math.min(1.0, rawVolume));
    
    setDisplayVolume(finalVolume);
    onVolumeChange(finalVolume);
  }, [faderYPosition]);

  const updateRealTimeVolume = (vol) => {
    setDisplayVolume(vol);
    onVolumeChange(vol);
  };

  const saveFinalPosition = (newY) => {
    setFaderYPosition(newY);
  };

  const panGesture = Gesture.Pan()
    .onStart(() => { contextY.value = faderY.value; })
    .onUpdate((event) => {
      let newY = Math.max(0, Math.min(contextY.value + event.translationY, FADER_MAX_TRAVEL));
      faderY.value = newY;

      const ratio = newY / FADER_MAX_TRAVEL;
      const segment = Math.floor(ratio * (DB_LEVELS.length - 1));
      const segmentProgress = (ratio * (DB_LEVELS.length - 1)) - segment;

      let currentDb = segment >= DB_LEVELS.length - 1 
        ? DB_LEVELS[DB_LEVELS.length - 1] 
        : DB_LEVELS[segment] + (DB_LEVELS[segment + 1] - DB_LEVELS[segment]) * segmentProgress;
        
      const rawVolume = currentDb <= -90 ? 0 : Math.pow(10, currentDb / 20);
      
      runOnJS(updateRealTimeVolume)(Math.max(0, Math.min(1.0, rawVolume)));
    })
    .onFinalize(() => {
      runOnJS(saveFinalPosition)(faderY.value);
    });

  // CORREÇÃO 2: Adicionado fallback (?? 0) direto no estilo animado
  const animatedKnobStyle = useAnimatedStyle(() => ({ transform: [{ translateY: faderY.value ?? 0 }] }));

  return (
    <View style={styles.masterMixerContainer}>
      <View style={styles.masterHeaderBg}><Text style={styles.masterTitle}>MASTER</Text></View>
      <View style={styles.mixerBodyRow}>
        <View style={styles.dbScaleLabels}>
          {DB_LABELS.map((label, idx) => (
            <View key={idx} style={[styles.labelWrapper, { top: (idx / (DB_LABELS.length - 1)) * FADER_MAX_TRAVEL }]}>
              <Text style={styles.scaleText}>{label} -</Text>
            </View>
          ))}
        </View>
        <View style={styles.faderTrackContainer}>
          <View style={styles.faderCenterLine} />
          <GestureDetector gesture={panGesture}>
            <Animated.View style={[styles.faderKnob, animatedKnobStyle]}>
              <View style={styles.faderCenterNotch} />
            </Animated.View>
          </GestureDetector>
        </View>
      </View>
      <View style={styles.currentDbDisplay}>
        <Text style={styles.currentDbValue}>
          {displayVolume <= 0.001 ? '-inf' : (20 * Math.log10(displayVolume) >= -0.1 ? "0.0" : (20 * Math.log10(displayVolume)).toFixed(1))}
        </Text>
        <Text style={styles.currentDbUnit}>dB</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  masterMixerContainer: { width: PAD_WIDTH, height: MASTER_TOTAL_HEIGHT, margin: PAD_MARGIN, backgroundColor: '#141414', borderRadius: 10, overflow: 'hidden', borderWidth: 1.5, borderColor: '#222' },
  masterHeaderBg: { width: '100%', height: 24, backgroundColor: '#1c1e20', justifyContent: 'center', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#000' },
  masterTitle: { color: '#aaa', fontSize: 9, fontWeight: 'bold' },
  mixerBodyRow: { flex: 1, flexDirection: 'row', paddingHorizontal: 2, marginTop: 4 },
  dbScaleLabels: { width: '50%', height: FADER_MAX_TRAVEL, marginTop: KNOB_HEIGHT / 2, position: 'relative' },
  labelWrapper: { position: 'absolute', right: 5, width: 60, alignItems: 'flex-end', transform: [{ translateY: -6 }] },
  scaleText: { color: '#666', fontSize: 9, fontWeight: 'bold', fontFamily: 'monospace', textAlign: 'right' },
  faderTrackContainer: { width: '50%', height: FADER_TRACK_HEIGHT, alignItems: 'center', position: 'relative' },
  faderCenterLine: { position: 'absolute', width: 3, height: '100%', backgroundColor: '#000', borderRadius: 2 },
  
  // CORREÇÃO 3: Adicionado "elevation: 5" para renderizar corretamente a sobreposição no Android
  faderKnob: { position: 'absolute', top: 0, width: '90%', height: KNOB_HEIGHT, backgroundColor: '#e0e0e0', borderRadius: 4, borderWidth: 2, borderColor: '#111', justifyContent: 'center', alignItems: 'center', zIndex: 15, elevation: 5 },
  
  faderCenterNotch: { width: '100%', height: 3, backgroundColor: '#ff0033' },
  currentDbDisplay: { width: '100%', height: 26, backgroundColor: '#050505', justifyContent: 'center', alignItems: 'center', flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#151515' },
  currentDbValue: { color: '#00ff66', fontSize: 10, fontWeight: 'bold', fontFamily: 'monospace' },
  currentDbUnit: { color: '#555', fontSize: 7, marginLeft: 2, fontWeight: 'bold' }
});