#!/usr/bin/env bash
# Teste de ponta a ponta no emulador/celular via adb (Git Bash no Windows, ou bash no Linux/macOS).
# Pré-requisito: app instalado e aberto num projeto com sample no pad 1.
# Uso: bash tests/e2e/android-smoke.sh
set -u
export MSYS_NO_PATHCONV=1
ADB="${ADB:-$LOCALAPPDATA/Android/Sdk/platform-tools/adb}"
[ -x "$ADB" ] || ADB=adb
PKG=com.brunoguns17.samplepads
PASS=0
FAIL=0

ok()   { PASS=$((PASS + 1)); echo "  OK   $1"; }
fail() { FAIL=$((FAIL + 1)); echo "  FALHOU $1"; }
dump() { "$ADB" shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; "$ADB" shell cat /sdcard/ui.xml; }
has_text() { dump | grep -q "text=\"$1\""; }
# Centro do elemento com o texto (regex) -> "x y"
center() {
  dump | grep -oE "text=\"$1\"[^>]*bounds=\"[^\"]+\"" | head -1 | grep -oE '\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]' |
    tr '[],' '   ' | awk '{print int(($1+$3)/2), int(($2+$4)/2)}'
}
tap_text() { local c; c=$(center "$1"); [ -n "$c" ] && "$ADB" shell input tap $c; sleep "${2:-1}"; }
readout() { dump | grep -oE 'text="([+-]?[0-9]+\.[0-9]+dB|-inf)"' | head -1 | cut -d'"' -f2; }
# Centro do elemento pelo testID (resource-id)
center_id() {
  dump | grep -oE "resource-id=\"$1\"[^>]*bounds=\"[^\"]+\"" | head -1 | grep -oE '\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]' |
    tr '[],' '   ' | awk '{print int(($1+$3)/2), int(($2+$4)/2)}'
}
# Toque duplo: os dois toques no mesmo comando (dois "adb shell" separados podem passar dos 300 ms)
dtap() { "$ADB" shell "input tap $1 $2; input tap $1 $2"; }
# Quantos pads estão tocando (o pad tocando fica "selected")
playing() { dump | grep -oE 'resource-id="pad-[0-9]"[^>]*selected="true"' | wc -l | tr -d ' '; }

echo "== Sample Pads: teste no aparelho =="
"$ADB" logcat -c
# Pedido de permissão do "Não perturbe" ao abrir o app (aparelho sem a permissão)
has_text "Silenciar ligações e notificações" && tap_text "AGORA NÃO" 1
# Clip aceso de uma execução anterior: o cabeçalho mostra "CLIP" no lugar de "MASTER"
dump | grep -q 'text="CLIP +' && tap_text "CLIP [^\"]*" 1

echo "[1] Tela principal"
has_text "MASTER" && ok "fader MASTER visível" || fail "fader MASTER não apareceu"
has_text "SALVAR" && has_text "STOP" && ok "botões SALVAR/STOP" || fail "botões principais"

echo "[2] Tocar e parar o pad 1"
# Com som tocando o medidor anima sem parar e o uiautomator não consegue ler a tela:
# o play/stop é conferido pelo log do motor nativo; a tela, depois que o som para
engine_log() { "$ADB" logcat -d -s SampleAudio:D; }
PAD1=$(center_id "pad-1")
"$ADB" logcat -c
"$ADB" shell input tap $PAD1; sleep 1.5
engine_log | grep -q " play " && ok "pad 1 tocou (motor nativo)" || fail "pad 1 não tocou"
"$ADB" shell dumpsys audio | grep -A3 "Focus stack" | grep "pack: $PKG" | grep -q "PAUSES_ON_DUCKABLE_LOSS" && ok "app tem o foco de áudio (outros apps pausam; notificação não abaixa)" || fail "foco de áudio não concedido"
"$ADB" logcat -c
"$ADB" shell input tap $PAD1; sleep 5
engine_log | grep -q " stop" && ok "segundo toque parou o pad" || fail "segundo toque não parou"
[ "$(playing)" = "0" ] && ok "tela mostra o pad parado" || fail "pad ainda aparece tocando"

