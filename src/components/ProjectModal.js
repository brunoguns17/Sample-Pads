import React from 'react';
import { View, Text, ScrollView, TextInput, StyleSheet } from 'react-native';
import SilentTouchable from './SilentTouchable';
import { Sheet, Button, Icon, SectionLabel } from './ui';
import { useStore } from '../services/store';
import { colors, space, radius, type, TOUCH_MIN } from '../constants/theme';

export default function ProjectModal({ visible, onClose, allProjects, newProjectName, setNewProjectName, handleCreateProject, handleLoadProject, handleDeleteProject }) {
  const currentProjectName = useStore((state) => state.currentProjectName);
  const names = Object.keys(allProjects);

  return (
    <Sheet visible={visible} onClose={onClose} title="Projetos" animationType="slide" maxWidth={480}>
      <SectionLabel>SALVOS</SectionLabel>
      <ScrollView style={styles.list} contentContainerStyle={names.length === 0 && styles.emptyWrap}>
        {names.length === 0 && (
          <Text style={styles.empty}>Nenhum projeto ainda. Crie o primeiro abaixo.</Text>
        )}
        {names.map((name, i) => {
          const isOpen = name === currentProjectName;
          return (
            <View key={name} style={[styles.item, i < names.length - 1 && styles.itemDivider]}>
              <Icon name="folder" size={20} color={isOpen ? colors.primary : colors.textMuted} style={styles.itemIcon} />
              <View style={styles.itemText}>
                <Text style={styles.itemName} numberOfLines={1}>{name}</Text>
                {isOpen && <Text style={styles.itemOpen}>Aberto agora</Text>}
              </View>
              <Button label="Carregar" variant={isOpen ? 'secondary' : 'primary'} compact onPress={() => handleLoadProject(name)} />
              <SilentTouchable
                style={styles.deleteButton}
                onPress={() => handleDeleteProject(name)}
                accessibilityRole="button"
                accessibilityLabel={`Deletar ${name}`}
                hitSlop={4}
              >
                <Icon name="trash-2" size={20} color={colors.danger} />
              </SilentTouchable>
            </View>
          );
        })}
      </ScrollView>

      <SectionLabel>NOVO PROJETO</SectionLabel>
      <TextInput
        style={styles.input}
        placeholder="Nome do novo projeto"
        placeholderTextColor={colors.textMuted}
        value={newProjectName}
        onChangeText={setNewProjectName}
        accessibilityLabel="Nome do novo projeto"
        returnKeyType="done"
        onSubmitEditing={handleCreateProject}
      />
      <Button label="CRIAR NOVO PROJETO" icon="plus" variant="success" onPress={handleCreateProject} style={styles.create} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { maxHeight: 260, flexGrow: 0, backgroundColor: colors.surfaceRaised, borderRadius: radius.md },
  emptyWrap: { padding: space.lg },
  empty: { ...type.caption, textAlign: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', minHeight: TOUCH_MIN + 8, paddingLeft: space.md, paddingRight: space.xs },
  itemDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  itemIcon: { marginRight: space.md },
  itemText: { flex: 1, marginRight: space.sm },
  itemName: { ...type.label },
  itemOpen: { ...type.caption, color: colors.primary, marginTop: 1 },
  deleteButton: { width: TOUCH_MIN, height: TOUCH_MIN, alignItems: 'center', justifyContent: 'center', marginLeft: space.xs },
  input: {
    ...type.body,
    minHeight: TOUCH_MIN,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
  },
  create: { marginTop: space.md },
});
