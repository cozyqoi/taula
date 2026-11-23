$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
Write-Host 'TAULA: permanent database setup on 127.0.0.1:5432.'
Write-Host 'Enter the PostgreSQL administrator password here, never in chat.'
$adminUser = Read-Host 'PostgreSQL administrator [postgres]'
if ([string]::IsNullOrWhiteSpace($adminUser)) { $adminUser = 'postgres' }
$securePassword = Read-Host 'PostgreSQL administrator password' -AsSecureString
$passwordPointer = [IntPtr]::Zero
$process = $null
try {
  $passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
  $payload = @{
    user = $adminUser
    password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
  } | ConvertTo-Json -Compress
  $start = New-Object Diagnostics.ProcessStartInfo
  $start.FileName = (Get-Command node.exe -ErrorAction Stop).Source
  $start.Arguments = 'scripts/setup-local-db.mjs'
  $start.WorkingDirectory = (Get-Location).Path
  $start.UseShellExecute = $false
  $start.CreateNoWindow = $true
  $start.RedirectStandardInput = $true
  $start.RedirectStandardOutput = $true
  $start.RedirectStandardError = $true
  $process = [Diagnostics.Process]::Start($start)
  $process.StandardInput.Write($payload)
  $process.StandardInput.Close()
  $payload = $null
  $stdout = $process.StandardOutput.ReadToEnd()
  $stderr = $process.StandardError.ReadToEnd()
  $process.WaitForExit()
  # The Node helper emits only fixed messages, never exceptions or connection strings.
  if ($stdout) { Write-Host $stdout.TrimEnd() }
  if ($stderr) { Write-Host $stderr.TrimEnd() }
  if ($process.ExitCode -ne 0) { throw 'Local database setup did not finish. See the safe message above.' }
} finally {
  $payload = $null
  if ($passwordPointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer) }
  if ($securePassword) { $securePassword.Dispose() }
  if ($process) { $process.Dispose() }
}
