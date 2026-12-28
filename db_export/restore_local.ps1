# Restore latest iszdta data into Local PostgreSQL on Windows
# Run in PowerShell: .\restore_local.ps1

param(
    [string]$PgUser = "postgres",
    [string]$PgHost = "localhost",
    [int]$PgPort = 5432,
    [string]$TargetDb = "opsoft_db",
    [string]$AppUser = "opsoft",
    [string]$AppPass = "opsoft123"
)

$ErrorActionPreference = "Stop"
$SqlFile = Join-Path $PSScriptRoot "iszdta_latest.sql"
$GzFile  = Join-Path $PSScriptRoot "iszdta_latest.sql.gz"

# Auto-decompress iszdta_latest.sql.gz if needed
if (-not (Test-Path $SqlFile)) {
    if (-not (Test-Path $GzFile)) {
        Write-Error "Cannot find $SqlFile or $GzFile"
        exit 1
    }
    Write-Host "Decompressing iszdta_latest.sql.gz..." -ForegroundColor Cyan
    $inStream = [System.IO.File]::OpenRead($GzFile)
    $gzStream = New-Object System.IO.Compression.GZipStream($inStream, [System.IO.Compression.CompressionMode]::Decompress)
    $outStream = [System.IO.File]::Create($SqlFile)
    try {
        $gzStream.CopyTo($outStream)
    } finally {
        $outStream.Dispose()
        $gzStream.Dispose()
        $inStream.Dispose()
    }
}

# Locate psql.exe
$psql = Get-Command psql -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source
if (-not $psql) {
    $candidates = Get-ChildItem "C:\Program Files\PostgreSQL\*\bin\psql.exe" -ErrorAction SilentlyContinue | Sort-Object FullName -Descending
    if ($candidates) { $psql = $candidates[0].FullName }
}
if (-not $psql) {
    Write-Error "psql.exe not found. Please install PostgreSQL first."
    exit 1
}

Write-Host "Using psql: $psql" -ForegroundColor Cyan
Write-Host "You may be prompted for the PostgreSQL '$PgUser' password." -ForegroundColor Yellow

# 1. Ensure role opsoft and database opsoft_db exist
$initSql = @"
DO `$`$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '$AppUser') THEN
        CREATE ROLE $AppUser WITH LOGIN PASSWORD '$AppPass' SUPERUSER;
    END IF;
END
`$`$;
"@
$initSql | & $psql -h $PgHost -p $PgPort -U $PgUser -d postgres -v ON_ERROR_STOP=1

$dbExists = & $psql -h $PgHost -p $PgPort -U $PgUser -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$TargetDb';"
if ($dbExists.Trim() -ne "1") {
    Write-Host "Creating database $TargetDb..." -ForegroundColor Cyan
    & $psql -h $PgHost -p $PgPort -U $PgUser -d postgres -c "CREATE DATABASE $TargetDb OWNER $AppUser;"
}

# 2. Drop & recreate iszdta schema, then import dump
Write-Host "Importing iszdta_latest.sql into $TargetDb (this takes ~10-30 seconds)..." -ForegroundColor Cyan
& $psql -h $PgHost -p $PgPort -U $PgUser -d $TargetDb -c "DROP SCHEMA IF EXISTS iszdta CASCADE; CREATE SCHEMA iszdta AUTHORIZATION $AppUser;"
& $psql -h $PgHost -p $PgPort -U $PgUser -d $TargetDb -f $SqlFile

# 3. Grant permissions and verify
& $psql -h $PgHost -p $PgPort -U $PgUser -d $TargetDb -c "ALTER SCHEMA iszdta OWNER TO $AppUser; GRANT ALL ON ALL TABLES IN SCHEMA iszdta TO $AppUser; GRANT ALL ON ALL SEQUENCES IN SCHEMA iszdta TO $AppUser;"

Write-Host "`n=== Verification ===" -ForegroundColor Green
& $psql -h $PgHost -p $PgPort -U $PgUser -d $TargetDb -c 'SELECT COUNT(*) AS iszdta_tables FROM information_schema.tables WHERE table_schema = '\''iszdta'\'';'
& $psql -h $PgHost -p $PgPort -U $PgUser -d $TargetDb -c 'SELECT COUNT(*) AS bikcde_rows FROM iszdta."BIKCDE";'
& $psql -h $PgHost -p $PgPort -U $PgUser -d $TargetDb -c 'SELECT COUNT(*) AS bikom5_rows, MAX("ODTOM5") AS latest_date FROM iszdta."BIKOM5";'
Write-Host "Done! Local PostgreSQL now has the latest iszdta data." -ForegroundColor Green
