# Only sample while a monitor is open. Do not enumerate command lines.
$ErrorActionPreference = 'Stop'
$gpu = $true
while ($null -ne ($line = [Console]::ReadLine())) {
    $rows = @()
    $peak = $null
    $perProcess = @{}
    if ($gpu) {
        try {
            $peak = 0
            $engines = @{}
            $samples = Get-CimInstance -ClassName Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine -Filter 'UtilizationPercentage > 0' -OperationTimeoutSec 3
            foreach ($g in $samples) {
                if ($g.Name -match '^pid_(\d+)_(.*)$') {
                    $n = $Matches[1]
                    $k = $Matches[2]
                    $v = [double]$g.UtilizationPercentage
                    $engines[$k] += $v
                    $perProcess[$n] = [Math]::Max([double]$perProcess[$n],$v)
                    $peak = [Math]::Max([double]$peak,[double]$engines[$k])
                }
            }
        } catch { $gpu = $false; $peak = $null }
    }
    foreach ($n in $line.Split(',')) {
        try {
            $proc = [Diagnostics.Process]::GetProcessById([int]$n)
            $rows += @{id=[int]$n; ms=$proc.TotalProcessorTime.TotalMilliseconds; rss=$proc.WorkingSet64; gpu=$(if ($gpu) { [double]$perProcess[$n] }) }
            $proc.Dispose()
        } catch {}
    }
    [Console]::WriteLine((@{rows=$rows;gpu=$peak} | ConvertTo-Json -Depth 4 -Compress))
}
