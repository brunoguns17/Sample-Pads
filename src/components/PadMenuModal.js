import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import SilentTouchable from './SilentTouchable';
import { Sheet, Icon } from './ui';
import { colors, space, radius, type, TOUCH_MIN } from '../constants/theme';

// Menu de opções do pad (modo edição). Substitui o Alert, que no Android mostra no máximo 3 botões.
export default function PadMenuModal({ padIndex, midiNote, midiSupported, padGainText, onSelectColor, onVolume, onMidiLearn, onRemove, onClose }) {
  const visible = padIndex !== null;

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={`Pad ${visible ? padIndex + 1 : ''}`}
      width="84%"
      maxWidth={420}
      dismissOnScrim
      closeLabel="Cancelar"
    >
      <View style={styles.list}>
        <Option icon="droplet" label="Selecionar cor" onPress={onSelectColor} />
        <Option icon="volume-2" label="Volume do pad" detail={padGainText ? `atual: ${padGainText}` : null} onPress={onVolume} />
        {midiSupported && (
          <Option
            icon="sliders"
            label="Mapear MIDI"
            detail={midiNote !== null ? (midiNote === 'não mapeado' ? midiNote : `atual: ${midiNote}`) : null}
            onPress={onMidiLearn}
          />
        )}
        <Option icon="trash-2" label="Remover música" onPress={onRemove} destructive last />
      </View>
    </Sheet>
  );
}

function Option({ icon, label, detail, onPress, destructive, last }) {
  const tint = destructive ? colors.danger : colors.text;
  return (
    <SilentTouchable
      style={[styles.option, !last && styles.optionDivider]}
      onPress={onPress}
      activeOpacity={0.6}
      accessibilityRole="button"
    >
      <View style={[styles.iconWrap, destructive && styles.iconWrapDanger]}>
        <Icon name={icon} color={destructive ? colors.danger : colors.primary} />
      </View>
      <View style={styles.optionText}>
        <Text style={[styles.optionLabel, { color: tint }]}>{label}</Text>
        {detail ? <Text style={styles.optionDetail}>{detail}</Text> : null}
      </View>
      <Icon name="chevron-right" size={18} color={colors.textMuted} />
    </SilentTouchable>
  );
}

const styles = StyleSheet.create({
  list: { marginTop: space.lg, backgroundColor: colors.surfaceRaised, borderRadius: radius.md, overflow: 'hidden' },
  option: { flexDirection: 'row', alignItems: 'center', minHeight: TOUCH_MIN + 8, paddingHorizontal: space.md, paddingVertical: space.sm },
  optionDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  iconWrap: { width: 36, height: 36, borderRadius: radius.sm, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginRight: space.md },
  iconWrapDanger: { backgroundColor: colors.dangerSoft },
  optionText: { flex: 1 },
  optionLabel: { ...type.label },
  optionDetail: { ...type.caption, marginTop: 2 },
});
