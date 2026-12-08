import React from 'react';
import { Text, StyleSheet } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { 
  useAnimatedStyle, 
  useSharedValue, 
  withTiming, 
  runOnJS 
} from 'react-native-reanimated';
import { PAD_WIDTH, PAD_HEIGHT, PAD_MARGIN } from '../constants/metrics';
import { darkenColor } from '../constants/colors';
import { useStore } from '../services/store';

const Pad = React.memo(({ idx, displayNum, onPadPress, isEditMode }) => {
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
      runOnJS(onPadPress)(idx);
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
        style={[
          styles.pad,
          { backgroundColor: isPlaying ? darkenColor(baseColor) : baseColor },
          isEditMode && styles.padEditMode,
          animatedStyle
        ]}
      >
        <Text style={styles.padText}>{uri ? '🎵' : '+'}</Text>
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
  padText: { fontSize: 20, color: '#fff' },
  padNumber: { 
    position: 'absolute', 
    bottom: 4, 
    right: 6, 
    color: '#fff', 
    fontSize: 14, 
    fontWeight: 'bold', 
    opacity: 0.8 
  }
});

export default Pad;