<#
.SYNOPSIS
从仓库的 .offline 或单独交付的 Windows 材料离线构建 Hub。
.PARAMETER MaterialsDirectory
包含 toolchain、pnpm-store 或 pnpm-store.tar、assets 的目录。默认自动识别。
.PARAMETER WorkspaceDirectory
源码目录。默认使用本脚本的上级目录。已有 node_modules 时拒绝覆盖。
#>
[CmdletBinding()]
param(
  [string]$MaterialsDirectory,
  [string]$WorkspaceDirectory
)
$ErrorActionPreference = 'Stop'
if (!$WorkspaceDirectory) { $WorkspaceDirectory = Join-Path $PSScriptRoot '..' }
$taskWorkspace = (Resolve-Path -LiteralPath $WorkspaceDirectory).ProviderPath
if (Test-Path -LiteralPath (Join-Path $taskWorkspace 'node_modules')) {
  throw '请使用没有 node_modules 的全新源码目录。已安装成功时可直接使用 toolchain\pnpm.cmd。'
}
if (!$MaterialsDirectory) {
  $MaterialsDirectory = Join-Path $taskWorkspace '.offline'
  if (!(Test-Path -LiteralPath $MaterialsDirectory -PathType Container)) {
    $MaterialsDirectory = Split-Path -Parent $taskWorkspace
  }
}
if (Test-Path -LiteralPath (Join-Path $MaterialsDirectory '.offline\toolchain') -PathType Container) {
  $MaterialsDirectory = Join-Path $MaterialsDirectory '.offline'
}
$taskMaterials = (Resolve-Path -LiteralPath $MaterialsDirectory).ProviderPath
$taskTools = Join-Path $taskMaterials 'toolchain'
$taskStore = Join-Path $taskMaterials 'pnpm-store'
$taskArchive = Join-Path $taskMaterials 'pnpm-store.tar'
$taskLauncher = Join-Path $taskTools 'pnpm.cmd'
$taskTemplate = Join-Path $PSScriptRoot 'templates\pnpm.cmd'

function Test-HubOfflineStore([string]$Directory) {
  foreach ($part in @('v10\files', 'v10\index')) {
    $path = Join-Path $Directory $part
    if (!(Test-Path -LiteralPath $path -PathType Container)) { return $false }
    if (!(Get-ChildItem -LiteralPath $path -File -Recurse | Select-Object -First 1)) { return $false }
  }
  return $true
}

function Expand-HubOfflineStore {
  if (Test-HubOfflineStore $taskStore) {
    Write-Output "复用 pnpm v10 依赖目录 $taskStore"
    return
  }
  if (Test-Path -LiteralPath $taskStore) {
    throw "已有目录 $taskStore 缺少 v10/files 或 v10/index 内容。请先移走不完整目录，再用完整材料重试。"
  }
  if (!(Test-Path -LiteralPath $taskArchive -PathType Leaf)) { throw "缺少离线依赖包 $taskArchive" }
  $tarPath = Join-Path $env:SystemRoot 'System32\tar.exe'
  if (!(Test-Path -LiteralPath $tarPath -PathType Leaf)) { throw '需要 Windows tar.exe，也可以先手工解包到 pnpm-store。' }
  # 仅在解包成功且目录校验通过后启用，避免重跑时误用半成品。
  $incoming = Join-Path $taskMaterials ('pnpm-store.partial-' + [Guid]::NewGuid().ToString('N'))
  [IO.Directory]::CreateDirectory($incoming) | Out-Null
  Write-Output "正在解包 $taskArchive"
  & $tarPath -xf $taskArchive -C $incoming
  if ($LASTEXITCODE -ne 0 -or !(Test-HubOfflineStore $incoming)) {
    throw "依赖解包失败。请核对归档、磁盘空间、v10/files 和 v10/index。未启用的文件保留在 $incoming"
  }
  [IO.Directory]::Move($incoming, $taskStore)
}

foreach ($taskFile in @(
  $taskTemplate,
  (Join-Path $taskWorkspace 'pnpm-lock.yaml'),
  (Join-Path $taskWorkspace 'pnpm-workspace.yaml'),
  (Join-Path $taskMaterials 'assets\prisma\query_engine-windows.dll.node'),
  (Join-Path $taskMaterials 'assets\prisma\schema-engine-windows.exe')
)) {
  if (!(Test-Path -LiteralPath $taskFile -PathType Leaf)) { throw "缺少材料 $taskFile" }
}
if (!(Test-Path -LiteralPath $taskTools -PathType Container)) { throw "未找到 $taskTools，请指定 -MaterialsDirectory。" }
# 启动器按自身目录定位 Node、pnpm 和 Prisma 引擎。pnpm build 内部会再次调用 pnpm。
$portable = [IO.File]::ReadAllText($taskTemplate).Replace("`r`n", "`n").TrimEnd()
$legacy = '@echo off' + "`n" + '"%~dp0node\node.exe" "%~dp0pnpm\bin\pnpm.cjs" %*'
$existing = ''
if (Test-Path -LiteralPath $taskLauncher -PathType Leaf) {
  $existing = [IO.File]::ReadAllText($taskLauncher).Replace("`r`n", "`n").TrimEnd()
  if ($existing -cne $portable -and $existing -cne $legacy) {
    throw "已有自定义启动器 $taskLauncher，请先移走并备份。"
  }
}
if ($existing -cne $portable) {
  [IO.File]::WriteAllText($taskLauncher, ($portable + "`n").Replace("`n", "`r`n"), [Text.Encoding]::ASCII)
}
$previousOffline = $env:npm_config_offline
Push-Location -LiteralPath $taskWorkspace
try {
  $env:npm_config_offline = 'true'
  $version = & $taskLauncher --version
  if ($LASTEXITCODE -ne 0 -or "$version".Trim() -ne '10.34.6') { throw '请核对随包 Node 和 pnpm 10.34.6。' }
  Expand-HubOfflineStore
  & $taskLauncher install --offline --frozen-lockfile --ignore-scripts --store-dir $taskStore
  if ($LASTEXITCODE -ne 0) { throw '离线安装失败。请核对锁文件与随包依赖，保留 --offline。' }
  & $taskLauncher prisma:generate
  if ($LASTEXITCODE -ne 0) { throw '本地 Prisma Client 生成失败。' }
  & $taskLauncher build
  if ($LASTEXITCODE -ne 0) { throw '离线构建失败。' }
  Write-Output "离线安装、Prisma 生成与构建全部通过。便携启动器 $taskLauncher"
  Write-Output '数据库迁移和实际启动另行执行。'
} finally {
  $env:npm_config_offline = $previousOffline
  Pop-Location
}
