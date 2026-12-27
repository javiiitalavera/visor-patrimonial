#!/bin/bash
# Visor Patrimonial — vigilante para el Mac. Solo usa herramientas de macOS.
#   instalar:            curl -fsSL https://visor-patrimonial.vercel.app/mac/instalar.sh | bash
#   copiar la clave:     ... | bash -s clave
#   subir ahora:         ... | bash -s subir
#   quitarlo del todo:   ... | bash -s quitar
# Cuando guardas el Excel o el archivo de Portfolio Performance, lo cifra aquí y sube la copia cifrada.
set -u
: "${HOME:?}"
URL="${VISOR_URL:-https://visor-patrimonial.vercel.app}"
DIR="$HOME/Library/Application Support/VisorSync"
APP="$HOME/Applications/Visor Sync.app"
ID="com.visor.sync"
PLIST="$HOME/Library/LaunchAgents/$ID.plist"

di() { printf '%s\n' "$*"; }
muere() { di "" "✗ $*"; exit 1; }
elegir() { osascript -e "POSIX path of (choose file with prompt \"$1\" of type {$2})" 2>/dev/null; }

copiar_clave() {
  [ -s "$DIR/clave" ] || muere "Todavía no está instalado."
  printf 'visor-%s' "$(cat "$DIR/clave")" | pbcopy
  di "✓ Clave copiada. En el iPhone: Ajustes > Sincronizar con el Mac > pégala."
  di "  Quien tenga esa clave puede leer tus datos: no la mandes a nadie."
}

abrir_vigilante() { # espera a que termine una pasada completa
  rm -f "${DIR:?}/ultimo"; open -gj "$APP" || return 1
  local i=0; while [ ! -f "$DIR/ultimo" ] && [ $i -lt 120 ]; do sleep 1; i=$((i + 1)); done
  [ -f "$DIR/ultimo" ] && cat "$DIR/ultimo"
}

instalar() {
  [ "$(uname)" = Darwin ] || muere "Esto solo funciona en un Mac."
  umask 077; mkdir -p "$DIR" "$HOME/Applications" "$HOME/Library/LaunchAgents"
  di "Elige tu Excel de cuentas en la ventana que se abre…"
  local x p; x="$(elegir 'Elige tu Excel de cuentas' '"org.openxmlformats.spreadsheetml.sheet","xlsx","xlsm"')"
  [ -n "$x" ] || muere "No has elegido el Excel. Vuelve a lanzar el comando cuando quieras."
  di "Ahora, el archivo de Portfolio Performance. Si no quieres sincronizarlo, pulsa Cancelar."
  p="$(elegir 'Elige el archivo de Portfolio Performance' '"public.item"')"
  printf '%s' "$x" > "$DIR/excel.ruta"; printf '%s' "$p" > "$DIR/pp.ruta"; printf '%s' "$URL" > "$DIR/url"
  [ -s "$DIR/clave" ] || openssl rand -hex 32 | tr -d '\n' > "$DIR/clave"
  grep -Eq '^[0-9a-f]{64}$' "$DIR/clave" || muere "No he podido crear la clave."
  rm -f "${DIR:?}/excel.huella" "${DIR:?}/pp.huella"

  # Una miniaplicación propia: así macOS pide permiso para ella y no para el Terminal.
  launchctl bootout "gui/$(id -u)/$ID" 2>/dev/null
  rm -rf "${APP:?}"
  osacompile -o "$APP" -e 'do shell script "/bin/bash " & quoted form of (POSIX path of (path to me) & "Contents/Resources/subir.sh")' >/dev/null || muere "No he podido crear la aplicación."
  programa > "$APP/Contents/Resources/subir.sh"
  /usr/libexec/PlistBuddy -c 'Add :LSUIElement bool true' "$APP/Contents/Info.plist" 2>/dev/null || /usr/libexec/PlistBuddy -c 'Set :LSUIElement true' "$APP/Contents/Info.plist"
  /usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier $ID" "$APP/Contents/Info.plist" 2>/dev/null || /usr/libexec/PlistBuddy -c "Add :CFBundleIdentifier string $ID" "$APP/Contents/Info.plist"
  codesign --force --deep -s - "$APP" 2>/dev/null || muere "No he podido firmar la aplicación."

  # Arranca al iniciar sesión, al guardar uno de los archivos y, por si acaso, cada 15 minutos.
  plist "$x" "$p" > "$PLIST"; plutil -lint "$PLIST" >/dev/null || muere "Configuración no válida."

  di "" "Primera subida. Si el Mac pide permiso para «Visor Sync», pulsa Permitir."
  local r; r="$(abrir_vigilante)"; di "$r"
  case "$r" in *✗*|"") muere "No ha funcionado. Copia estas líneas y pásamelas en el chat.$(printf '\n'; tail -5 "$DIR/registro.txt" 2>/dev/null)";; esac
  launchctl bootstrap "gui/$(id -u)" "$PLIST" || muere "No he podido dejarlo funcionando solo."
  di "" "✓ Instalado. A partir de ahora se sube solo al guardar."; copiar_clave
}

