param([string]$Client='spotify',[string]$Action='status',[int]$Level=-1)
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null=[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime]
$null=[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType=WindowsRuntime]
$task=[System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetGenericArguments().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
function Resolve-MediaResult($op,[type]$type){
 $t=$task.MakeGenericMethod($type).Invoke($null,@($op))
 if(!$t.Wait(3000)){throw 'timeout'}
 $t.Result
}
$apps=@{spotify='Spotify';apple='AppleMusic|iTunes';netease='cloudmusic|NeteaseMusic';qq='QQMusic';soda='SodaMusic|SodaPlayer|QishuiMusic|Qishui|Soda_Music'}
if(!$apps.ContainsKey($Client)){throw 'client'}
$manager=Resolve-MediaResult ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$sessions=@($manager.GetSessions())
$found=@()
foreach($key in $apps.Keys){
 $matchesApp=@($sessions|Where-Object {$_.SourceAppUserModelId -match $apps[$key]})
 if($matchesApp.Count){$found+=$key;if($key -eq $Client){$player=$matchesApp[0]}}
}
$info=@{online=$found;connected=[bool]$player;accepted=$false;volume=-1}
if($player){
 $operation=switch($Action){
 'play' {$player.TryPlayAsync()}
 'pause' {$player.TryPauseAsync()}
 'next' {$player.TrySkipNextAsync()}
 'previous' {$player.TrySkipPreviousAsync()}
 }
 if($operation){$info.accepted=Resolve-MediaResult $operation ([bool])}
 $media=Resolve-MediaResult ($player.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
 $info.title=$media.Title;$info.artist=$media.Artist
 $info.playing=$player.GetPlaybackInfo().PlaybackStatus.ToString() -eq 'Playing'
}
try {
 Add-Type -Path (Join-Path $PSScriptRoot 'MediaVolume.cs')
 if($Action -ne 'volume'){$Level=-1}
 $info.volume=[MediaVolume]::ReadOrSet($apps[$Client],$Level)
 if($Action -eq 'volume'){$info.accepted=$info.volume -eq $Level}
} catch { $info.volume=-1 }
$info | ConvertTo-Json -Compress
