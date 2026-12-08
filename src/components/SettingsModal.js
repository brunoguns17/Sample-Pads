import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import SilentTouchable from './SilentTouchable';
import SlideToggle from './SlideToggle';
import { Sheet, Button, SectionLabel, SettingRow, ResultCard, uiStyles } from './ui';
import { colors, space, radius, type, TOUCH_MIN } from '../constants/theme';
import { useStore } from '../services/store';
import { StorageService } from '../services/storage';
import { normalizeAllPads } from '../services/normalize';
import { LUFS_TARGETS, PEAK_CEILING_DB, formatPadGain } from '../constants/padGain';

/**
 * Ajustes do app: normalização dos samples e interrupções do sistema ("Não perturbe").
 * dnd = retorno do useDoNotDisturb.
 */
export default function SettingsModal({ visible, onClose, dnd }) {
  const autoNormalize = useStore((state) => state.autoNormalize);
  const setAutoNormalize = useStore((state) => state.setAutoNormalize);
  const padCount = useStore((state) => state.pads.filter(Boolean).length);
  const normTarget = useStore((state) => state.normTarget);
  const normLimitPeak = useStore((state) => state.normLimitPeak);
  const normEnabled = useStore((state) => state.normEnabled);
  const [progress, setProgress] = useState(null); // { done, total } durante a normalização
  // Resultado da última normalização: { done, failed, limited, target, pads, previousGains, undone }
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (visible) {
      setResult(null);
      dnd.refresh();
    }
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleAutoNormalize = (value) => {
    setAutoNormalize(value);
    StorageService.setAutoNormalize(value).catch(() => {});
  };

  // Liga/desliga, alvo e limite: preferência do app (valem para todos os projetos)
  const setNormOptions = (changes) => {
    const { setNormTarget, setNormLimitPeak, setNormEnabled } = useStore.getState();
    const next = { enabled: normEnabled, target: normTarget, limitPeak: normLimitPeak, ...changes };
    setNormEnabled(next.enabled);
    setNormTarget(next.target);
    setNormLimitPeak(next.limitPeak);
    StorageService.setNormalizeOptions(next).catch(() => {});
  };

  // Desfazer: volta os volumes de antes da normalização
  const undo = () => {
    if (!result || result.undone) return;
    useStore.getState().setPadGains(result.previousGains);
    setResult({ ...result, undone: true });
  };

  const normalizeAll = async () => {
    if (progress) return;
    setResult(null);
    setProgress({ done: 0, total: padCount });
    try {
      const summary = await normalizeAllPads((d, total) => setProgress({ done: d, total }));
      setResult({ ...summary, target: normTarget, undone: false });
    } finally {
      setProgress(null);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Ajustes" maxWidth={480}>
      <ScrollView style={styles.scroll}>
        <SectionLabel style={styles.firstSection}>NORMALIZAÇÃO (LOUDNESS)</SectionLabel>
        <View style={styles.group}>
          <SettingRow
            label="Normalizar"
            detail={normEnabled
              ? 'Todos os pads com o mesmo volume percebido.'
              : 'Desligado: os pads ficam no volume que estão; sample novo entra no volume original.'}
          >
            <SlideToggle value={normEnabled} onValueChange={(value) => setNormOptions({ enabled: value })} accessibilityLabel="Normalizar" />
          </SettingRow>

          {normEnabled && (<>
            <Text style={styles.groupLabel}>Alvo</Text>
            <View style={styles.targets}>
              {LUFS_TARGETS.map((t) => {
                const selected = t.value === normTarget;
                return (
                  <SilentTouchable
                    key={t.value}
                    style={[styles.target, selected && styles.targetSelected]}
                    onPress={() => setNormOptions({ target: t.value })}
                    activeOpacity={0.6}
                    accessibilityRole="radio"
                    accessibilityState={{ selected, checked: selected }}
                  >
                    <Text style={[styles.targetValue, selected && styles.targetValueSelected]}>{t.value} LUFS</Text>
                    <Text style={[styles.targetLabel, selected && styles.targetLabelSelected]} numberOfLines={2}>{t.label}</Text>
                  </SilentTouchable>
                );
              })}
            </View>

            <View style={styles.divider} />
            <SettingRow
              label={`Limitar o pico em ${PEAK_CEILING_DB} dB`}
              detail={`Evita clipar: se o pico passaria de ${PEAK_CEILING_DB} dB, o pad fica um pouco abaixo do alvo`}
            >
              <SlideToggle value={normLimitPeak} onValueChange={(value) => setNormOptions({ limitPeak: value })} accessibilityLabel="Limitar o pico" />
            </SettingRow>

            <View style={styles.divider} />
            <SettingRow label="Normalizar ao adicionar" detail={`Sample novo num pad já entra em ${normTarget} LUFS`}>
              <SlideToggle value={autoNormalize} onValueChange={toggleAutoNormalize} accessibilityLabel="Normalizar ao adicionar" />
            </SettingRow>
          </>)}
        </View>

        {normEnabled && (<>
          <Button
            label={progress ? `Analisando ${Math.min(progress.done + 1, progress.total)} de ${progress.total}…` : 'Normalizar todos os pads'}
            icon="bar-chart-2"
            variant="primary"
            onPress={normalizeAll}
            loading={!!progress}
            disabled={padCount === 0}
            style={styles.normalizeAll}
          />
          {!result && (
            <Text style={styles.hint}>Ajusta o volume de cada pad deste projeto para {normTarget} LUFS. O arquivo não é alterado.</Text>
          )}
          {result && <NormalizeResult result={result} onUndo={undo} />}
        </>)}

        <SectionLabel>INTERRUPÇÕES (DESTE PROJETO)</SectionLabel>
        <View style={styles.group}>
          <SettingRow
            label="Silenciar ligações e notificações"
            detail={dnd.hasProject
              ? 'Com este projeto aberto, ligações, notificações, alarmes e sons do sistema não tocam ("Não perturbe"). Ao sair do app, volta tudo como estava. Fica salvo no projeto.'
              : 'Abra um projeto para escolher. Sem projeto aberto, nada é silenciado.'}
          >
            {dnd.hasProject && <SlideToggle value={dnd.silence} onValueChange={dnd.setSilence} accessibilityLabel="Silenciar ligações e notificações" />}
          </SettingRow>
          {dnd.auto && !dnd.canChange && (<>
            <View style={styles.divider} />
            <SettingRow label='Falta permitir o acesso ao "Não perturbe"' labelStyle={styles.warn}>
              <Button label="Permitir" variant="success" compact onPress={dnd.requestAccess} />
            </SettingRow>
          </>)}
          {dnd.auto && dnd.canChange && (<>
            <View style={styles.divider} />
            <View style={styles.status}>
              <View style={[styles.statusDot, { backgroundColor: dnd.active ? colors.success : colors.warning }]} />
              <Text style={[styles.statusText, { color: dnd.active ? colors.success : colors.warning }]}>
                {dnd.active ? 'Silenciado agora' : 'Não silenciado'}
              </Text>
            </View>
          </>)}
        </View>
        <Text style={styles.hint}>
          Quando um pad toca, outros apps de música pausam. Notificações não abaixam o volume e o som não para sozinho.
        </Text>
      </ScrollView>
    </Sheet>
  );
}

/** Quadro com o resultado da normalização (cada pad: antes -> depois) e o botão Desfazer. */
function NormalizeResult({ result, onUndo }) {
  const { done, failed, limited, target, pads, undone } = result;
  const ok = done > 0;
  return (
    <ResultCard
      tone={undone ? 'neutral' : ok ? 'success' : 'danger'}
      title={undone ? 'Normalização desfeita' : ok ? 'Normalização concluída' : 'Nenhum pad foi normalizado'}
    >
      {!undone && ok && (
        <Text style={uiStyles.resultText}>
          {done} {done === 1 ? 'pad ajustado' : 'pads ajustados'} para {target} LUFS
        </Text>
      )}
      {undone && <Text style={uiStyles.resultText}>Os pads voltaram ao volume de antes.</Text>}
      {!undone && pads.map((p) => (
        <Text key={p.index} style={uiStyles.resultMono}>
          Pad {p.index + 1}: {formatPadGain(p.before)} → {formatPadGain(p.after)}{p.limited ? '  (limitado pelo pico)' : ''}
        </Text>
      ))}
      {!undone && limited > 0 && (
        <Text style={uiStyles.resultNote}>
          {limited} {limited === 1 ? 'ficou' : 'ficaram'} um pouco abaixo do alvo para o pico não passar de {PEAK_CEILING_DB} dB.
        </Text>
      )}
      {failed > 0 && (
        <Text style={uiStyles.resultNote}>
          {failed} {failed === 1 ? 'arquivo não pôde' : 'arquivos não puderam'} ser analisado{failed === 1 ? '' : 's'}.
        </Text>
      )}
      {ok && <Text style={uiStyles.resultNote}>Toque em SALVAR para guardar no projeto.</Text>}
      {ok && !undone && (
        <Button label="Desfazer" variant="danger" compact onPress={onUndo} style={uiStyles.undoButton} />
      )}
    </ResultCard>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, marginTop: space.sm },
  firstSection: { marginTop: space.md },
  group: { backgroundColor: colors.surfaceRaised, borderRadius: radius.md, paddingHorizontal: space.md },
  groupLabel: { ...type.caption, color: colors.textMuted, marginTop: space.xs },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  targets: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: space.sm, marginBottom: space.sm },
  target: {
    width: '32%',
    minHeight: 56,
    marginBottom: space.sm,
    paddingVertical: space.sm,
    paddingHorizontal: space.xs,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  targetSelected: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  targetValue: { ...type.label, fontSize: 14, color: colors.textSecondary },
  targetValueSelected: { color: colors.text },
  targetLabel: { fontSize: 11, color: colors.textMuted, textAlign: 'center', marginTop: 2 },
  targetLabelSelected: { color: colors.textSecondary },
  normalizeAll: { marginTop: space.md },
  hint: { ...type.caption, color: colors.textMuted, marginTop: space.sm },
  warn: { color: colors.warning },
  status: { flexDirection: 'row', alignItems: 'center', minHeight: TOUCH_MIN - 8 },
  statusDot: { width: 8, height: 8, borderRadius: 4, marginRight: space.sm },
  statusText: { ...type.label, fontSize: 15 },
});
