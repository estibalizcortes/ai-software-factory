#!/usr/bin/env bash
# Punto de control: comprueba el bloqueo remoto, revisa secretos, renueva heartbeat, commit y push.
# Uso: RUN_ID=<uuid> factory/checkpoint.sh "mensaje de commit" [--release]
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
msg=${1:?falta el mensaje}
: "${RUN_ID:?falta RUN_ID}"

git fetch -q origin main
remote_id=$(git show origin/main:factory/lock.json | jq -r .run_id)
[ "$remote_id" = "$RUN_ID" ] || { echo "El bloqueo remoto es de $remote_id: me detengo" >&2; exit 2; }

if [ "${2:-}" = "--release" ]; then
  git rm -q -f --ignore-unmatch factory/lock.json # reintentable si un cierre anterior no llegó a subirse
else
  now=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  jq --arg now "$now" '.heartbeat_at = $now' factory/lock.json > factory/lock.tmp
  mv factory/lock.tmp factory/lock.json
fi
git add -A

git diff --cached --quiet || git commit -q -m "$msg" ${COMMIT_TRAILER:+-m "$COMMIT_TRAILER"}
git merge -q --no-edit origin/main

# Red de seguridad, no sustituye a la revisión del diff: claves conocidas y correos que no sean no-reply.
# Se revisa todo lo que se va a subir (también commits previos y binarios).
# Con «<<<» y sin tuberías hacia grep -q: un SIGPIPE con pipefail dejaba pasar la clave.
outgoing=$(git log -p --text --diff-merges=first-parent --format=%B origin/main..HEAD | tr -d '\0')
if grep -aqE 'AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|sk-[A-Za-z0-9_-]{24,}|-----BEGIN [A-Z ]*PRIVATE KEY' <<<"$outgoing"; then
  echo "Posible secreto en lo que se iba a subir: no hay push. Corrige los commits locales." >&2; exit 3
fi
added=$(grep -a '^+' <<<"$outgoing" || true)
mails=$(grep -aoE '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}' <<<"$added" | grep -vE 'noreply|@example\.(com|org)' || true)
[ -z "$mails" ] || { echo "Correos en lo que se iba a subir: $mails" >&2; exit 3; }

git push -q origin HEAD:main
git fetch -q origin main
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] && echo "OK $(git rev-parse --short HEAD) subido y verificado"
