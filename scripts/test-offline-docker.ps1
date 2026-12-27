<#
.SYNOPSIS
在禁止公网的临时 Docker 网络验证镜像迁移、API、角色初始化及前端代理。
.DESCRIPTION
使用已存在的 PostgreSQL 镜像和内存数据库，不发布宿主端口，不操作业务数据库。
清理只针对本脚本创建的随机命名容器和网络，不删除镜像或数据卷。
#>
[CmdletBinding()]
param(
  [string]$Image = 'nova-harness:1.0.0',
  [string]$PostgresImage = 'postgres:17-alpine'
)
$ErrorActionPreference = 'Stop'
$taskSuffix = [guid]::NewGuid().ToString('N').Substring(0,12)
$taskNetwork = 'nova-hub-check-' + $taskSuffix
$taskDatabase = 'nova-hub-pg-' + $taskSuffix
$taskApi = 'nova-hub-api-' + $taskSuffix
$taskAdmin = 'nova-hub-admin-' + $taskSuffix
$taskPassword = [guid]::NewGuid().ToString('N')
$taskDatabaseUrl = 'postgresql://harness_check:' + $taskPassword + '@' + $taskDatabase + ':5432/harness_check'
$taskContainers = [Collections.Generic.List[string]]::new()
$taskNetworkCreated = $false
function Invoke-CheckDocker([string[]]$Arguments) {
  $taskResult = & docker @Arguments
  if ($LASTEXITCODE -ne 0) { throw "Docker 检查失败：$($Arguments[0])" }
  return $taskResult
}
try {
  Invoke-CheckDocker @('image','inspect',$Image,'--format','{{.Id}}') | Out-Null
  Invoke-CheckDocker @('image','inspect',$PostgresImage,'--format','{{.Id}}') | Out-Null
  Invoke-CheckDocker @('network','create','--internal',$taskNetwork) | Out-Null
  $taskNetworkCreated = $true
  Invoke-CheckDocker @('run','-d','--pull','never','--name',$taskDatabase,'--network',$taskNetwork,
    '--tmpfs','/var/lib/postgresql/data:rw,size=512m','-e','POSTGRES_USER=harness_check',
    '-e',('POSTGRES_PASSWORD='+$taskPassword),'-e','POSTGRES_DB=harness_check',$PostgresImage) | Out-Null
  $taskContainers.Add($taskDatabase)
  $taskReady = $false
  for ($taskAttempt=0; $taskAttempt -lt 30; $taskAttempt++) {
    & docker exec $taskDatabase pg_isready -U harness_check -d harness_check *> $null
    if ($LASTEXITCODE -eq 0) { $taskReady=$true; break }
    Start-Sleep -Seconds 1
  }
  if (!$taskReady) { throw '临时 PostgreSQL 启动超时。' }
  Write-Output '隔离临时数据库就绪，开始迁移及 seed。'
  Invoke-CheckDocker @('run','--rm','--pull','never','--network',$taskNetwork,
    '-e',('DATABASE_URL='+$taskDatabaseUrl),'-e','CHECKPOINT_DISABLE=1',
    $Image,'sh','-c','pnpm prisma:migrate && pnpm prisma:seed')
  Invoke-CheckDocker @('run','-d','--pull','never','--name',$taskApi,'--network',$taskNetwork,
    '--network-alias','hub-api','-e',('DATABASE_URL='+$taskDatabaseUrl),'-e','NOVA_HUB_PORT=3200',
    '-e','NOVA_HUB_AUTH_ENABLED=false',$Image,'node','apps/hub-api/dist/main.js') | Out-Null
  $taskContainers.Add($taskApi)
  $taskReady = $false
  for ($taskAttempt=0; $taskAttempt -lt 40; $taskAttempt++) {
    & docker exec $taskApi wget -qO- http://127.0.0.1:3200/api/v1/health *> $null
    if ($LASTEXITCODE -eq 0) { $taskReady=$true; break }
    Start-Sleep -Seconds 1
  }
  if (!$taskReady) { & docker logs --tail 20 $taskApi; throw 'API 健康检查超时。' }
  $taskHealth = Invoke-CheckDocker @('exec',$taskApi,'wget','-qO-','http://127.0.0.1:3200/api/v1/health')
  Write-Output "免登录 API 健康结果：$taskHealth"
  $taskRoles = Invoke-CheckDocker @('exec',$taskApi,'wget','-qO-','http://127.0.0.1:3200/api/v1/roles')
  $taskRoleRows = $taskRoles | ConvertFrom-Json
  if (@($taskRoleRows).Count -lt 7) { throw '默认角色初始化数量不足。' }
  Write-Output "免登录角色目录：$(@($taskRoleRows).Count) 个角色。"
  Invoke-CheckDocker @('run','-d','--pull','never','--name',$taskAdmin,'--network',$taskNetwork,
    '-e','NOVA_HUB_PROXY=http://hub-api:3200',$Image,'pnpm','--filter','@nova-cbb/hub-admin','preview') | Out-Null
  $taskContainers.Add($taskAdmin)
  $taskReady = $false
  for ($taskAttempt=0; $taskAttempt -lt 30; $taskAttempt++) {
    & docker exec $taskAdmin wget -qO- http://127.0.0.1:3210/api/v1/health *> $null
    if ($LASTEXITCODE -eq 0) { $taskReady=$true; break }
    Start-Sleep -Seconds 1
  }
  if (!$taskReady) { & docker logs --tail 20 $taskAdmin; throw '前端代理健康检查超时。' }
  $taskHtml = Invoke-CheckDocker @('exec',$taskAdmin,'wget','-qO-','http://127.0.0.1:3210/')
  if (($taskHtml -join "`n") -notmatch '<html') { throw '前端未返回 HTML。' }
  Write-Output '隔离网络中的迁移、seed、免登录 API、角色目录、前端 HTML 与代理全部通过。'
} finally {
  # 只清理本次随机命名目标；不触碰已有容器、卷或镜像。
  foreach ($taskContainer in $taskContainers) { & docker rm -f $taskContainer | Out-Null }
  if ($taskNetworkCreated) { & docker network rm $taskNetwork | Out-Null }
}
