import React from 'react';
import { View, Text, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';
import SilentTouchable from './SilentTouchable';
import { Sheet, Button, Icon, SectionLabel } from './ui';
import { colors, space, radius, type, TOUCH_MIN } from '../constants/theme';
import { PAD_COUNT } from '../constants/metrics';
import { MIN_FOOTSWITCHES, MAX_FOOTSWITCHES } from '../constants/footswitch';
import { formatTriggerKey, getPadForKey } from '../constants/midi';

/**
 * Configuração da pedaleira: quantidade de footswitches, o que cada pedal envia (aprendido pisando nele)
 * e qual pad cada pedal dispara. Pisar no pad que já está tocando para esse pad.
 */
export default function FootswitchModal({
  visible, onClose, devices, detectedModel, config, midiMap, pads, learningIndex,
  onChangeCount, onLearn, onCancelLearn, onAssignPad, bluetooth,
}) {
  const deviceNames = devices.length > 0 ? devices.map((d) => d.name).join(', ') : 'Nenhum MIDI conectado';

  return (
    <Sheet visible={visible} onClose={onClose} title="MIDI CONFIG" subtitle={deviceNames} animationType="slide" width="92%" maxWidth={520}>
      {detectedModel && (
        <Text style={styles.detected}>
          Modelo reconhecido: {detectedModel.name} ({detectedModel.footswitches} footswitches)
        </Text>
      )}

      <ScrollView style={styles.body}>
        {/* Conexão: USB é automático; Bluetooth precisa procurar e conectar uma vez */}
        <SectionLabel style={styles.firstSection}>CONEXÃO</SectionLabel>
        <View style={styles.group}>
          <View style={styles.usbRow}>
            <Icon name="link" size={18} color={colors.textSecondary} style={styles.inlineIcon} />
            <Text style={styles.sectionHint}>USB: ligue o cabo (OTG) e o controlador conecta sozinho.</Text>
          </View>
          {bluetooth?.available && (
            <>
              <View style={styles.divider} />
              <View style={styles.btHeader}>
                <Icon name="bluetooth" size={18} color={colors.textSecondary} style={styles.inlineIcon} />
                <Text style={styles.btLabel}>Bluetooth</Text>
                <Button
                  label={bluetooth.scanning ? 'Parar busca' : 'Procurar'}
                  icon={bluetooth.scanning ? 'x' : 'search'}
                  variant={bluetooth.scanning ? 'secondary' : 'primary'}
                  compact
                  onPress={bluetooth.scanning ? bluetooth.stopScan : bluetooth.startScan}
                />
              </View>
              {bluetooth.scanning && (
                <View style={styles.btScanning}>
                  <ActivityIndicator size="small" color={colors.warning} />
                  <Text style={[styles.sectionHint, styles.scanText]}>Procurando controladores MIDI… deixe o controlador ligado e perto.</Text>
                </View>
              )}
              {bluetooth.error && <Text style={styles.btError}>{bluetooth.error}</Text>}
              {mergeBluetoothList(bluetooth, devices).map((item) => {
                const isConnected = bluetooth.connected.includes(item.address);
                const isConnecting = bluetooth.connecting === item.address;
                return (
                  <View key={item.address} style={styles.btItem}>
                    <Text style={styles.btName} numberOfLines={1}>{item.name}</Text>
                    {isConnecting ? (
                      <ActivityIndicator size="small" color={colors.warning} />
                    ) : (
                      <Button
                        label={isConnected ? 'Desconectar' : 'Conectar'}
                        variant={isConnected ? 'secondary' : 'success'}
                        compact
                        onPress={() => (isConnected ? bluetooth.disconnect(item.address) : bluetooth.connect(item.address, item.name))}
                      />
                    )}
                  </View>
                );
              })}
            </>
          )}
        </View>

        <SectionLabel>CONFIGURAÇÃO MIDI</SectionLabel>
        <View style={styles.countRow}>
          <Text style={styles.countLabel}>Footswitches</Text>
          <SilentTouchable
            style={[styles.countButton, config.count <= MIN_FOOTSWITCHES && styles.disabled]}
            disabled={config.count <= MIN_FOOTSWITCHES}
            onPress={() => onChangeCount(config.count - 1)}
            accessibilityRole="button"
            accessibilityLabel="Menos footswitches"
          >
            <Icon name="minus" size={20} />
          </SilentTouchable>
          <Text style={styles.countValue}>{config.count}</Text>
          <SilentTouchable
            style={[styles.countButton, config.count >= MAX_FOOTSWITCHES && styles.disabled]}
            disabled={config.count >= MAX_FOOTSWITCHES}
            onPress={() => onChangeCount(config.count + 1)}
            accessibilityRole="button"
            accessibilityLabel="Mais footswitches"
          >
            <Icon name="plus" size={20} />
          </SilentTouchable>
        </View>

        <View style={styles.group}>
          {Array.from({ length: config.count }, (_, pedal) => {
            const key = config.keys[pedal];
            const assignedPad = key !== null ? getPadForKey(midiMap, key) : null;
            const isLearning = learningIndex === pedal;
            return (
              <View key={pedal} style={[styles.pedal, pedal > 0 && styles.pedalDivider, isLearning && styles.pedalLearning]}>
                <View style={styles.pedalHeader}>
                  <View style={styles.pedalText}>
                    <Text style={styles.pedalName}>Footswitch {pedal + 1}</Text>
                    <Text style={[styles.pedalKey, isLearning && styles.pedalKeyLearning]}>
                      {isLearning ? 'Pise no footswitch…' : key !== null ? formatTriggerKey(key) : 'não configurado'}
                    </Text>
                  </View>
                  <Button
                    label={isLearning ? 'Cancelar' : key !== null ? 'Refazer' : 'Configurar'}
                    variant={isLearning ? 'secondary' : 'warning'}
                    compact
                    onPress={() => (isLearning ? onCancelLearn() : onLearn(pedal))}
                  />
                </View>

                {key !== null && !isLearning && (
                  <View style={styles.padChips}>
                    <SilentTouchable
                      style={[styles.chip, assignedPad === null && styles.chipSelected]}
                      onPress={() => onAssignPad(pedal, null)}
                      accessibilityRole="radio"
                      accessibilityLabel="Nenhum pad"
                      accessibilityState={{ checked: assignedPad === null }}
                    >
                      <Text style={styles.chipText}>—</Text>
                    </SilentTouchable>
                    {Array.from({ length: PAD_COUNT }, (_, pad) => (
                      <SilentTouchable
                        key={pad}
                        style={[styles.chip, !pads[pad] && styles.chipEmpty, assignedPad === pad && styles.chipSelected]}
                        onPress={() => onAssignPad(pedal, pad)}
                        accessibilityRole="radio"
                        accessibilityLabel={`Pad ${pad + 1}`}
                        accessibilityState={{ checked: assignedPad === pad }}
                      >
                        <Text style={styles.chipText}>{pad + 1}</Text>
                      </SilentTouchable>
                    ))}
                  </View>
                )}
              </View>
            );
          })}
        </View>

        <Text style={styles.hint}>
          Toque em "Configurar" e pise no footswitch; depois escolha o pad que ele dispara.
          O pad escolhido vale para o projeto aberto: toque em SALVAR para guardar.
        </Text>
      </ScrollView>
    </Sheet>
  );
}

/** Encontrados na busca + os já conectados (que não aparecem na busca por já estarem em uso). */
function mergeBluetoothList(bluetooth, devices) {
  const list = [...bluetooth.found];
  bluetooth.connected.forEach((address) => {
    if (!list.some((d) => d.address === address)) {
      const name = devices.find((d) => d.type === 'bluetooth')?.name || address;
      list.unshift({ address, name });
    }
  });
  return list;
}

const styles = StyleSheet.create({
  detected: { ...type.caption, color: colors.success, textAlign: 'center', marginTop: space.xs },
  body: { flexGrow: 0, marginTop: space.sm },
  firstSection: { marginTop: space.md },
  group: { backgroundColor: colors.surfaceRaised, borderRadius: radius.md, paddingHorizontal: space.md, overflow: 'hidden' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  inlineIcon: { marginRight: space.sm },
  usbRow: { flexDirection: 'row', alignItems: 'center', minHeight: TOUCH_MIN },
  sectionHint: { ...type.caption, flex: 1 },
  btHeader: { flexDirection: 'row', alignItems: 'center', minHeight: TOUCH_MIN + 8 },
  btLabel: { ...type.label, flex: 1 },
  btScanning: { flexDirection: 'row', alignItems: 'center', paddingBottom: space.sm },
  scanText: { marginLeft: space.sm },
  btError: { ...type.caption, color: colors.danger, paddingBottom: space.sm },
  btItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: TOUCH_MIN + 4, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  btName: { ...type.body, flex: 1, marginRight: space.md },
  countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: space.md },
  countLabel: { ...type.label, marginRight: space.lg },
  countButton: { width: TOUCH_MIN, height: TOUCH_MIN, borderRadius: TOUCH_MIN / 2, backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border, justifyContent: 'center', alignItems: 'center' },
  countValue: { ...type.title, ...type.mono, width: 52, textAlign: 'center' },
  disabled: { opacity: 0.3 },
  pedal: { paddingVertical: space.md },
  pedalDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pedalLearning: { backgroundColor: colors.warningSoft, marginHorizontal: -space.md, paddingHorizontal: space.md },
  pedalHeader: { flexDirection: 'row', alignItems: 'center' },
  pedalText: { flex: 1, marginRight: space.md },
  pedalName: { ...type.label },
  pedalKey: { ...type.caption, marginTop: 2 },
  pedalKeyLearning: { color: colors.warning },
  padChips: { flexDirection: 'row', flexWrap: 'wrap', marginTop: space.sm },
  chip: { width: 40, height: 40, borderRadius: radius.sm, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, justifyContent: 'center', alignItems: 'center', marginRight: space.xs + 2, marginTop: space.xs + 2 },
  chipEmpty: { opacity: 0.45 },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary, opacity: 1 },
  chipText: { ...type.label, fontSize: 14 },
  hint: { ...type.caption, color: colors.textMuted, marginTop: space.md, textAlign: 'center' },
});
