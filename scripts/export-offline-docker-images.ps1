[CmdletBinding()]
param(
  [string]$OutputDirectory = 'D:/nova-hub-delivery/images',
  [string]$Image = 'nova-harness:1.0.0',
  [switch]$IncludePostgres
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$repositoryRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$taskOutput = [System.IO.Path]::GetFullPath($OutputDirectory)
New-Item -ItemType Directory -Force -Path $taskOutput | Out-Null
$archivePath = Join-Path $taskOutput 'nova-harness-docker-images-1.0.0.tgz'
$tarPath = Join-Path $taskOutput 'nova-harness-docker-images-1.0.0.tar'
$checksumPath = "$archivePath.sha256"

if ([System.IO.Path]::GetDirectoryName([System.IO.Path]::GetFullPath($tarPath)) -ne $taskOutput) {
  throw '临时镜像文件越过输出目录。'
}
if ((Test-Path -LiteralPath $archivePath) -or (Test-Path -LiteralPath $tarPath)) { throw '输出文件已存在，请提供新的交付目录；不覆盖旧镜像。' }

docker version --format 'Docker Server {{.Server.Version}}' | Out-Host
if ($LASTEXITCODE -ne 0) {
  throw 'Docker Engine is unavailable. Start Docker Desktop first.'
}

Write-Host "Building $Image (linux/amd64) ..."
docker build --platform linux/amd64 --tag $Image $repositoryRoot
if ($LASTEXITCODE -ne 0) {
  throw 'Nova Harness image build failed.'
}

$taskImages = @($Image)
if ($IncludePostgres) {
  docker image inspect postgres:17-alpine *> $null
  if ($LASTEXITCODE -ne 0) {
    Write-Host 'Pulling postgres:17-alpine ...'
    docker pull postgres:17-alpine
    if ($LASTEXITCODE -ne 0) {
      throw 'PostgreSQL image pull failed.'
    }
  }
  $taskImages += 'postgres:17-alpine'
}

try {
  Write-Host 'Exporting images to temporary TAR ...'
  # 外部 PostgreSQL Compose 只需要同一个 Hub 镜像；数据库镜像按开关另行携带。
  docker save --output $tarPath @taskImages
  if ($LASTEXITCODE -ne 0) {
    throw 'Docker image export failed.'
  }

  Write-Host 'Compressing TAR to a docker-load-compatible TGZ ...'
  $source = [System.IO.File]::OpenRead($tarPath)
  try {
    $target = [System.IO.File]::Create($archivePath)
    try {
      $gzip = [System.IO.Compression.GZipStream]::new(
        $target,
        [System.IO.Compression.CompressionLevel]::Optimal,
        $false
      )
      try {
        $source.CopyTo($gzip)
      }
      finally {
        $gzip.Dispose()
      }
    }
    finally {
      $target.Dispose()
    }
  }
  finally {
    $source.Dispose()
  }

  $hash = (Get-FileHash -LiteralPath $archivePath -Algorithm SHA256).Hash
  [System.IO.File]::WriteAllText(
    $checksumPath,
    "$hash  $([System.IO.Path]::GetFileName($archivePath))`n",
    [System.Text.UTF8Encoding]::new($false)
  )
  Write-Host "Created: $archivePath"
  Write-Host "Checksum: $checksumPath"
}
finally {
  if (Test-Path -LiteralPath $tarPath) {
    Remove-Item -LiteralPath $tarPath -Force
  }
}
