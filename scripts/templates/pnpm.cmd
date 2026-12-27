@echo off
setlocal EnableExtensions DisableDelayedExpansion
set "NOVA_NODE=%~dp0node\bin"
set "NOVA_PNPM=%~dp0pnpm\node_modules\pnpm\bin\pnpm.cjs"
if not exist "%NOVA_NODE%\node.exe" set "NOVA_NODE=%~dp0node"
if not exist "%NOVA_PNPM%" set "NOVA_PNPM=%~dp0pnpm\bin\pnpm.cjs"
if not exist "%NOVA_NODE%\node.exe" goto missing
if not exist "%NOVA_PNPM%" goto missing
for %%I in ("%~dp0..") do set "NOVA_MATERIALS=%%~fI"
set "PATH=%~dp0;%NOVA_NODE%;%PATH%"
set "PRISMA_QUERY_ENGINE_LIBRARY=%NOVA_MATERIALS%\assets\prisma\query_engine-windows.dll.node"
set "PRISMA_SCHEMA_ENGINE_BINARY=%NOVA_MATERIALS%\assets\prisma\schema-engine-windows.exe"
if not exist "%PRISMA_QUERY_ENGINE_LIBRARY%" goto missing
if not exist "%PRISMA_SCHEMA_ENGINE_BINARY%" goto missing
set "PRISMA_GENERATE_SKIP_AUTOINSTALL=1"
set "PRISMA_HIDE_UPDATE_MESSAGE=1"
set "CHECKPOINT_DISABLE=1"
set "COREPACK_ENABLE_NETWORK=0"
if exist "%~dp0node\bin\node.exe" set "npm_config_offline=true"
set "npm_config_update_notifier=false"
set "npm_config_manage_package_manager_versions=false"
set "npm_config_store_dir=%NOVA_MATERIALS%\pnpm-store"
set "TEMP=%NOVA_MATERIALS%\temp"
if not exist "%TEMP%\" mkdir "%TEMP%"
if not exist "%TEMP%\" exit /b 1
set "TMP=%TEMP%"
"%NOVA_NODE%\node.exe" "%NOVA_PNPM%" %*
exit /b %ERRORLEVEL%

:missing
echo Missing portable Node, pnpm or Prisma engines. Check the offline materials. 1>&2
exit /b 1
