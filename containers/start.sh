set -eu
export HOME=/tmp/demo XDG_RUNTIME_DIR=/tmp/session
mkdir -m 700 -p "$HOME/Documents" "$HOME/Downloads" "$XDG_RUNTIME_DIR"
if [ "${1:-}" = render ]; then exec node /app/runtime.js render; fi
export GTK_MODULES=gail:atk-bridge
exec xvfb-run -a -s '-screen 0 1920x1080x24 -nolisten tcp -noreset' dbus-run-session -- bash -ec '
  openbox >/tmp/window.log 2>&1 &
  xsetroot -cursor_name left_ptr
  exec node /app/runtime.js
'
