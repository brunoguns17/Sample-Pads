import React from 'react';
import { View, Text, Modal, StyleSheet } from 'react-native';
import SilentTouchable from './SilentTouchable';

// Menu de opções do pad (modo edição). Substitui o Alert, que no Android mostra no máximo 3 botões.
export default function PadMenuModal({ padIndex, midiNote, midiSupported, onSelectColor, onMidiLearn, onRemove, onClose }) {
  const visible = padIndex !== null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <SilentTouchable style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <View style={styles.menu}>
          <Text style={styles.title}>Pad {visible ? padIndex + 1 : ''}</Text>

          <SilentTouchable style={styles.option} onPress={onSelectColor}>
            <Text style={styles.optionText}>🎨  Selecionar cor</Text>
          </SilentTouchable>

          {midiSupported && (
            <SilentTouchable style={styles.option} onPress={onMidiLearn}>
              <Text style={styles.optionText}>Mapear MIDI</Text>
              {midiNote !== null && (
                <Text style={styles.optionDetail}>{midiNote === 'não mapeado' ? midiNote : `atual: ${midiNote}`}</Text>
              )}
            </SilentTouchable>
          )}

          <SilentTouchable style={styles.option} onPress={onRemove}>
            <Text style={[styles.optionText, styles.destructive]}>🗑  Remover música</Text>
          </SilentTouchable>

          <SilentTouchable style={styles.cancel} onPress={onClose}>
            <Text style={styles.cancelText}>Cancelar</Text>
          </SilentTouchable>
        </View>
      </SilentTouchable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: '#000000bb', justifyContent: 'center', alignItems: 'center' },
  menu: { width: '80%', backgroundColor: '#2c2c2c', borderRadius: 10, padding: 20 },
  title: { color: '#fff', fontSize: 20, fontWeight: 'bold', textAlign: 'center', marginBottom: 10 },
  option: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#444' },
  optionText: { color: '#fff', fontSize: 16 },
  optionDetail: { color: '#999', fontSize: 12, marginTop: 2 },
  destructive: { color: '#E74C3C' },
  cancel: { marginTop: 15, alignSelf: 'center', padding: 10 },
  cancelText: { color: '#007BFF', fontSize: 16 },
});
