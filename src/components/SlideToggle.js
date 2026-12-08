import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet } from 'react-native';
import SilentTouchable from './SilentTouchable';

const TRACK_WIDTH = 46;
const TRACK_HEIGHT = 26;
const KNOB_SIZE = 20;
const KNOB_TRAVEL = TRACK_WIDTH - KNOB_SIZE - 6;

// Chave deslizante (liga/desliga) sem o clique do sistema, no lugar do Switch nativo
export default function SlideToggle({ value, onValueChange, activeColor = '#28B463' }) {
  const position = useRef(new Animated.Value(value ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(position, { toValue: value ? 1 : 0, duration: 150, useNativeDriver: false }).start();
  }, [value, position]);

  const backgroundColor = position.interpolate({ inputRange: [0, 1], outputRange: ['#444', activeColor] });
  const translateX = position.interpolate({ inputRange: [0, 1], outputRange: [0, KNOB_TRAVEL] });

  return (
    <SilentTouchable activeOpacity={0.8} onPress={() => onValueChange(!value)} hitSlop={8}>
      <Animated.View style={[styles.track, { backgroundColor }]}>
        <Animated.View style={[styles.knob, { transform: [{ translateX }] }]} />
      </Animated.View>
    </SilentTouchable>
  );
}

const styles = StyleSheet.create({
  track: { width: TRACK_WIDTH, height: TRACK_HEIGHT, borderRadius: TRACK_HEIGHT / 2, padding: 3, justifyContent: 'center' },
  knob: { width: KNOB_SIZE, height: KNOB_SIZE, borderRadius: KNOB_SIZE / 2, backgroundColor: '#fff' },
});
