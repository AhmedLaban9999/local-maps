@echo off
rem Domty maps: opens the Arabic "request a map" window.
powershell.exe -NoProfile -ExecutionPolicy Bypass -STA -WindowStyle Hidden -File "%~dp0tools\map-request.ps1"