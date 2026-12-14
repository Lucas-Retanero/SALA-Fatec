@echo off
cd /d "%~dp0.."
php app\instalar.php --atualizar
echo Abra http://localhost:8000
php -S localhost:8000 -t front server.php
pause
