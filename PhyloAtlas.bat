@echo off
setlocal
set "APP=%~dp0dist\index.html"
if not exist "%APP%" (
  echo PhyloAtlas is not built yet. Run: npm install ^&^& npm run build
  pause
  exit /b 1
)
set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not exist "%EDGE%" set "EDGE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if exist "%EDGE%" (
  start "" "%EDGE%" --app="file:///%APP:\=/%" --window-size=1680,980
) else (
  start "" "%APP%"
)
