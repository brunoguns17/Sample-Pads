import React, { useEffect } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Button } from './ui';
import { colors, space, radius, type } from '../constants/theme';
import { useStore } from '../services/store';
import { formatPadGain } from '../constants/padGain';

const VISIBLE_MS = 6000;

/**
 * Aviso no rodapé quando um sample novo é normalizado ao ser adicionado ("Normalizar ao adicionar"),
 * com "Desfazer" (volta ao volume original do arquivo). Some sozinho depois de alguns segundos.
 */
export default function NormalizeNotice() {
  const notice = useStore((state) => state.normalizeNotice);
  const normTarget = useStore((state) => state.normTarget);
  const setNotice = useStore((state) => state.setNormalizeNotice);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(null), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [notice, setNotice]);

  if (!notice) return null;

  const undo = () => {
    useStore.getState().setPadGain(notice.index, notice.before);
    setNotice(null);
  };

  return (
    <View style={styles.box} pointerEvents="box-none" accessibilityLiveRegion="polite">
      <View style={styles.textBlock}>
        <Text style={styles.title}>Pad {notice.index + 1} normalizado ({normTarget} LUFS)</Text>
        <Text style={styles.detail}>
          {formatPadGain(notice.before)} → {formatPadGain(notice.after)}{notice.limited ? '  (limitado pelo pico)' : ''}
        </Text>
      </View>
      <Button label="Desfazer" variant="danger" compact onPress={undo} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    bottom: space.xxl + space.sm,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4,
    borderLeftColor: colors.success,
    borderRadius: radius.md,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    elevation: 8,
  },
  textBlock: { flex: 1, marginRight: space.md },
  title: { ...type.label, fontSize: 15 },
  detail: { ...type.caption, ...type.mono, color: colors.text, marginTop: 2 },
});
