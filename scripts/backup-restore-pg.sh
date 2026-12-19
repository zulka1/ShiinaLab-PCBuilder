#!/usr/bin/env bash
# Skrip Backup & Uji Restore PostgreSQL untuk ShiinaLab PC Builder
# Pemakaian: ./scripts/backup-restore-pg.sh

set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/var/backups/shiinalab/daily}"
DB_CONTAINER="${DB_CONTAINER:-shiinalab-db}"
DB_USER="${POSTGRES_USER:-shiina_user}"
DB_NAME="${POSTGRES_DB:-shiinalab_db}"
TEST_DB="${DB_NAME}_restore_test"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
DUMP_FILE="${BACKUP_DIR}/${DB_NAME}_${TIMESTAMP}.dump"

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

START_TS=$(date +%s)
echo "[1/4] Membuat backup ${DUMP_FILE}..."
docker exec "${DB_CONTAINER}" pg_dump -U "${DB_USER}" -Fc "${DB_NAME}" > "${DUMP_FILE}"
sha256sum "${DUMP_FILE}" > "${DUMP_FILE}.sha256"

echo "[2/4] Memverifikasi integritas checksum SHA-256..."
sha256sum -c "${DUMP_FILE}.sha256"

echo "[3/4] Menguji restore ke database terpisah (${TEST_DB})..."
docker exec "${DB_CONTAINER}" psql -U "${DB_USER}" -d postgres -c "DROP DATABASE IF EXISTS \"${TEST_DB}\";"
docker exec "${DB_CONTAINER}" psql -U "${DB_USER}" -d postgres -c "CREATE DATABASE \"${TEST_DB}\";"
docker exec -i "${DB_CONTAINER}" pg_restore -U "${DB_USER}" -d "${TEST_DB}" < "${DUMP_FILE}"

echo "[4/4] Memverifikasi jumlah baris tabel Komponen..."
docker exec "${DB_CONTAINER}" psql -U "${DB_USER}" -d "${TEST_DB}" -c 'SELECT count(*) AS total_komponen FROM "Komponen";'

END_TS=$(date +%s)
echo "Uji restore selesai dalam $((END_TS - START_TS)) detik."
