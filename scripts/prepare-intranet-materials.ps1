<#
.SYNOPSIS
在独立目录准备当前工作树、固定工具链和项目专用 pnpm 10 store，并执行构建。
.DESCRIPTION
保留原仓库改动，不携带 .env、Git 数据、旧 node_modules 或机器级 store 链接。
只准备 Windows x64 开发材料；Linux 部署使用单独构建的 Docker 镜像。
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory)][string]$OutputDirectory,
  [string]$NodePath = (Get-Command node.exe -ErrorAction Stop).Source,
  [Parameter(Mandatory)][string]$PnpmPackagePath
)
$ErrorActionPreference = 'Stop'
$taskSource = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$taskOutput = [IO.Path]::GetFullPath($OutputDirectory)
$taskWorkspace = Join-Path $taskOutput 'workspace'
if ($taskOutput.StartsWith($taskSource + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) {
  throw '交付目录必须位于仓库之外，避免把产物复制回自身。'
}
if (Test-Path -LiteralPath $taskWorkspace) { throw '源码副本已存在；不覆盖旧材料，请提供新目录。' }
$taskPnpmMetadata = Get-Content -LiteralPath (Join-Path $PnpmPackagePath 'package.json') -Raw | ConvertFrom-Json
if ($taskPnpmMetadata.version -ne '10.34.6') { throw '必须提供 pnpm 10.34.6 的真实程序目录。' }
$taskFiles = & git -C $taskSource ls-files --cached --others --exclude-standard
if ($LASTEXITCODE -ne 0) { throw '无法读取当前源码文件清单。' }
New-Item -ItemType Directory -Force -Path $taskWorkspace,(Join-Path $taskOutput 'logs'),(Join-Path $taskOutput 'temp') | Out-Null
foreach ($taskRelative in $taskFiles) {
  if ($taskRelative -match '(^|/)(\.playwright-mcp|\.nova|node_modules|dist|coverage)(/|$)' -or
      $taskRelative -match '(^|/)\.env($|\.)' -and $taskRelative -notmatch '\.env\.example$' -or
      $taskRelative -match '\.(log|7z|tgz|tar)(\.[0-9]+)?$') { continue }
  $taskFile = Join-Path $taskSource $taskRelative
  if (!(Test-Path -LiteralPath $taskFile -PathType Leaf)) { continue }
  $taskDestination = [IO.Path]::GetFullPath((Join-Path $taskWorkspace $taskRelative))
  if (!$taskDestination.StartsWith($taskWorkspace + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) {
    throw '源码文件路径越界。'
  }
  New-Item -ItemType Directory -Force -Path (Split-Path $taskDestination) | Out-Null
  Copy-Item -LiteralPath $taskFile -Destination $taskDestination
}
$taskTools = Join-Path $taskOutput 'toolchain'
New-Item -ItemType Directory -Force -Path (Join-Path $taskTools 'node/node_modules') | Out-Null
Copy-Item -LiteralPath $NodePath -Destination (Join-Path $taskTools 'node/node.exe')
Copy-Item -LiteralPath (Join-Path (Split-Path $NodePath) 'node_modules/npm') -Destination (Join-Path $taskTools 'node/node_modules/npm') -Recurse
Copy-Item -LiteralPath $PnpmPackagePath -Destination (Join-Path $taskTools 'pnpm') -Recurse
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'templates/pnpm.cmd') -Destination (Join-Path $taskTools 'pnpm.cmd')
$taskNode = Join-Path $taskTools 'node/node.exe'
$taskPnpm = Join-Path $taskTools 'pnpm/bin/pnpm.cjs'
$env:PATH = (Split-Path $taskNode) + ';' + $env:PATH
$env:TEMP = Join-Path $taskOutput 'temp'
$env:TMP = $env:TEMP
$env:XDG_CACHE_HOME = Join-Path $taskOutput 'cache'
$env:npm_config_cache = Join-Path $taskOutput 'npm-cache'
$env:DATABASE_URL = 'postgresql://offline:offline@127.0.0.1:5432/offline'
$taskStore = Join-Path $taskOutput 'pnpm-store'
# 清除来源令牌：本次只访问公共 npm，不把当前会话凭据传入生命周期脚本。
foreach ($taskVariable in (Get-ChildItem Env: | Where-Object Name -Match 'TOKEN|PASSWORD|SECRET|API_KEY')) {
  Remove-Item -LiteralPath ('Env:' + $taskVariable.Name)
}
function Invoke-MaterialStep([string]$Name, [string[]]$Arguments) {
  $taskLog = Join-Path $taskOutput ('logs/' + $Name + '.log')
  Write-Output "开始：$Name；日志：$taskLog"
  & $taskNode $taskPnpm @Arguments *> $taskLog
  if ($LASTEXITCODE -ne 0) {
    Get-Content -LiteralPath $taskLog -Tail 25
    throw "材料准备失败：$Name"
  }
  Write-Output "完成：$Name"
}
Push-Location $taskWorkspace
try {
  Invoke-MaterialStep 'install-pnpm10' @('install','--frozen-lockfile','--store-dir',$taskStore)
  Invoke-MaterialStep 'prisma-generate' @('prisma:generate')
  Invoke-MaterialStep 'build' @('build')
  $taskEngines = Get-ChildItem -LiteralPath (Join-Path $taskWorkspace 'node_modules/.pnpm') -Directory -Filter '@prisma+engines@*'
  if ($taskEngines.Count -ne 1) { throw 'Prisma 引擎版本不唯一，拒绝生成离线资产。' }
  $taskEngineRoot = Join-Path $taskEngines.FullName 'node_modules/@prisma/engines'
  $taskAssetRoot = Join-Path $taskOutput 'assets/prisma'
  New-Item -ItemType Directory -Force -Path $taskAssetRoot | Out-Null
  foreach ($taskName in @('query_engine-windows.dll.node','schema-engine-windows.exe','LICENSE')) {
    Copy-Item -LiteralPath (Join-Path $taskEngineRoot $taskName) -Destination $taskAssetRoot
  }
  & $taskNode $taskPnpm exec tsx scripts/registry-materials.ts inventory --directory (Join-Path $taskOutput 'registry-materials')
  if ($LASTEXITCODE -ne 0) { throw '依赖清单生成失败。' }
  Write-Output "材料准备与构建成功：$taskOutput"
} finally { Pop-Location }