xml() { printf '%s' "$1" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g'; }
plist() {
  cat <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>$ID</string>
<key>ProgramArguments</key><array><string>/usr/bin/open</string><string>-gj</string><string>$(xml "$APP")</string></array>
<key>RunAtLoad</key><true/>
<key>StartInterval</key><integer>900</integer>
<key>WatchPaths</key><array><string>$(xml "$1")</string>$([ -n "$2" ] && printf '<string>%s</string>' "$(xml "$2")")</array>
</dict></plist>
P
}

programa() {
  cat <<'P'
#!/bin/bash
# Cifra y sube lo que haya cambiado. Los originales solo se leen.
set -u; umask 077; export LC_ALL=en_US.UTF-8 PATH=/usr/bin:/bin:/usr/sbin:/sbin
DIR="${VISOR_DIR:-$HOME/Library/Application Support/VisorSync}"; URL="$(cat "$DIR/url")"; K="$(cat "$DIR/clave")"
T="$(mktemp -d)" || exit 1; trap 'rm -rf "${T:?}"' EXIT
sha() { openssl dgst -sha256 | sed 's/^.*= *//'; }
deriva() { printf 'visor-%s:%s' "$1" "$K" | sha; }
fecha() { local m; m="$(stat -f %m "$1" 2>/dev/null)"; case "$m" in ""|*[!0-9]*) date +%s;; *) printf %s "$m";; esac; }
apunta() { printf '%s\n' "$1" >> "$T/salida"; }

# 0: subido o sin cambios. 1: fallo.
sube() {
  local f="$1" que="$2" ruta nombre h1 h2 iv mac code
  ruta="$(cat "$DIR/$f.ruta" 2>/dev/null)"; [ -n "$ruta" ] || return 0
  if ! cat "$ruta" > "$T/a" 2> "$T/err"; then
    if [ ! -e "$ruta" ]; then apunta "✗ $que: no encuentro $ruta"; else apunta "✗ $que: el Mac no me deja leerlo (Ajustes del Sistema > Privacidad y seguridad > Archivos y carpetas > Visor Sync)"; fi; return 1
  fi
  # Espera a que termine de guardarse.
  local i=0; while :; do sleep "${VISOR_PAUSA:-2}"; cat "$ruta" > "$T/b" 2>/dev/null; [ -s "$T/b" ] && cmp -s "$T/a" "$T/b" && break; mv -f "$T/b" "$T/a"; i=$((i + 1)); [ $i -ge 15 ] && { apunta "✗ $que: se está guardando todavía"; return 1; }; done
  h1="$(sha < "$T/a")"; h2="$(cat "$DIR/$f.huella" 2>/dev/null)"; [ "$h1" = "$h2" ] && { apunta "✓ $que: al día"; return 0; }
  nombre="$(basename "$ruta" | tr -d '\n')"
  { printf '%s\n%s\n' "$nombre" "$(fecha "$ruta")"; cat "$T/a"; } | gzip -9 > "$T/z" || return 1
  iv="$(openssl rand -hex 16)"
  openssl enc -aes-256-ctr -K "$(deriva enc)" -iv "$iv" -in "$T/z" -out "$T/c" || { apunta "✗ $que: no he podido cifrarlo"; return 1; }
  mac="$({ printf '%s\n%s\n' "$f" "$iv"; cat "$T/c"; } | openssl dgst -sha256 -mac HMAC -macopt "hexkey:$(deriva mac)" | sed 's/^.*= *//')"
  { printf 'VP1 %s %s\n' "$iv" "$mac"; cat "$T/c"; } > "$T/f"
  if [ "$(wc -c < "$T/f")" -gt 4300000 ]; then apunta "✗ $que: pesa demasiado para subirlo ($(( $(wc -c < "$T/f") / 1000000 )) MB)"; return 1; fi
  code="$(printf 'header = "Authorization: Bearer %s"\n' "$(deriva token)" | curl -sS -m 60 --retry 2 -K - -X PUT -H 'Content-Type: application/octet-stream' --data-binary "@$T/f" -o "$T/r" -w '%{http_code}' "$URL/api/datos?f=$f" 2>"$T/err")"
  case "$code" in
    200) printf '%s' "$h1" > "$DIR/$f.huella"; apunta "✓ $que: subido"; return 0;;
    401|403) apunta "✗ $que: el almacén está registrado con otra clave";;
    404|405) apunta "✗ $que: el visor publicado aún no tiene la sincronización. Sube la versión nueva a GitHub";;
    503) apunta "✗ $que: falta crear el almacén en Vercel, o volver a publicar el visor después de crearlo";;
    000) apunta "✗ $que: sin conexión. Lo volveré a intentar";;
    *) apunta "✗ $que: respuesta $code";;
  esac; return 1
}
: > "$T/salida"; mal=0
sube excel 'Excel' || mal=1
sube pp 'Portfolio Performance' || mal=1
{ date '+%Y-%m-%d %H:%M'; cat "$T/salida"; } >> "$DIR/registro.txt"; tail -200 "$DIR/registro.txt" > "$T/reg" && cat "$T/reg" > "$DIR/registro.txt"
# Un aviso al día como mucho, y nunca por falta de conexión.
if [ $mal = 1 ] && ! grep -q 'sin conexión' "$T/salida" && [ "$(cat "$DIR/avisado" 2>/dev/null)" != "$(date +%F)" ] && [ -f "$DIR/ultimo" ]; then
  date +%F > "$DIR/avisado"; osascript -e 'display notification "Mira el registro o vuelve a instalarlo." with title "Visor Sync no ha podido subir un archivo"' 2>/dev/null
fi
cp "$T/salida" "$DIR/ultimo.nuevo" && mv -f "$DIR/ultimo.nuevo" "$DIR/ultimo"
exit 0
P
}

case "${1:-instalar}" in
  instalar) instalar;;
  clave) copiar_clave;;
  subir) [ -d "$APP" ] || muere "Todavía no está instalado."; abrir_vigilante;;
  quitar) launchctl bootout "gui/$(id -u)/$ID" 2>/dev/null; rm -rf "${APP:?}" "${PLIST:?}" "${DIR:?}"; di "✓ Quitado del Mac. Para borrar también las copias cifradas, borra el almacén en Vercel.";;
  programa) programa;; plist) plist "$2" "$3";;
  *) di "Opciones: instalar, clave, subir, quitar";;
esac
