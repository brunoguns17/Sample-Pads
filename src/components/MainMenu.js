import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Modal, StyleSheet, Animated, Image, useWindowDimensions } from 'react-native';
import SilentTouchable from './SilentTouchable';
import { Icon } from './ui';
import SlideToggle from './SlideToggle';
import { useStore } from '../services/store';
import { colors, space, radius, type, TOUCH_MIN, ICON } from '../constants/theme';

/**
 * Menu do botão ☰: gaveta que entra pela esquerda com as opções do app.
 * items: [{ key, icon, label, detail, onPress }] ou, para chave liga/desliga, [{ key, icon, label, detail, toggle: { value, onValueChange } }]
 */
export default function MainMenu({ visible, onClose, items }) {
  const { width } = useWindowDimensions();
  const panelWidth = Math.min(320, Math.round(width * 0.8));
  const slide = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(visible);
  const currentProjectName = useStore((state) => state.currentProjectName);

  useEffect(() => {
    if (visible) setMounted(true);
    Animated.timing(slide, { toValue: visible ? 1 : 0, duration: visible ? 220 : 160, useNativeDriver: true })
      .start(({ finished }) => { if (finished && !visible) setMounted(false); });
  }, [visible, slide]);

  const translateX = slide.interpolate({ inputRange: [0, 1], outputRange: [-panelWidth, 0] });

  // Fecha o menu e então abre a opção escolhida
  const choose = (onPress) => {
    onClose();
    onPress();
  };

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, { opacity: slide }]}>
          <SilentTouchable style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} accessibilityLabel="Fechar menu" />
        </Animated.View>

        <Animated.View style={[styles.panel, { width: panelWidth, transform: [{ translateX }] }]}>
          <View style={styles.header}>
            <Image source={require('../../assets/logo-header.png')} style={styles.logo} />
            <Text style={styles.project} numberOfLines={1}>
              {currentProjectName ? `Projeto: ${currentProjectName}` : 'Nenhum projeto aberto'}
            </Text>
          </View>

          <View style={styles.list}>
            {items.map((item) => (
              <SilentTouchable
                key={item.key}
                testID={`menu-${item.key}`}
                style={styles.item}
                // Chave: liga/desliga sem fechar o menu; opção: fecha e abre a janela
                onPress={() => (item.toggle ? item.toggle.onValueChange(!item.toggle.value) : choose(item.onPress))}
                activeOpacity={0.6}
                accessibilityRole={item.toggle ? 'switch' : 'button'}
                accessibilityState={item.toggle ? { checked: !!item.toggle.value } : undefined}
              >
                <View style={styles.iconWrap}>
                  <Icon name={item.icon} family={item.iconFamily} size={ICON.md} color={colors.primary} />
                </View>
                <View style={styles.itemText}>
                  <Text style={styles.itemLabel}>{item.label}</Text>
                  {item.detail ? <Text style={styles.itemDetail} numberOfLines={1}>{item.detail}</Text> : null}
                </View>
                {item.toggle
                  ? <SlideToggle value={item.toggle.value} onValueChange={item.toggle.onValueChange} accessibilityLabel={item.label} />
                  : <Icon name="chevron-right" size={18} color={colors.textMuted} />}
              </SilentTouchable>
            ))}
          </View>

          <SilentTouchable style={styles.close} onPress={onClose} accessibilityRole="button" activeOpacity={0.6}>
            <Icon name="x" size={ICON.sm} color={colors.textSecondary} style={styles.closeIcon} />
            <Text style={styles.closeText}>Fechar</Text>
          </SilentTouchable>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrim: { backgroundColor: colors.scrim },
  panel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.surface,
    borderRightWidth: 1,
    borderRightColor: colors.border,
    borderTopRightRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
    paddingTop: space.xxl + space.lg,
    paddingBottom: space.xl,
    paddingHorizontal: space.lg,
  },
  header: { paddingBottom: space.lg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  logo: { width: 150, height: 56, resizeMode: 'contain', alignSelf: 'flex-start' },
  project: { ...type.caption, marginTop: space.sm },
  list: { marginTop: space.md },
  item: { flexDirection: 'row', alignItems: 'center', minHeight: TOUCH_MIN + 8, paddingVertical: space.sm, borderRadius: radius.md },
  iconWrap: { width: 40, height: 40, borderRadius: radius.sm, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginRight: space.md },
  itemText: { flex: 1 },
  itemLabel: { ...type.label },
  itemDetail: { ...type.caption, marginTop: 1 },
  // Logo abaixo das opções (perto do polegar), não no rodapé da tela
  close: { marginTop: space.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: TOUCH_MIN, borderRadius: radius.md, backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border },
  closeIcon: { marginRight: space.sm },
  closeText: { ...type.label, fontSize: 15 },
});
