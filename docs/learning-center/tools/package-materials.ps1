<# 生成主学习包、独立汇报包和项目源码包；不跟随目录链接，不覆盖已有文件。 #>
param(
  [string]$OutputDirectory = 'D:\nova-package',
  [ValidatePattern('^\d{8}(?:-[a-z0-9]+)?$')][string]$DeliveryTag = '20261019'
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$documentRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))
New-Item -ItemType Directory -Path $OutputDirectory -Force | Out-Null
$outputRoot = (Resolve-Path -LiteralPath $OutputDirectory).Path

function Get-MaterialFiles([string]$Directory) {
  foreach ($item in Get-ChildItem -LiteralPath $Directory -Force) {
    if ($item.Name -in @('node_modules', 'dist', '.data', '.git')) { continue }
    if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { continue }
    if ($item.PSIsContainer) { Get-MaterialFiles $item.FullName } else { $item.FullName }
  }
}

function New-MaterialArchive([string]$Name, [string]$Base, [string[]]$Folders, [bool]$Main = $false) {
  $target = Join-Path $outputRoot $Name
  if (Test-Path -LiteralPath $target) { throw "目标已存在，未覆盖：$target" }
  $stream = [IO.File]::Open($target, [IO.FileMode]::CreateNew)
  $archive = [IO.Compression.ZipArchive]::new($stream, [IO.Compression.ZipArchiveMode]::Create)
  try {
    foreach ($folder in $Folders) {
      foreach ($file in Get-MaterialFiles (Join-Path $Base $folder)) {
        $entry = [IO.Path]::GetRelativePath($Base, $file).Replace('\', '/')
        if ($Main -and ($entry -eq 'wiki/site/leadership.html' -or $entry -match 'wiki/verification/.*leadership.*\.png$')) { continue }
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $file, $entry, [IO.Compression.CompressionLevel]::Optimal) | Out-Null
      }
    }
    if ($Main) { [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, (Join-Path $documentRoot 'learning-center\START-HERE.md'), '从这里开始.md', [IO.Compression.CompressionLevel]::Optimal) | Out-Null }
  } finally { $archive.Dispose(); $stream.Dispose() }
  Get-Item -LiteralPath $target | Select-Object FullName, Length
}

New-MaterialArchive "nova-agent-vibe-coding-practical-$DeliveryTag.zip" $documentRoot @('learning-center', 'wiki', 'ai-engineering-playbook', 'reader-theme') $true
New-MaterialArchive "nova-agent-leadership-separate-$DeliveryTag.zip" $documentRoot @('leadership-brief')
New-MaterialArchive "enterprise-ticket-workshop-source-$DeliveryTag.zip" (Join-Path $documentRoot 'ai-engineering-playbook\workshop') @('service-desk')
New-MaterialArchive "requirement-change-workflow-starter-$DeliveryTag.zip" (Join-Path $documentRoot 'ai-engineering-playbook\starter') @('change-workflow')
