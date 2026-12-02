@echo off
cd /d "%~dp0"

echo ============================================
echo   Demarrage de EpilobeAI (Docker)
echo ============================================
echo.

docker compose up -d
if errorlevel 1 (
    echo.
    echo ERREUR : Docker Desktop n'est peut-etre pas lance.
    echo Ouvre Docker Desktop, attends qu'il soit pret, puis relance ce fichier.
    pause
    exit /b 1
)

echo.
echo Attente du demarrage complet des services...
ping -n 9 127.0.0.1 >nul

start http://localhost:5173

echo.
echo L'application est lancee : http://localhost:5173
echo Cette fenetre peut etre fermee sans arreter l'application.
echo.
pause