echo "[3] STOP para tudo"
"$ADB" shell input tap $PAD1; sleep 1
"$ADB" logcat -c
tap_text "STOP" 5
engine_log | grep -q " stop" && ok "STOP parou o som" || fail "STOP não parou"
[ "$(playing)" = "0" ] && ok "nenhum pad tocando" || fail "pad ainda tocando"

echo "[4] Fader MASTER"
BEFORE=$(readout)
FADER=$(center "MASTER"); FX=$(echo $FADER | cut -d' ' -f1); FY=$(echo $FADER | cut -d' ' -f2)
# Densidade da tela (px por dp): a trilha do fader fica ~20 dp à direita do centro do MASTER,
# a escala/medidores ~15 dp à esquerda
DENS=$("$ADB" shell wm density | grep -oE '[0-9]+' | tail -1)
TX=$(( FX + 20 * DENS / 160 ))
MX=$(( FX - 15 * DENS / 160 ))
"$ADB" shell input swipe $FX $((FY + 250)) $FX $((FY + 400)) 600; sleep 1
AFTER=$(readout)
[ "$BEFORE" != "$AFTER" ] && ok "arrastar muda o volume ($BEFORE -> $AFTER)" || fail "arrastar não mudou ($BEFORE)"
dtap $TX $((FY + 300)); sleep 1
[ "$(readout)" = "0.00dB" ] && ok "toque duplo volta a 0 dB" || fail "toque duplo: $(readout)"
"$ADB" shell input swipe $FX $((FY + 250)) $FX $((FY + 400)) 600; sleep 1
BEFORE=$(readout)
dtap $MX $((FY + 300)); sleep 1
[ "$(readout)" = "$BEFORE" ] && ok "toque duplo fora do fader não mexe ($BEFORE)" || fail "toque duplo nos medidores mudou: $BEFORE -> $(readout)"
dtap $TX $((FY + 300)); sleep 1

echo "[4b] Ganho acima de 0 dB e clip"
"$ADB" shell input swipe $FX $((FY + 300)) $FX $((FY - 300)) 400; sleep 1
[ "$(readout)" = "+12.00dB" ] && ok "fader vai até +12 dB" || fail "topo do fader: $(readout)"
"$ADB" shell input tap $PAD1; sleep 3
"$ADB" shell input tap $PAD1; sleep 6
dump | grep -q 'text="CLIP +' && ok "clip aparece no MASTER (e fica aceso)" || fail "clip não apareceu (sample baixo demais?)"
tap_text "CLIP [^\"]*" 1
has_text "MASTER" && ok "toque no clip zera" || fail "clip não zerou"
dtap $TX $((FY + 300)); sleep 1
[ "$(readout)" = "0.00dB" ] && ok "toque duplo volta a 0 dB" || fail "toque duplo: $(readout)"
# O botão tem que estar MESMO no 0 dB (não no topo): um arrasto curto para baixo fica logo abaixo de 0
"$ADB" shell input swipe $FX $((FY + 300)) $FX $((FY + 330)) 300; sleep 1
NEAR=$(readout)
awk -v v="${NEAR%dB}" 'BEGIN { exit !(v < 0 && v > -4) }' && ok "botão ficou no 0 dB ($NEAR após arrasto curto)" || fail "botão fora do 0 dB após toque duplo ($NEAR)"
dtap $TX $((FY + 300)); sleep 1

echo "[4c] Tela ligada e STOP com fade de 0,3 s"
"$ADB" shell dumpsys window | grep -q "KEEP_SCREEN_ON" && ok "tela fica sempre ligada" || fail "tela pode apagar (sem KEEP_SCREEN_ON)"
dump | grep -q 'text="FADE: ' && fail "botão de FADE ainda aparece" || ok "sem botão de FADE abaixo do STOP"
"$ADB" shell input tap $PAD1; sleep 1.5
"$ADB" logcat -c
tap_text "STOP" 2
engine_log | grep -q "stop fade=300" && ok "STOP para com fade de 0,3 s" || fail "STOP sem o fade de 0,3 s ($(engine_log | grep -oE 'stop fade=[0-9]+' | tail -1))"

