import React from 'react';
import { View, Text, Modal, StyleSheet, ActivityIndicator } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import SilentTouchable from './SilentTouchable';
import { colors, space, radius, type, TOUCH_MIN, ICON } from '../constants/theme';

/**
 * Ícone vetorial (Feather, traço fino no estilo Lucide). Decorativo: fora da leitura de tela.
 * family="mci" usa o Material Community Icons, para ícones que o Feather não tem (conector MIDI, USB).
 */
export function Icon({ name, size = ICON.md, color = colors.text, style, family }) {
  const Glyph = family === 'mci' ? MaterialCommunityIcons : Feather;
  return (
    <Glyph
      name={name}
      size={size}
      color={color}
      style={style}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}

/**
 * Janela (modal) padrão: fundo escurecido, cartão com título e botão "Fechar" no rodapé.
 * dismissOnScrim = tocar fora fecha (menus curtos).
 */
export function Sheet({
  visible, onClose, title, subtitle, children, footer, width = '90%', maxWidth = 460,
  animationType = 'fade', dismissOnScrim = false, closeLabel = 'Fechar', maxHeight = '88%',
}) {
  const card = (
    <View style={[styles.card, { width, maxWidth, maxHeight }]} onStartShouldSetResponder={dismissOnScrim ? () => true : undefined}>
      {title ? <Text style={styles.title} accessibilityRole="header">{title}</Text> : null}
      {subtitle ? <Text style={styles.subtitle} numberOfLines={2}>{subtitle}</Text> : null}
      {children}
      {footer !== undefined ? footer : (
        <Button label={closeLabel} variant="secondary" onPress={onClose} style={styles.footerButton} />
      )}
    </View>
  );
  return (
    <Modal visible={visible} transparent animationType={animationType} onRequestClose={onClose} statusBarTranslucent>
      {dismissOnScrim ? (
        <SilentTouchable style={styles.scrim} activeOpacity={1} onPress={onClose} accessible={false}>
          {card}
        </SilentTouchable>
      ) : (
        <View style={styles.scrim}>{card}</View>
      )}
    </Modal>
  );
}

const VARIANTS = {
  primary: { bg: colors.primary, fg: colors.onPrimary },
  secondary: { bg: colors.surfaceRaised, fg: colors.text, border: colors.border },
  success: { bg: colors.success, fg: colors.onColor },
  danger: { bg: colors.danger, fg: colors.onColor },
  warning: { bg: colors.warning, fg: colors.onWarning },
  ghost: { bg: 'transparent', fg: colors.text },
  dangerGhost: { bg: 'transparent', fg: colors.danger },
};

/** Botão com rótulo (e ícone opcional). Altura mínima de 48 dp. */
export function Button({
  label, onPress, variant = 'primary', icon, disabled, loading, compact, style, textStyle, accessibilityLabel, testID,
}) {
  const v = VARIANTS[variant] || VARIANTS.primary;
  return (
    <SilentTouchable
      testID={testID}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      style={[
        styles.button,
        compact && styles.buttonCompact,
        { backgroundColor: v.bg },
        v.border && { borderWidth: 1, borderColor: v.border },
        (disabled && !loading) && styles.disabled,
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={v.fg} style={label ? styles.iconGap : null} /> : null}
      {!loading && icon ? <Icon name={icon} size={compact ? ICON.sm : ICON.sm + 2} color={v.fg} style={label ? styles.iconGap : null} /> : null}
      {label ? <Text style={[styles.buttonText, compact && styles.buttonTextCompact, { color: v.fg }, textStyle]}>{label}</Text> : null}
    </SilentTouchable>
  );
}

/** Título de seção em caixa alta. */
export function SectionLabel({ children, style }) {
  return <Text style={[styles.section, style]} accessibilityRole="header">{children}</Text>;
}

/** Linha de ajuste: rótulo + descrição à esquerda, controle à direita. */
export function SettingRow({ label, detail, children, labelStyle }) {
  return (
    <View style={styles.row}>
      <View style={styles.rowText}>
        <Text style={[styles.rowLabel, labelStyle]}>{label}</Text>
        {detail ? <Text style={styles.rowDetail}>{detail}</Text> : null}
      </View>
      {children}
    </View>
  );
}

const TONES = {
  success: { bg: colors.successSoft, bar: colors.success },
  danger: { bg: colors.dangerSoft, bar: colors.danger },
  neutral: { bg: colors.surfaceRaised, bar: colors.textMuted },
};

/** Cartão de resultado/retorno (barra colorida à esquerda indica o tom; o texto diz o que aconteceu). */
export function ResultCard({ tone = 'success', title, children, style }) {
  const t = TONES[tone] || TONES.neutral;
  return (
    <View style={[styles.result, { backgroundColor: t.bg, borderLeftColor: t.bar }, style]} accessibilityLiveRegion="polite">
      {title ? <Text style={styles.resultTitle}>{title}</Text> : null}
      {children}
    </View>
  );
}

export const uiStyles = StyleSheet.create({
  caption: { ...type.caption, marginTop: space.xs },
  mono: { ...type.mono },
  resultText: { ...type.body, marginTop: space.xs },
  resultMono: { ...type.caption, ...type.mono, color: colors.text, marginTop: 2 },
  resultNote: { ...type.caption, marginTop: space.sm },
  undoButton: { alignSelf: 'flex-start', marginTop: space.md },
});

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: colors.scrim, justifyContent: 'center', alignItems: 'center' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.xl,
  },
  title: { ...type.title, textAlign: 'center' },
  subtitle: { ...type.caption, textAlign: 'center', marginTop: space.xs },
  footerButton: { marginTop: space.lg },
  button: {
    minHeight: TOUCH_MIN,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonCompact: { minHeight: 40, paddingHorizontal: space.md, borderRadius: radius.sm },
  buttonText: { fontSize: 16, fontWeight: '700', letterSpacing: 0.2 },
  buttonTextCompact: { fontSize: 14 },
  iconGap: { marginRight: space.sm },
  disabled: { opacity: 0.4 },
  section: { ...type.section, marginTop: space.xl, marginBottom: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: space.md, minHeight: TOUCH_MIN },
  rowText: { flex: 1, marginRight: space.md },
  rowLabel: { ...type.label },
  rowDetail: { ...type.caption, marginTop: 2 },
  result: { marginTop: space.md, padding: space.md, borderRadius: radius.md, borderLeftWidth: 4 },
  resultTitle: { ...type.label },
});
