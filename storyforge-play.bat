@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"
title StoryForge launcher

rem storyforge-play.bat - one launcher for local play (2026-11-23).
rem Replaces storyforge-voice-lab.bat + storyforge-local.bat for daily use;
rem those two files are kept unchanged.
rem
rem Why this exists: with the old launcher the web window could receive a
rem stop signal right after "Ready" ("Terminate batch job (Y/N)?"), the
rem server died, and the browser opened on a dead port. This launcher
rem   1. refuses to start on top of half-running leftovers,
rem   2. runs the web server with node directly, in a loop that restarts it,
rem   3. opens the browser only after the site really answers.

set "WEB_DIR=%~dp0apps\web"
set "WEB_PORT=3100"
set "BRIDGE_PORT=8791"
set "INNGEST_PORT=8288"
set "AGY_BRIDGE_PORT=8792"

echo [*] Checking Node.js...
where node >nul 2>nul
if errorlevel 1 (
  echo [!] Node.js not found on PATH. Install Node 18+ and reopen this file.
  pause
  exit /b 1
)

if not exist "%WEB_DIR%\node_modules\next\dist\bin\next" (
  echo [!] Web dependencies are missing. Run storyforge-local.bat once ^(it installs them^), then use this file.
  pause
  exit /b 1
)

if not exist "%WEB_DIR%\.env.development.local" (
  echo [!] apps\web\.env.development.local is missing. Run storyforge-local.bat once ^(first-run setup^), then use this file.
  pause
  exit /b 1
)

:check_leftovers
set "LEFTOVER="
for %%p in (%WEB_PORT% %BRIDGE_PORT% %INNGEST_PORT% %AGY_BRIDGE_PORT%) do (
  netstat -ano | findstr /r /c:":%%p .*LISTENING" >nul 2>nul
  if not errorlevel 1 set "LEFTOVER=!LEFTOVER! %%p"
)
if defined LEFTOVER (
  echo.
  echo [!] Something from an earlier start is still running on port^(s^):!LEFTOVER!
  echo     Close the old "storyforge web", "storyforge inngest" and
  echo     "storyforge claude bridge" and "storyforge agy bridge" windows, then press a key to check again.
  echo     ^(3100 = web, 8791 = Claude bridge, 8288 = Inngest, 8792 = agy image bridge^)
  pause >nul
  goto check_leftovers
)

echo [*] Checking Docker...
docker info >nul 2>nul
if not errorlevel 1 goto docker_ok
echo [*] Docker is not running. Trying to start Docker Desktop...
rem Docker Desktop installs either for all users (Program Files) or for one
rem user (LocalAppData\Programs\DockerDesktop); look in both.
if exist "%ProgramFiles%\Docker\Docker\Docker Desktop.exe" start "" "%ProgramFiles%\Docker\Docker\Docker Desktop.exe"
if exist "%LOCALAPPDATA%\Programs\DockerDesktop\Docker Desktop.exe" start "" "%LOCALAPPDATA%\Programs\DockerDesktop\Docker Desktop.exe"
set /a DOCKER_TRIES=0
:wait_docker
timeout /t 5 /nobreak >nul
docker info >nul 2>nul
if not errorlevel 1 goto docker_ok
set /a DOCKER_TRIES+=1
if !DOCKER_TRIES! geq 36 (
  echo [!] Docker did not come up in 3 minutes. Start Docker Desktop by hand and reopen this file.
  pause
  exit /b 1
)
echo     waiting for Docker... ^(!DOCKER_TRIES!/36^)
goto wait_docker
:docker_ok
echo     Docker is running.

where claude >nul 2>nul
if errorlevel 1 (
  echo [!] Claude Code was not found on PATH. Stories that use the Claude subscription will fail.
)

curl -s -o nul --max-time 2 http://localhost:11434 >nul 2>nul
if errorlevel 1 (
  echo [i] Ollama is not running. That is fine for stories on the Claude subscription;
  echo     only stories set to local Ollama models need it.
)

echo [*] Starting local Supabase ^(database^)...
call npx supabase start
if errorlevel 1 (
  echo [!] "supabase start" failed. See the output above.
  pause
  exit /b 1
)

