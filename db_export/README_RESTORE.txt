===================================================================
OpSoft / EasyCar — Latest PostgreSQL Data Export (iszdta schema)
Exported from Live Production Server: 2026-12-28
Compatible with PostgreSQL 15, 16 (GCP Cloud SQL), and 17 (Windows)
===================================================================

FILES IN THIS FOLDER:
  1. iszdta_latest.sql.gz -> Compressed live database dump (237 tables, ~7 MB)
  2. restore_local.ps1    -> One-step restore script (auto-decompresses & imports)
  3. README_RESTORE.txt   -> This guide

-------------------------------------------------------------------
OPTION A: Restore to Local PostgreSQL on your other Windows PC
-------------------------------------------------------------------
1. On the other PC, run `git pull origin main`.
2. Open PowerShell inside the `db_export` folder and run:
       .\restore_local.ps1
3. Enter your local PostgreSQL 'postgres' password when prompted.

-------------------------------------------------------------------
OPTION B: Import into GCP Cloud SQL (PostgreSQL 16)
-------------------------------------------------------------------
1. In Google Cloud Shell (after `git pull`), decompress and import:
       gunzip -k db_export/iszdta_latest.sql.gz
   Then upload `iszdta_latest.sql` to GCS and import via Cloud SQL Console,
   OR run via psql connected to Cloud SQL:
       psql -h 127.0.0.1 -p 5433 -U opsoft -d opsoft_db -c "DROP SCHEMA IF EXISTS iszdta CASCADE; CREATE SCHEMA iszdta;"
       psql -h 127.0.0.1 -p 5433 -U opsoft -d opsoft_db -f db_export/iszdta_latest.sql
