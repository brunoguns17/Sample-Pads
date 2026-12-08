import React from 'react';
import { View, StyleSheet } from 'react-native';
import SilentTouchable from './SilentTouchable';
import { Sheet } from './ui';
import { COLOR_OPTIONS } from '../constants/colors';
import { colors, space, radius } from '../constants/theme';

export default function ColorPickerModal({ visible, onClose, onApplyColor }) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Cor do pad" closeLabel="Cancelar" width="86%" maxWidth={400} dismissOnScrim>
      <View style={styles.colorGrid}>
        {COLOR_OPTIONS.map((color, idx) => (
          <SilentTouchable
            key={idx}
            style={[styles.colorOption, { backgroundColor: color }]}
            onPress={() => onApplyColor(color)}
            activeOpacity={0.6}
            accessibilityRole="button"
            accessibilityLabel={`Cor ${idx + 1}`}
            hitSlop={2}
          />
        ))}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  colorGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: space.lg },
  colorOption: { width: 44, height: 44, margin: space.xs + 2, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border },
});
