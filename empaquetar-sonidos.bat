@echo off
rem Empaqueta los sonidos de la carpeta sonidos\ para el juego. Vuelve a ejecutarlo cada vez que cambies la carpeta.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0empaquetar-sonidos.ps1"
echo.
pause
