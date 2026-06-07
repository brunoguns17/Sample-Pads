import React from 'react';
import { View, Text, TouchableOpacity, Modal, ScrollView, TextInput, Button, StyleSheet } from 'react-native';

export default function ProjectModal({ visible, onClose, allProjects, newProjectName, setNewProjectName, handleCreateProject, handleLoadProject, handleDeleteProject }) {
  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={styles.modalOverlay}>
        <View style={styles.projectModalContent}>
          <Text style={styles.modalTitle}>Gerenciar Projetos</Text>
          <ScrollView style={styles.projectList}>
            {Object.keys(allProjects).map(name => (
              <View key={name} style={styles.projectItem}>
                <Text style={styles.projectItemText}>{name}</Text>
                <View style={styles.projectItemButtons}>
                  <TouchableOpacity style={styles.loadButton} onPress={() => handleLoadProject(name)}>
                    <Text style={styles.projectButtonText}>Carregar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.deleteButton} onPress={() => handleDeleteProject(name)}>
                    <Text style={styles.projectButtonText}>Deletar</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </ScrollView>
          <View style={styles.createProjectSection}>
            <TextInput 
              style={styles.input} 
              placeholder="Nome do Novo Projeto" 
              placeholderTextColor="#999" 
              value={newProjectName} 
              onChangeText={setNewProjectName} 
            />
            <Button title="Criar Novo Projeto" onPress={handleCreateProject} color="#28B463" />
          </View>
          <TouchableOpacity style={styles.modalCloseButton} onPress={onClose}>
            <Text style={styles.modalCloseButtonText}>Fechar</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: { flex: 1, backgroundColor: '#000000bb', justifyContent: 'center', alignItems: 'center' },
  modalTitle: { fontSize: 20, fontWeight: 'bold', marginBottom: 15, color: '#fff' },
  projectModalContent: { backgroundColor: '#2c2c2c', padding: 20, borderRadius: 10, width: '90%', maxHeight: '80%' },
  projectList: { maxHeight: '50%', marginBottom: 20 },
  projectItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#444' },
  projectItemText: { color: '#fff', fontSize: 16, flex: 1 },
  projectItemButtons: { flexDirection: 'row' },
  loadButton: { backgroundColor: '#007BFF', paddingVertical: 5, paddingHorizontal: 10, borderRadius: 5, marginRight: 10 },
  deleteButton: { backgroundColor: '#E74C3C', paddingVertical: 5, paddingHorizontal: 10, borderRadius: 5 },
  projectButtonText: { color: '#fff', fontSize: 12 },
  createProjectSection: { marginTop: 10, borderTopWidth: 1, borderTopColor: '#444', paddingTop: 15 },
  input: { backgroundColor: '#555', color: '#fff', padding: 10, borderRadius: 5, marginBottom: 10 },
  modalCloseButton: { marginTop: 20, alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 25, borderRadius: 8, backgroundColor: '#E74C3C' },
  modalCloseButtonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' }
});