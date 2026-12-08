import React from 'react';
import { View, Text, Modal, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';
import SilentTouchable from './SilentTouchable';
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
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.content}>
          <Text style={styles.title}>Pedaleira</Text>
          <Text style={styles.device} numberOfLines={2}>{deviceNames}</Text>
          {detectedModel && (
            <Text style={styles.detected}>
              Modelo reconhecido: {detectedModel.name} ({detectedModel.footswitches} pedais)
            </Text>
          )}

          <ScrollView style={styles.body}>
          {/* Conexão: USB é automático; Bluetooth precisa procurar e conectar uma vez */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Conexão</Text>
            <Text style={styles.sectionHint}>USB: ligue o cabo (OTG) e a pedaleira conecta sozinha.</Text>
            {bluetooth?.available && (
              <>
                <View style={styles.btHeader}>
                  <Text style={styles.btLabel}>Bluetooth</Text>
                  <SilentTouchable
                    style={styles.btButton}
                    onPress={bluetooth.scanning ? bluetooth.stopScan : bluetooth.startScan}
                  >
                    <Text style={styles.btButtonText}>{bluetooth.scanning ? 'Parar busca' : 'Procurar'}</Text>
                  </SilentTouchable>
                </View>
                {bluetooth.scanning && (
                  <View style={styles.btScanning}>
                    <ActivityIndicator size="small" color="#F39C12" />
                    <Text style={styles.sectionHint}>  Procurando pedaleiras… deixe a pedaleira ligada e perto.</Text>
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
                        <ActivityIndicator size="small" color="#F39C12" />
                      ) : (
                        <SilentTouchable
                          style={[styles.btItemButton, isConnected && styles.btItemButtonConnected]}
                          onPress={() => (isConnected ? bluetooth.disconnect(item.address) : bluetooth.connect(item.address, item.name))}
                        >
                          <Text style={styles.btItemButtonText}>{isConnected ? 'Desconectar' : 'Conectar'}</Text>
                        </SilentTouchable>
                      )}
                    </View>
                  );
                })}
              </>
            )}
          </View>

          <View style={styles.countRow}>
            <Text style={styles.countLabel}>Footswitches</Text>
            <SilentTouchable
              style={[styles.countButton, config.count <= MIN_FOOTSWITCHES && styles.disabled]}
              disabled={config.count <= MIN_FOOTSWITCHES}
              onPress={() => onChangeCount(config.count - 1)}
            >
              <Text style={styles.countButtonText}>−</Text>
            </SilentTouchable>
            <Text style={styles.countValue}>{config.count}</Text>
            <SilentTouchable
              style={[styles.countButton, config.count >= MAX_FOOTSWITCHES && styles.disabled]}
              disabled={config.count >= MAX_FOOTSWITCHES}
              onPress={() => onChangeCount(config.count + 1)}
            >
              <Text style={styles.countButtonText}>+</Text>
            </SilentTouchable>
          </View>

          <View>
            {Array.from({ length: config.count }, (_, pedal) => {
              const key = config.keys[pedal];
              const assignedPad = key !== null ? getPadForKey(midiMap, key) : null;
              const isLearning = learningIndex === pedal;
              return (
                <View key={pedal} style={[styles.pedal, isLearning && styles.pedalLearning]}>
                  <View style={styles.pedalHeader}>
                    <Text style={styles.pedalName}>Pedal {pedal + 1}</Text>
                    <Text style={styles.pedalKey}>
                      {isLearning ? 'Pise no pedal…' : key !== null ? formatTriggerKey(key) : 'não configurado'}
                    </Text>
                    <SilentTouchable
                      style={styles.learnButton}
                      onPress={() => (isLearning ? onCancelLearn() : onLearn(pedal))}
                    >
                      <Text style={styles.learnButtonText}>{isLearning ? 'Cancelar' : key !== null ? 'Refazer' : 'Configurar'}</Text>
                    </SilentTouchable>
                  </View>

                  {key !== null && !isLearning && (
                    <View style={styles.padChips}>
                      <SilentTouchable
                        style={[styles.chip, assignedPad === null && styles.chipSelected]}
                        onPress={() => onAssignPad(pedal, null)}
                      >
                        <Text style={styles.chipText}>—</Text>
                      </SilentTouchable>
                      {Array.from({ length: PAD_COUNT }, (_, pad) => (
                        <SilentTouchable
                          key={pad}
                          style={[styles.chip, !pads[pad] && styles.chipEmpty, assignedPad === pad && styles.chipSelected]}
                          onPress={() => onAssignPad(pedal, pad)}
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
            Toque em "Configurar" e pise no pedal; depois escolha o pad que ele dispara.
            O pad escolhido vale para o projeto aberto: toque em SALVAR para guardar.
          </Text>
          </ScrollView>

          <SilentTouchable style={styles.closeButton} onPress={onClose}>
            <Text style={styles.closeButtonText}>Fechar</Text>
          </SilentTouchable>
        </View>
      </View>
    </Modal>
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
  overlay: { flex: 1, backgroundColor: '#000000bb', justifyContent: 'center', alignItems: 'center' },
  content: { backgroundColor: '#2c2c2c', padding: 20, borderRadius: 10, width: '92%', maxHeight: '88%' },
  title: { color: '#fff', fontSize: 20, fontWeight: 'bold', textAlign: 'center' },
  device: { color: '#aaa', fontSize: 13, textAlign: 'center', marginTop: 4 },
  detected: { color: '#28B463', fontSize: 12, textAlign: 'center', marginTop: 2 },
  countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginVertical: 14, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#444' },
  countLabel: { color: '#fff', fontSize: 16, marginRight: 14 },
  countButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#555', justifyContent: 'center', alignItems: 'center' },
  countButtonText: { color: '#fff', fontSize: 22, fontWeight: 'bold' },
  countValue: { color: '#fff', fontSize: 20, fontWeight: 'bold', width: 44, textAlign: 'center' },
  disabled: { opacity: 0.3 },
  body: { flexGrow: 0 },
  section: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#444', marginTop: 10 },
  sectionTitle: { color: '#fff', fontSize: 15, fontWeight: 'bold', marginBottom: 4 },
  sectionHint: { color: '#999', fontSize: 12 },
  btHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
  btLabel: { color: '#fff', fontSize: 14 },
  btButton: { backgroundColor: '#007BFF', paddingVertical: 6, paddingHorizontal: 12, borderRadius: 6 },
  btButtonText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
  btScanning: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  btError: { color: '#E74C3C', fontSize: 12, marginTop: 8 },
  btItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 },
  btName: { color: '#fff', fontSize: 14, flex: 1, marginRight: 10 },
  btItemButton: { backgroundColor: '#28B463', paddingVertical: 6, paddingHorizontal: 10, borderRadius: 6 },
  btItemButtonConnected: { backgroundColor: '#555' },
  btItemButtonText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
  pedal: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#444' },
  pedalLearning: { backgroundColor: '#F39C1222' },
  pedalHeader: { flexDirection: 'row', alignItems: 'center' },
  pedalName: { color: '#fff', fontSize: 15, fontWeight: 'bold', width: 70 },
  pedalKey: { color: '#aaa', fontSize: 13, flex: 1 },
  learnButton: { backgroundColor: '#F39C12', paddingVertical: 6, paddingHorizontal: 10, borderRadius: 6 },
  learnButtonText: { color: '#000', fontSize: 12, fontWeight: 'bold' },
  padChips: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 },
  chip: { width: 28, height: 28, borderRadius: 6, backgroundColor: '#444', justifyContent: 'center', alignItems: 'center', marginRight: 4, marginTop: 4 },
  chipEmpty: { opacity: 0.45 },
  chipSelected: { backgroundColor: '#28B463', opacity: 1 },
  chipText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
  hint: { color: '#888', fontSize: 11, marginTop: 10, textAlign: 'center' },
  closeButton: { marginTop: 14, alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 25, borderRadius: 8, backgroundColor: '#E74C3C' },
  closeButtonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
});