echo "[5] Modo edição e menu do pad"
tap_text "EDITAR"
has_text "PRONTO" && ok "modo edição ligado" || fail "EDITAR não virou PRONTO"
"$ADB" shell input tap $PAD1; sleep 1
has_text "Pad 1" && ok "menu do pad abriu" || fail "menu do pad não abriu"
tap_text "[^\"]*Volume do pad" 1
has_text "Volume do Pad 1" && ok "janela de volume do pad abriu" || fail "janela de volume não abriu"
tap_text "0 dB" 1
tap_text "\+1 dB" 1
has_text "+1.0 dB" && ok "+1 dB muda o volume do pad" || fail "volume do pad: $(dump | grep -oE 'text="[+-]?[0-9.]+ dB"' | head -1)"
tap_text "0 dB" 1
has_text "0.0 dB" && ok "0 dB volta ao original" || fail "0 dB não voltou"
tap_text "Fechar" 1
"$ADB" shell input tap $PAD1; sleep 1
tap_text "Cancelar"
tap_text "PRONTO"
has_text "EDITAR" && ok "modo edição desligado" || fail "PRONTO não voltou para EDITAR"

echo "[5b] Ajustes: normalizar e Não perturbe"
"$ADB" shell cmd notification allow_dnd $PKG >/dev/null 2>&1
# Modo do "Não perturbe" no sistema: 0 = desligado (só os dígitos: o adb devolve \r no fim)
zen() { "$ADB" shell settings get global zen_mode | tr -dc '0-9'; }
ZEN0=$(zen)
c=$(center_id "menu-button"); [ -n "$c" ] && "$ADB" shell input tap $c; sleep 1.5; tap_text "Ajustes" 1.5
has_text "Ajustes" && ok "ajustes abriram" || fail "ajustes não abriram"
# A normalização vem desligada por padrão: se estiver, liga para testar e desliga no fim
NORM_WAS_OFF=0
if ! has_text "Normalizar ao adicionar"; then
  NORM_WAS_OFF=1
  c=$(dump | grep -oE 'content-desc="Normalizar"[^>]*bounds="[^"]+"' | head -1 | grep -oE '\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]' | tr '[],' '   ' | awk '{print int(($1+$3)/2), int(($2+$4)/2)}')
  [ -n "$c" ] && "$ADB" shell input tap $c; sleep 1
