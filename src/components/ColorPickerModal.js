import React from 'react';
import { View, Text, Modal, StyleSheet } from 'react-native';
import SilentTouchable from './SilentTouchable';
import { COLOR_OPTIONS } from '../constants/colors';

export default function ColorPickerModal({ visible, onClose, onApplyColor }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.colorPicker}>
          <Text style={styles.modalTitle}>Escolha uma Cor</Text>
          <View style={styles.colorGrid}>
            {COLOR_OPTIONS.map((color, idx) => (
              <SilentTouchable 
                key={idx} 
                style={[styles.colorOption, { backgroundColor: color }]} 
                onPress={() => onApplyColor(color)} 
              />
            ))}
          </View>
          <SilentTouchable onPress={onClose}>
            <Text style={styles.cancelButton}>Cancelar</Text>
          </SilentTouchable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: { flex: 1, backgroundColor: '#000000bb', justifyContent: 'center', alignItems: 'center' },
  modalTitle: { fontSize: 20, fontWeight: 'bold', marginBottom: 15, color: '#fff' },
  cancelButton: { marginTop: 20, color: '#007BFF', fontSize: 16, padding: 10 },
  colorPicker: { backgroundColor: '#333', padding: 20, borderRadius: 10, alignItems: 'center' },
  colorGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  colorOption: { width: 35, height: 35, margin: 5, borderRadius: 5, borderWidth: 1, borderColor: '#555' }
});