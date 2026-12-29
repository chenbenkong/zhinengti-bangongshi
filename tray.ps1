# Windows notification area. The key exists only in this child process.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$base = $env:OFFICE_URL
$secret = $env:OFFICE_KEY
Remove-Item Env:OFFICE_KEY
$office = [Diagnostics.Process]::GetProcessById([int]$env:OFFICE_PID)
function Invoke-OfficeTray([string]$action) {
    $wc = New-Object Net.WebClient
    $wc.Proxy = $null
    $wc.Encoding = [Text.Encoding]::UTF8
    $wc.Headers.Add('X-Office-Key',$secret)
    try { return $wc.UploadString("$base/tray/$action",'POST','') }
    finally { $wc.Dispose() }
}
function Open-OfficeView([string]$action) {
    if ((Invoke-OfficeTray $action) -eq '0') {
        $link = if ($action -eq 'manage') { "$base/manage" } else { "$base/" }
        $default = (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\http\UserChoice' -ErrorAction SilentlyContinue).ProgId
        $app = if ($default -like 'ChromeHTML*') { Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe' }
            else { Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe' }
        if (Test-Path -LiteralPath $app) { Start-Process -FilePath $app -ArgumentList "--app=$link#office-window" }
        else { Start-Process -FilePath $link }
    }
}
$icon = New-Object Windows.Forms.NotifyIcon
$icon.Icon = [Drawing.SystemIcons]::Application
$icon.Text = 'Slave Your Agents'
$menu = New-Object Windows.Forms.ContextMenuStrip
function Add-OfficeItem([string]$label,[scriptblock]$handler) {
    $item = $menu.Items.Add($label)
    $item.add_Click($handler)
}
Add-OfficeItem '打开办公室' { Open-OfficeView 'office' }
Add-OfficeItem '纯管理模式' { Open-OfficeView 'manage' }
Add-OfficeItem '隐藏到托盘' { [void](Invoke-OfficeTray 'hide') }
Add-OfficeItem '正在运行的 Agent' {
    try {
        $info = (Invoke-OfficeTray 'agents') | ConvertFrom-Json
        $summary = "$($info.active) / $($info.total) 正在工作" + [Environment]::NewLine + ($info.rows -join [Environment]::NewLine)
        [void][Windows.Forms.MessageBox]::Show($summary,'Slave Your Agents')
    } catch { [void][Windows.Forms.MessageBox]::Show('暂时无法读取会话。') }
}
[void]$menu.Items.Add((New-Object Windows.Forms.ToolStripSeparator))
Add-OfficeItem '退出办公室' {
    if ([Windows.Forms.MessageBox]::Show('退出将停止办公室管理的会话与后台协作，并断开手机。确定退出？','Slave Your Agents','YesNo','Warning') -eq 'Yes') {
        try { [void](Invoke-OfficeTray 'exit') } catch { [void][Windows.Forms.MessageBox]::Show('服务正在更新或不可用。') }
    }
}
$icon.ContextMenuStrip = $menu
$icon.add_DoubleClick({ Open-OfficeView 'manage' })
$clock = New-Object Windows.Forms.Timer
$clock.Interval = 1800
$pipe = [IO.StreamReader]::new([Console]::OpenStandardInput(),[Text.Encoding]::ASCII)
$script:nextNotice = $pipe.ReadLineAsync()
$clock.add_Tick({
    if ($office.HasExited) { [Windows.Forms.Application]::ExitThread(); return }
    if (!$script:nextNotice.IsCompleted) { return }
    $line = $script:nextNotice.Result
    if ($null -eq $line) { [Windows.Forms.Application]::ExitThread(); return }
    $message = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($line))
    $icon.ShowBalloonTip(5000,'Slave Your Agents',$message,[Windows.Forms.ToolTipIcon]::Info)
    $script:nextNotice = $pipe.ReadLineAsync()
})
try {
    [void](Invoke-OfficeTray 'ready')
    $clock.Start()
    $icon.Visible = $true
    [Windows.Forms.Application]::Run()
} finally {
    $icon.Visible = $false
    $icon.Dispose()
    $clock.Dispose()
    $menu.Dispose()
}
