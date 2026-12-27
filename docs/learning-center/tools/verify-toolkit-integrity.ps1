<# 对照工具包内 SHA256SUMS.json 检查所有列出的文件；这是传输完整性校验，不是签名或安全审计。 #>
param([string]$Root = $PSScriptRoot)
$ErrorActionPreference = 'Stop'
$toolRoot = (Resolve-Path -LiteralPath $Root).Path.TrimEnd('\', '/')
$entries = @(Get-Content -LiteralPath (Join-Path $toolRoot 'SHA256SUMS.json') -Raw -Encoding utf8 | ConvertFrom-Json)
foreach ($entry in $entries) {
  $target = [IO.Path]::GetFullPath((Join-Path $toolRoot $entry.path))
  if (-not $target.StartsWith($toolRoot + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) { throw "清单路径越界：$($entry.path)" }
  $item = Get-Item -LiteralPath $target
  if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw "不接受链接：$($entry.path)" }
  if ($item.Length -ne $entry.bytes) { throw "文件长度不符：$($entry.path)" }
  $hash = (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash
  if ($hash -ne $entry.sha256) { throw "SHA256 不符：$($entry.path)" }
}
Write-Output "PASS：$($entries.Count) 个文件通过 SHA256 清单校验。"
