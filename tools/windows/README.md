# 上海篇 Windows 本地试玩包

`Tide.cs` 是 09 版的本地启动器。玩家使用方式见 [游玩说明](游玩说明.txt)。主线和夜市共用同一份程序，文件名决定默认入口。它在 `127.0.0.1:8791` 提供本机网页。使用同一浏览器和个人配置可沿用该地址的存档。开发预览的 `localhost:8943` 有独立存档。

## 从整合分支重新打包

先按[上海交接](../../docs/shanghai-09/README.md)拉齐 LFS 和依赖，在工程根运行 `npm run build`，确认成功。使用 Windows PowerShell 或 PowerShell 7，需安装带 C# 编译器的 .NET Framework 4.x。以下命令从默认构建目录 `dist` 复制文件，创建全新本地目录并校验两个入口。自定义构建时把第一行改成对应输出路径。

```powershell
$build = (Resolve-Path -LiteralPath 'dist' -ErrorAction Stop).Path
$ErrorActionPreference = 'Stop'
if (!(Test-Path -LiteralPath (Join-Path $build 'forgeax-dist.json'))) { throw '请先构建完整工程' }
$src = (Resolve-Path -LiteralPath 'tools/windows').Path
$dst = Join-Path ([IO.Path]::GetTempPath()) ('Shanghai-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $dst | Out-Null
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$main = Join-Path $dst '启动游戏.exe'
$market = Join-Path $dst '直达七街夜市.exe'
& $csc /nologo /codepage:65001 /target:winexe /optimize+ /reference:System.Drawing.dll /reference:System.Windows.Forms.dll /reference:System.Runtime.Serialization.dll "/out:$main" (Join-Path $src 'Tide.cs')
if ($LASTEXITCODE -ne 0) { throw '启动器编译失败' }
Copy-Item -LiteralPath $main -Destination $market
Copy-Item -LiteralPath $build -Destination (Join-Path $dst '游戏数据') -Recurse
Copy-Item -LiteralPath (Join-Path $src '游玩说明.txt'),(Join-Path $src '第三方许可') -Destination $dst -Recurse
foreach ($exe in @($main,$market)) {
    $report = "$exe.check.txt"
    $r = Start-Process -FilePath $exe -WindowStyle Hidden -ArgumentList @('--check',('"' + $report + '"')) -PassThru -Wait
    Get-Content -LiteralPath $report -Encoding UTF8
    if ($r.ExitCode -ne 0) { throw "校验失败 $exe" }
}
Write-Output $dst
```

两个报告均应显示 `PASS`。自检使用临时端口，校验文件清单、SHA-256、HTTP 响应、缓存和分段读取。实际游玩需用支持 WebGPU 的浏览器走一遍主线和夜市。压缩时保留两个入口、游玩说明、第三方许可和整个游戏数据目录，校验报告留给开发者。不要在游戏数据内放入日志或符号链接。

本目录保存启动器的源码和随包文档，后续更新版本时同步修改标题、版本号和说明。构建结果、个人存档和试玩录像留在本地。
