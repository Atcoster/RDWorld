@echo off
title RepDomWorld - Santo Domingo
cd /d "%~dp0"
where npm >nul 2>nul
if errorlevel 1 (
  echo [ERROR] No se encontro Node.js / npm en el sistema.
  pause
  exit /b 1
)
echo Iniciando RepDomWorld (Vite + TypeScript)...
npm run dev -- --open
