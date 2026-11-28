#!/usr/bin/env bash
# Autocomprobación de checkpoint.sh contra un remoto local desechable.
set -euo pipefail
script="$(cd "$(dirname "$0")" && pwd)/checkpoint.sh"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@example.com GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@example.com
fake="AKIA$(printf 'A%.0s' {1..16})" # clave ficticia construida al vuelo

fresh() {
  rm -rf "$tmp/remote" "$tmp/work"
  git init -q --bare -b main "$tmp/remote"
  git clone -q "$tmp/remote" "$tmp/work" 2>/dev/null
  cd "$tmp/work"
  git checkout -q -B main
  mkdir factory
  echo '{"run_id":"yo","heartbeat_at":"x"}' > factory/lock.json
  git add -A && git commit -qm inicial && git push -q origin main
}
expect() { # código esperado, nombre, run_id
  local code=0
  RUN_ID=${3:-yo} bash "$script" "prueba" >/dev/null 2>&1 || code=$?
  [ "$code" = "$1" ] || { echo "FALLA $2: código $code, se esperaba $1"; exit 1; }
  echo "ok $2"
}

fresh; echo hola > a.txt; expect 0 "cambio limpio"
fresh; echo hola > a.txt; expect 2 "bloqueo ajeno" otro
fresh; { echo "$fake"; seq 200000; } > a.txt; expect 3 "clave al principio de un diff grande"
fresh; printf '%s\0x\n' "$fake" > a.bin; expect 3 "clave en un binario"
fresh; echo "$fake" > a.txt; git add -A; git commit -qm manual; echo hola > b.txt; expect 3 "clave en un commit previo"
fresh; echo "persona@$(printf dominio).es" > a.txt; expect 3 "correo personal"
[ "$(git -C "$tmp/remote" rev-list --count main)" = 1 ] && echo "ok nada rechazado llegó al remoto"
