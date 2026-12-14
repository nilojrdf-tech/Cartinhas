@echo off
setlocal
title Instalar cAirtinhas
set "DEST=%USERPROFILE%\Cartinhas"
echo.
echo  Instalando o cAirtinhas em: %DEST%
echo.
if not exist "%DEST%" mkdir "%DEST%"
copy /Y "%~dp0Cartinhas.html" "%DEST%\Cartinhas.html" >nul
copy /Y "%~dp0cartinhas.ico" "%DEST%\cartinhas.ico" >nul
rem o desinstalador fica junto do programa, para nao depender deste pacote depois
copy /Y "%~dp0desinstalar.bat" "%DEST%\desinstalar.bat" >nul
if not exist "%DEST%\cartinhas-dados.json" type nul > "%DEST%\cartinhas-dados.json"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$d=[Environment]::GetFolderPath('Desktop'); $u='file:///'+(($env:USERPROFILE+'\Cartinhas\Cartinhas.html') -replace '\\','/'); $i=$env:USERPROFILE+'\Cartinhas\cartinhas.ico'; $velho=Join-Path $d 'Cartinhas.url'; if(Test-Path $velho){$l=(Select-String -Path $velho -Pattern 'URL=' -SimpleMatch | Select-Object -First 1).Line; if($l -and (($l -replace 'URL=','') -ieq $u)){Remove-Item $velho}}; Set-Content -Path (Join-Path $d 'cAirtinhas.url') -Value @('[InternetShortcut]',('URL='+$u),('IconFile='+$i),'IconIndex=0') -Encoding ASCII"
echo  Pronto! O atalho "cAirtinhas" foi criado na Area de Trabalho.
echo  Abra pelo atalho, no Chrome ou no Edge.
echo  Na primeira vez, clique em "Usar o arquivo que ja tenho" e escolha
echo  o arquivo que esta em %DEST%
echo.
pause
