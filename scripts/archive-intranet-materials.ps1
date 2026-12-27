<#
.SYNOPSIS
按源码、Windows 开发和 npm 原始包三类归档，每卷不超过 1.8 GB。
.DESCRIPTION
只读取指定材料，不删除或覆盖旧归档，不携带 node_modules、机器级 projects 链接或 .env。
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory)][string]$MaterialsDirectory,
  [Parameter(Mandatory)][string]$OutputDirectory,
  [string]$SevenZip = 'C:/Program Files/7-Zip/7z.exe'
)
$ErrorActionPreference = 'Stop'
$taskMaterials = [IO.Path]::GetFullPath($MaterialsDirectory)
$taskOutput = [IO.Path]::GetFullPath($OutputDirectory)
if (!(Test-Path -LiteralPath $SevenZip -PathType Leaf)) { throw '请提供已安装的 7-Zip 程序。' }
if ($taskOutput.StartsWith($taskMaterials + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) {
  throw '归档输出必须位于材料目录之外，避免归档自身。'
}
New-Item -ItemType Directory -Force -Path $taskOutput | Out-Null
function Write-MaterialArchive([string]$Name, [string[]]$Inputs, [string[]]$Excludes) {
  $taskArchive = Join-Path $taskOutput ($Name + '.7z')
  if ((Test-Path -LiteralPath $taskArchive) -or (Test-Path -LiteralPath ($taskArchive + '.001'))) { throw "归档已存在：$taskArchive" }
  foreach ($taskInput in $Inputs) {
    if (!(Test-Path -LiteralPath (Join-Path $taskMaterials $taskInput))) { throw "缺少材料：$taskInput" }
  }
  & $SevenZip a -t7z -mx=1 -mmt=2 -v1800000000b -bso0 -bsp0 $taskArchive @Inputs @Excludes
  if ($LASTEXITCODE -ne 0) { throw "归档失败：$Name" }
  & $SevenZip t -bso0 -bsp0 ($taskArchive + '.001')
  if ($LASTEXITCODE -ne 0) { throw "归档 CRC 检查失败：$Name" }
  Write-Output "归档与 CRC 检查通过：$taskArchive.001"
}
Push-Location $taskMaterials
try {
  Write-MaterialArchive 'harness-hub-source' @('workspace') @('-xr!node_modules','-xr!dist','-xr!.git','-xr!.env','-xr!*.log')
  # 排除 projects 目录后不遍历 pnpm 的机器级项目 Junction；顶层 store 名称仍保留。
  Write-MaterialArchive 'harness-hub-dev-materials' @('toolchain','pnpm-store','assets') @('-xr!projects','-xr!tmp')
  Write-MaterialArchive 'harness-hub-npm-materials' @('registry-materials','registry-tools') @('-xr!.publish-cache','-xr!*.partial')
} finally { Pop-Location }
$taskManifest = Get-ChildItem -LiteralPath $taskOutput -File | Where-Object Name -Match '\.7z\.[0-9]+$' | ForEach-Object {
  if ($_.Length -gt 1800000000) { throw '卷大小超过发送上限。' }
  [pscustomobject]@{ file=$_.Name; bytes=$_.Length; sha256=(Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash }
}
$taskManifest | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $taskOutput 'sha256.json') -Encoding utf8
