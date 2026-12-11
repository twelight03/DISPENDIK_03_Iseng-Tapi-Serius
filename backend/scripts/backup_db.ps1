<#
.SYNOPSIS
  Backup & Recovery helper untuk database MySQL XAMPP `lentera_db`.
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\scripts\backup_db.ps1
  powershell -ExecutionPolicy Bypass -File .\scripts\backup_db.ps1 -RestoreFile .\backups\lentera_db_20261211.sql
#>
param(
    [string]$Database = "lentera_db",
    [string]$User = "root",
    [string]$HostName = "127.0.0.1",
    [int]$Port = 3306,
    [string]$RestoreFile = ""
)

$ErrorActionPreference = "Stop"
$BackendRoot = Split-Path -Parent $PSScriptRoot
$BackupDir = Join-Path $BackendRoot "backups"
if (-not (Test-Path $BackupDir)) { New-Item -ItemType Directory -Path $BackupDir | Out-Null }

$MysqlBin = "C:\xampp\mysql\bin"
$Mysqldump = Join-Path $MysqlBin "mysqldump.exe"
$MysqlCli = Join-Path $MysqlBin "mysql.exe"

if ($RestoreFile) {
    if (-not (Test-Path $RestoreFile)) { throw "File backup tidak ditemukan: $RestoreFile" }
    if (-not (Test-Path $MysqlCli)) { throw "mysql.exe tidak ditemukan di $MysqlBin" }
    Get-Content $RestoreFile -Raw | & $MysqlCli -h $HostName -P $Port -u $User $Database
    Write-Output "RESTORE BERHASIL dari: $RestoreFile -> $Database"
    exit 0
}

if (-not (Test-Path $Mysqldump)) { throw "mysqldump.exe tidak ditemukan di $MysqlBin" }
$Stamp = Get-Date -Format "yyyyMMdd_HHmmss"
$OutFile = Join-Path $BackupDir "${Database}_${Stamp}.sql"
& $Mysqldump -h $HostName -P $Port -u $User --routines --triggers --single-transaction $Database > $OutFile
if ($LASTEXITCODE -ne 0) { throw "mysqldump gagal (exit code $LASTEXITCODE)" }
$SizeKB = [math]::Round((Get-Item $OutFile).Length / 1KB, 1)
Write-Output "BACKUP BERHASIL: $OutFile ($SizeKB KB)"
