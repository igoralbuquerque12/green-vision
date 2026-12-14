#!/bin/sh
# Gera um backup completo do banco em greenvision/backups/
# Uso (na pasta greenvision):  ./scripts/backup.sh
set -e
cd "$(dirname "$0")/.."
mkdir -p backups
ARQUIVO="backups/greenvision-$(date +%Y%m%d-%H%M%S).sql.gz"
docker compose exec -T db pg_dump -U greenvision -d greenvision | gzip > "$ARQUIVO"
echo "Backup salvo em $ARQUIVO"
