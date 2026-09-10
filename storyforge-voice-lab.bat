@echo off
setlocal
cd /d "%~dp0"

rem Start the two existing local launchers together. They retain ownership of
rem their own prerequisite checks, first-run setup, services, and browsers.
set "STORYFORGE_LAUNCHER=%~dp0storyforge-local.bat"
set "VOICE_LAB_LAUNCHER=%~dp0experiments\voice-lab\voice-lab.bat"
set "MISSING_LAUNCHER=0"

if not exist "%STORYFORGE_LAUNCHER%" (
  echo [!] StoryForge launcher is missing:
  echo     %STORYFORGE_LAUNCHER%
  set "MISSING_LAUNCHER=1"
)

if not exist "%VOICE_LAB_LAUNCHER%" (
  echo [!] Voice Lab launcher is missing:
  echo     %VOICE_LAB_LAUNCHER%
  set "MISSING_LAUNCHER=1"
)

if "%MISSING_LAUNCHER%"=="1" (
  echo.
  echo [!] Neither application was started. Restore the missing file^(s^) and try again.
  exit /b 1
)

echo [*] Starting StoryForge local launcher...
start "StoryForge local launcher" /d "%~dp0" "%ComSpec%" /c call "%STORYFORGE_LAUNCHER%"
if errorlevel 1 (
  echo [!] Could not start the StoryForge launcher.
  exit /b 1
)

echo [*] Starting Voice Lab launcher...
set "VOICE_LAB_NO_BROWSER=1"
start "Voice Lab launcher" /d "%~dp0experiments\voice-lab" "%ComSpec%" /c call "%VOICE_LAB_LAUNCHER%"
if errorlevel 1 (
  echo [!] Could not start the Voice Lab launcher.
  exit /b 1
)

echo.
echo [*] Both launchers were started in separate console windows.
echo     StoryForge: http://localhost:3100
echo     Voice Lab is embedded in StoryForge (standalone URL: http://localhost:5173)
echo.
echo Each launcher reports its own prerequisites and startup status.
exit /b 0