rem The bridge and the web server must share one token, so both are always
rem started together from here (that is why leftovers are refused above).
set "CLAUDE_BRIDGE_TOKEN="
for /f "delims=" %%b in ('node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"') do set "CLAUDE_BRIDGE_TOKEN=%%b"
set "CLAUDE_BRIDGE_URL=http://127.0.0.1:%BRIDGE_PORT%"
if not defined CLAUDE_BRIDGE_TOKEN (
  echo [!] Could not make a session token; the Claude bridge was not started.
) else (
  echo [*] Starting Claude bridge window...
  start "storyforge claude bridge" /d "%WEB_DIR%" cmd /k "for /l %%i in (1,1,100) do (node scripts\claude-bridge.mjs & echo. & echo [bridge stopped - restarting in 3 seconds, close this window to stop] & timeout /t 3 /nobreak >nul)"
)

rem Chapter images through Antigravity (agy): same one-token-for-both pattern.
set "AGY_IMAGE_BRIDGE_TOKEN="
for /f "delims=" %%b in ('node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"') do set "AGY_IMAGE_BRIDGE_TOKEN=%%b"
set "AGY_IMAGE_BRIDGE_URL=http://127.0.0.1:%AGY_BRIDGE_PORT%"
set "AGY_IMAGE_BRIDGE_PORT=%AGY_BRIDGE_PORT%"
if not defined AGY_IMAGE_BRIDGE_TOKEN (
  echo [!] Could not make a session token; the agy image bridge was not started.
) else (
  echo [*] Starting agy image bridge window...
  start "storyforge agy bridge" /d "%WEB_DIR%" cmd /k "for /l %%i in (1,1,100) do (node scripts\agy-image-bridge.mjs & echo. & echo [agy bridge stopped - restarting in 3 seconds, close this window to stop] & timeout /t 3 /nobreak >nul)"
)

echo [*] Starting Inngest window ^(world research^)...
start "storyforge inngest (local)" /d "%WEB_DIR%" cmd /k "for /l %%i in (1,1,100) do (call npx inngest-cli@latest dev -u http://localhost:%WEB_PORT%/api/inngest & echo. & echo [inngest stopped - restarting in 3 seconds, close this window to stop] & timeout /t 3 /nobreak >nul)"

echo [*] Starting web window...
start "storyforge web (local)" /d "%WEB_DIR%" cmd /k "for /l %%i in (1,1,100) do (node node_modules\next\dist\bin\next dev -p %WEB_PORT% & echo. & echo [web server stopped - restarting in 3 seconds, close this window to stop] & timeout /t 3 /nobreak >nul)"

netstat -ano | findstr /r /c:":8000 .*LISTENING" >nul 2>nul
if not errorlevel 1 (
  echo [i] Voice Lab is already running; not starting it again.
) else (
  if exist "%~dp0experiments\voice-lab\voice-lab.bat" (
    echo [*] Starting Voice Lab...
    set "VOICE_LAB_NO_BROWSER=1"
    start "Voice Lab launcher" /d "%~dp0experiments\voice-lab" "%ComSpec%" /c call "%~dp0experiments\voice-lab\voice-lab.bat"
  ) else (
    echo [i] Voice Lab launcher not found; skipping it.
  )
)

echo [*] Waiting for the site to answer ^(the first start can take a minute^)...
set /a WEB_TRIES=0
:wait_web
timeout /t 3 /nobreak >nul
set "HTTP_CODE="
for /f "delims=" %%c in ('curl -s -o nul -w "%%{http_code}" --max-time 30 http://localhost:%WEB_PORT%/ 2^>nul') do set "HTTP_CODE=%%c"
if "!HTTP_CODE!"=="200" goto web_up
if "!HTTP_CODE!"=="307" goto web_up
if "!HTTP_CODE!"=="302" goto web_up
set /a WEB_TRIES+=1
if !WEB_TRIES! geq 60 (
  echo [!] The site did not answer in 3 minutes ^(last code: !HTTP_CODE!^).
  echo     Look at the "storyforge web" window for the error.
  pause
  exit /b 1
)
echo     not up yet... ^(!WEB_TRIES!/60^)
goto wait_web

:web_up
echo [*] The site is up. Opening the browser...
start "" http://localhost:%WEB_PORT%

echo.
echo  StoryForge is running:  http://localhost:%WEB_PORT%
echo  Voice Lab is the tab inside each story ^(standalone: http://localhost:5173^)
echo  Database screen: http://127.0.0.1:55323    Mail catcher: http://127.0.0.1:55324
echo.
echo  To stop: close the web, Inngest, Claude bridge and agy bridge windows.
echo  The database keeps running in Docker; stop it with: npx supabase stop
echo.
pause
