@echo off
title MyFundedPerps journal sync (read-only)
cd /d "%~dp0"
node mfp-sync.mjs
pause
