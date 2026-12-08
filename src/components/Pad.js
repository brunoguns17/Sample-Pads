import React from 'react';
import { Text, StyleSheet } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { 
  useAnimatedStyle, 
  useSharedValue, 
  withTiming
} from 'react-native-reanimated';
import { PAD_WIDTH, PAD_HEIGHT, PAD_MARGIN, PAD_ICON_FONT, PAD_NUMBER_FONT } from '../constants/layout';
import { darkenColor } from '../constants/colors';
import { useStore } from '../services/store';
import Waveform from './Waveform';

// Área da forma de onda dentro do pad (deixa espaço para o número no canto)
const WAVE_WIDTH = Math.round(PAD_WIDTH * 0.82);
const WAVE_HEIGHT = Math.round(PAD_HEIGHT * 0.52);

const Pad = React.memo(({ idx, displayNum, onPadPress, isEditMode, midiActive }) => {
  const uri = useStore(state => state.pads[idx]);
  const baseColor = useStore(state => state.padColors[idx]);
  const isPlaying = useStore(state => state.playingIndex === idx);
  
  // SharedValue para controlar a opacidade manualmente
  const opacity = useSharedValue(1);

  const tapGesture = Gesture.Tap()
    .onBegin(() => {
      // Efeito visual: reduz a opacidade instantaneamente ao tocar
      opacity.value = withTiming(0.4, { duration: 50 });
      // Disparo imediato: toca o som (modo normal) ou abre o menu (modo edição)
      onPadPress(idx);
    })
    .onFinalize(() => {
      // Retorna a opacidade ao normal quando soltar
      opacity.value = withTiming(1, { duration: 150 });
    })
    .runOnJS(true);

  // Aplica a opacidade na animação
  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <GestureDetector gesture={tapGesture}>
      <Animated.View
        // Identificação para os testes no aparelho (tests/e2e) e leitores de tela: "selected" = tocando
        testID={`pad-${displayNum}`}
        accessibilityState={{ selected: isPlaying }}
        style={[
          styles.pad,
          { backgroundColor: isPlaying ? darkenColor(baseColor) : baseColor },
          // Borda tracejada só no modo edição com MIDI ligado; com MIDI desligado o pad fica com a aparência normal
          isEditMode && midiActive && styles.padEditMode,
          animatedStyle
        ]}
      >
        {uri
          ? <Waveform uri={uri} width={WAVE_WIDTH} height={WAVE_HEIGHT} />
          : <Text style={styles.padText}>+</Text>}
        <Text style={styles.padNumber}>{displayNum}</Text>
      </Animated.View>
    </GestureDetector>
  );
});

const styles = StyleSheet.create({
  pad: { 
    width: PAD_WIDTH, 
    height: PAD_HEIGHT, 
    margin: PAD_MARGIN, 
    borderRadius: 10, 
    justifyContent: 'center', 
    alignItems: 'center' 
  },
  padEditMode: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#F39C12'
  },
  padText: { fontSize: PAD_ICON_FONT, color: '#fff' },
  padNumber: { 
    position: 'absolute', 
    bottom: 4, 
    right: 6, 
    color: '#fff', 
    fontSize: PAD_NUMBER_FONT, 
    fontWeight: 'bold', 
    opacity: 0.8 
  }
});

export default Pad;