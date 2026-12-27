<# 打包已准备的两套 SDD 工具：保留运行依赖，不带准备缓存、虚拟环境或测试目录；生成 SHA256 校验清单。 #>
param(
  [string]$InputDirectory = 'D:\nova-package\sdd-toolkits-20261019',
  [string]$OutputDirectory = 'D:\nova-package'
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$inputRoot = (Resolve-Path -LiteralPath $InputDirectory).Path
$outputRoot = (Resolve-Path -LiteralPath $OutputDirectory).Path

function Get-ToolFiles([string]$Directory) {
  foreach ($item in Get-ChildItem -LiteralPath $Directory -Force) {
    if ($item.Name -in @('.venv', '__pycache__', 'data', 'cache') -or $item.Extension -eq '.pyc') { continue }
    if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw "工具材料不能依赖目录链接：$($item.FullName)" }
    if ($item.PSIsContainer) { Get-ToolFiles $item.FullName } else { $item.FullName }
  }
}

foreach ($tool in @('openspec', 'spec-kit')) {
  $toolRoot = (Resolve-Path -LiteralPath (Join-Path $inputRoot $tool)).Path
  if (-not $toolRoot.StartsWith($inputRoot + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) { throw '工具根目录越界。' }
  foreach ($required in @('README-中文.md', 'VERIFICATION.md', 'source', 'project-seed')) {
    if (-not (Test-Path -LiteralPath (Join-Path $toolRoot $required))) { throw "缺少材料：$tool/$required" }
  }
  $checksums = @(Get-ToolFiles $toolRoot | Where-Object { [IO.Path]::GetFileName($_) -ne 'SHA256SUMS.json' } | ForEach-Object {
    [ordered]@{ path = [IO.Path]::GetRelativePath($toolRoot, $_).Replace('\', '/'); bytes = (Get-Item -LiteralPath $_).Length; sha256 = (Get-FileHash -LiteralPath $_ -Algorithm SHA256).Hash.ToLowerInvariant() }
  })
  [IO.File]::WriteAllText((Join-Path $toolRoot 'SHA256SUMS.json'), (ConvertTo-Json -InputObject $checksums -Depth 4), [Text.UTF8Encoding]::new($false))
  $name = if ($tool -eq 'openspec') { 'openspec-1.14.3-windows-offline-20261019.zip' } else { 'spec-kit-1.2.1-windows-py312-offline-20261019.zip' }
  $archivePath = Join-Path $outputRoot $name
  if (Test-Path -LiteralPath $archivePath) { throw "目标已存在，未覆盖：$archivePath" }
  $stream = [IO.File]::Open($archivePath, [IO.FileMode]::CreateNew)
  $archive = [IO.Compression.ZipArchive]::new($stream, [IO.Compression.ZipArchiveMode]::Create)
  try {
    foreach ($file in Get-ToolFiles $toolRoot) {
      $entryName = $tool + '/' + [IO.Path]::GetRelativePath($toolRoot, $file).Replace('\', '/')
      [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $file, $entryName, [IO.Compression.CompressionLevel]::Optimal) | Out-Null
    }
  } finally { $archive.Dispose(); $stream.Dispose() }
  $result = Get-Item -LiteralPath $archivePath
  if ($result.Length -ge 2GB) { throw "归档超过 2GB，未作为合格交付：$archivePath" }
  [pscustomobject]@{ Path = $archivePath; Bytes = $result.Length; Files = $checksums.Count + 1; SHA256 = (Get-FileHash -LiteralPath $archivePath -Algorithm SHA256).Hash }
}
