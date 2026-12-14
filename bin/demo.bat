@echo off
rem Dados ficticios em SQLite, para experimentar sem MySQL.
cd /d "%~dp0.."
set FATEC_DB_DRIVER=sqlite
php app\instalar.php --demo
echo Abra http://localhost:8000
php -S localhost:8000 -t front server.php
pause