fi
has_text "Normalizar ao adicionar" && ok "opção normalizar ao adicionar" || fail "sem a opção normalizar ao adicionar"
tap_text "Normalizar todos os pads" 1
# A análise do arquivo pode demorar no emulador: espera o resultado (até 20 s)
for i in $(seq 1 20); do has_text "Normalização concluída" && break; sleep 1; done
has_text "Normalização concluída" && ok "normalizar todos mostra o resultado ($(dump | grep -oE 'text="[0-9]+ pads? ajustados? [^"]*' | cut -d'"' -f2))" || fail "normalizar todos não mostrou o resultado"
# O resultado fica no fim da rolagem: sobe a tela para o Desfazer ficar visível
"$ADB" shell input swipe 540 1700 540 900 300; sleep 1
tap_text "Desfazer" 1
has_text "Normalização desfeita" && ok "desfazer volta os volumes de antes" || fail "desfazer não funcionou"
has_text "Silenciar ligações e notificações" && ok "opção silenciar ligações e notificações" || fail "sem a opção de silenciar"
if [ $NORM_WAS_OFF -eq 1 ]; then
  "$ADB" shell input swipe 540 900 540 1700 300; sleep 1
  c=$(dump | grep -oE 'content-desc="Normalizar"[^>]*bounds="[^"]+"' | head -1 | grep -oE '\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]' | tr '[],' '   ' | awk '{print int(($1+$3)/2), int(($2+$4)/2)}')
  [ -n "$c" ] && "$ADB" shell input tap $c; sleep 1
  has_text "Normalizar ao adicionar" && fail "normalização não voltou a desligar" || ok "normalização desligada de volta (padrão)"
fi
tap_text "Fechar" 1
has_text "EDITAR" && ok "ajustes fecharam" || fail "ajustes não fecharam"
# "Não perturbe" automático: ligado com o app na frente, volta como estava ao sair
if [ "$ZEN0" = "0" ] || "$ADB" logcat -d -s SampleAudio:D | grep -q "dnd on"; then
  "$ADB" shell input keyevent KEYCODE_HOME; sleep 3
  [ "$(zen)" = "0" ] && ok "fora do app: Não perturbe volta a desligado" || fail "fora do app o Não perturbe continuou ($(zen))"
  # am start (e não monkey: o monkey liga a rotação automática do aparelho ao terminar)
  "$ADB" shell am start -n $PKG/.MainActivity >/dev/null 2>&1; sleep 3
  [ "$(zen)" != "0" ] && ok "app aberto: Não perturbe ligado sozinho ($(zen))" || fail "app aberto e o Não perturbe não ligou"
  "$ADB" shell dumpsys notification | grep -m1 -oE "allowCalls=[a-z]+" | grep -q "allowCalls=false" && ok "ligações bloqueadas com o app aberto" || fail "ligações ainda permitidas ($("$ADB" shell dumpsys notification | grep -m1 -oE 'allowCalls=[a-z]+'))"
else
  ok "Não perturbe já estava ligado pelo usuário: o app não mexe"
fi

echo "[6] MIDI (chave e MIDI CONFIG no menu)"
open_menu() { local c; c=$(center_id "menu-button"); [ -n "$c" ] && "$ADB" shell input tap $c; sleep 1.5; }
MIDI_WAS_ON=0; has_text "MIDI ligado" && MIDI_WAS_ON=1
open_menu
[ $MIDI_WAS_ON -eq 0 ] && tap_text "MIDI" 1
has_text "MIDI CONFIG" && ok "MIDI ligado mostra MIDI CONFIG no menu" || fail "MIDI CONFIG não apareceu no menu"
tap_text "MIDI CONFIG" 2
has_text "CONFIGURAÇÃO MIDI" && ok "MIDI CONFIG abriu" || fail "configuração não abriu"
tap_text "Fechar"
has_text "MIDI ligado" && ok "cabeçalho avisa que o MIDI está ligado" || fail "aviso de MIDI ligado não apareceu"
open_menu
tap_text "MIDI" 1
dump | grep -q "MIDI CONFIG" && fail "MIDI desligado ainda mostra CONFIG" || ok "MIDI desligado esconde CONFIG"
tap_text "Fechar" 1
has_text "MIDI ligado" && fail "aviso continua com o MIDI desligado" || ok "aviso some com o MIDI desligado"
[ $MIDI_WAS_ON -eq 1 ] && { open_menu; tap_text "MIDI" 1; tap_text "Fechar" 1; }

echo "[7] Toque rápido em sequência (10x)"
for i in $(seq 1 10); do "$ADB" shell input tap $PAD1; done; sleep 1.5
tap_text "STOP" 1
"$ADB" shell pidof $PKG >/dev/null && ok "app continua aberto" || fail "app fechou"

echo "[8] Motor de áudio nativo"
"$ADB" logcat -d -s SampleAudio:* | grep -q "AudioTrack:" && ok "saída de áudio aberta ($("$ADB" logcat -d -s SampleAudio:* | grep -oE 'AudioTrack:.*' | tail -1))" || ok "saída já estava aberta antes do teste"
"$ADB" logcat -d -s SampleAudio:* | grep -qE "Falha|falhou" && fail "erros no motor de áudio" || ok "motor de áudio sem erros"

echo "[9] Erros no log"
ERRORS=$("$ADB" logcat -d | grep -E "FATAL EXCEPTION|ReactNativeJS.*(Error|TypeError)" | grep -v deprecated | head -3)
[ -z "$ERRORS" ] && ok "sem erros/crashes no log" || { fail "erros no log"; echo "$ERRORS"; }

echo
echo "Resultado: $PASS ok, $FAIL falha(s)"
[ $FAIL -eq 0 ]
