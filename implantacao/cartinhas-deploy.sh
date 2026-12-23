#!/bin/bash
# Instalado como root, fora do repositório. Não aceita dados fornecidos pela web.
set -Eeuo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
cd /opt/cartinhas
inicio=$(date +%s%3N)
commit=''
status() {
  local estado="$1" fim=0
  [[ "$estado" == executando ]] || fim=$(date +%s%3N)
  printf '{"estado":"%s","inicio":%s,"fim":%s,"commit":"%s"}\n' "$estado" "$inicio" "$fim" "$commit" > /run/cartinhas-deploy/status.tmp
  chmod 644 /run/cartinhas-deploy/status.tmp
  mv -f /run/cartinhas-deploy/status.tmp /run/cartinhas-deploy/status.json
}
trap 'status falhou' ERR
status executando
exec 9>/run/cartinhas-deploy/trava
flock -n 9
test -z "$(git status --porcelain)"
test "$(git symbolic-ref --short HEAD)" = main
anterior=$(git rev-parse HEAD)
git fetch --no-tags origin main
commit=$(git rev-parse FETCH_HEAD)
git merge-base --is-ancestor "$anterior" "$commit"
if [[ "$anterior" == "$commit" ]]; then status sem_mudancas; exit 0; fi
# Uma pasta própria evita sobrescrever a cópia diária ou outra cópia anterior.
pasta="/var/backups/cartinhas/pre-deploy-${inicio}"
install -d -o cartinhas -g cartinhas -m 0700 "$pasta"
runuser -u cartinhas -- env CARTINHAS_DADOS=/var/lib/cartinhas /opt/node/bin/node /opt/cartinhas/app/backup.cjs --pasta "$pasta"
git merge --ff-only FETCH_HEAD
systemctl restart cartinhas.service
for tentativa in {1..25}; do
  if systemctl is-active --quiet cartinhas.service && curl --silent --fail --max-time 2 http://127.0.0.1:8080/api/saude >/dev/null; then
    status concluido
    exit 0
  fi
  sleep 1
done
echo 'O serviço não respondeu após a publicação; cópia e commits preservados para recuperação.' >&2
false
