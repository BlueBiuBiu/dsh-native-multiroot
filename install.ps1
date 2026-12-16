param(
  [Parameter(Position = 0)]
  [ValidateSet('install', 'uninstall', 'status')]
  [string]$Action = 'install',
  [string]$Asar,
  [Alias('Profile')]
  [string]$ProfileDir,
  [switch]$Force,
  [switch]$SkipPlugin
)

$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$apply = Join-Path $here 'patcher\apply.py'
if (-not (Test-Path -LiteralPath $apply)) {
  Write-Error "patcher\apply.py not found next to install.ps1"
  exit 1
}

$python = $null
if ($env:DSH_PYTHON -and (Test-Path -LiteralPath $env:DSH_PYTHON)) { $python = $env:DSH_PYTHON }
if (-not $python) {
  $bundled = Join-Path $env:USERPROFILE '.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe'
  if (Test-Path -LiteralPath $bundled) { $python = $bundled }
}
if (-not $python) {
  $cmd = Get-Command python.exe -ErrorAction SilentlyContinue
  if ($cmd) { $python = $cmd.Source }
}
if (-not $python) {
  Write-Error "Python 3 was not found. Set DSH_PYTHON to python.exe, or install Python 3 and add it to PATH."
  exit 2
}

$arguments = @($apply, $Action)
if ($Asar) { $arguments += @('--asar', $Asar) }
if ($ProfileDir) { $arguments += @('--profile', $ProfileDir) }
if ($Force) { $arguments += '--force' }
if ($SkipPlugin) { $arguments += '--skip-plugin' }

& $python @arguments
exit $LASTEXITCODE
