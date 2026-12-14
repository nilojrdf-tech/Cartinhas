@echo off
setlocal enabledelayedexpansion
title Atualizar cAirtinhas
set "FONTE=https://raw.githubusercontent.com/nilojrdf-tech/Cartinhas/main/instalacao/Cartinhas.html"
set "NOVO=%TEMP%\Cartinhas-novo.html"
set "ALVO="
echo.
echo  Atualizador do cAirtinhas
echo.

rem 1) a pasta de sempre, a que o instalar.bat usa
set "PASTA=%USERPROFILE%\Cartinhas"
rem para testar sem tocar na instalacao em uso: CARTINHAS_DEST (pasta do programa) e CARTINHAS_ATALHOS (pasta do atalho)
if defined CARTINHAS_DEST set "PASTA=%CARTINHAS_DEST%"
if exist "%PASTA%\Cartinhas.html" set "ALVO=%PASTA%\Cartinhas.html"

rem 2) senao, pergunta ao atalho "Cartinhas" da Area de Trabalho para onde ele aponta:
rem    o atalho comum (Cartinhas.url) ou o de janela propria (Cartinhas.lnk)
if not defined ALVO (
  for /f "usebackq delims=" %%A in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='SilentlyContinue';$d=if($env:CARTINHAS_ATALHOS){$env:CARTINHAS_ATALHOS}else{[Environment]::GetFolderPath('Desktop')};$p='';if($d){$c=Join-Path $d 'cAirtinhas.url';if(-not (Test-Path $c)){$c=Join-Path $d 'Cartinhas.url'};if(Test-Path $c){$l=(Select-String -Path $c -Pattern 'URL=' -SimpleMatch | Select-Object -First 1).Line;$u=$l -replace 'URL=','';try{$p=([uri]$u).LocalPath}catch{$p=''}};if(-not $p){$w=New-Object -ComObject WScript.Shell;$q=[char]34;foreach($nome in 'Cartinhas.lnk','Cartinhas instalado.lnk'){$c=Join-Path $d $nome;if((-not $p) -and (Test-Path $c)){$a=$w.CreateShortcut($c).Arguments;$m=[regex]::Match($a,'--app='+$q+'(file:.+?)'+$q);if(-not $m.Success){$m=[regex]::Match($a,'--app=(file:\S+)')};if($m.Success){try{$p=([uri]$m.Groups[1].Value).LocalPath}catch{$p=''}}}}}};if($p -and (Test-Path $p)){Write-Output $p}" 2^>nul`) do set "ALVO=%%A"
)
if not defined ALVO goto semInstalacao

rem a copia instalada se chama Cartinhas.html; nenhum outro arquivo e trocado
for %%I in ("!ALVO!") do set "NOME=%%~nxI"
if /I not "!NOME!"=="Cartinhas.html" goto atalhoOutro

echo  Atualizando o cAirtinhas que esta em:
echo    !ALVO!
echo.
if exist "%~dp0Cartinhas.html" goto daPasta
goto baixa

:daPasta
echo  Usando o Cartinhas.html que esta nesta mesma pasta.
copy /Y "%~dp0Cartinhas.html" "%NOVO%" >nul
goto confere

:baixa
echo  Baixando a versao nova...
powershell -NoProfile -ExecutionPolicy Bypass -Command "try{[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12;Invoke-WebRequest -Uri $env:FONTE -OutFile $env:NOVO -UseBasicParsing}catch{exit 1}"
if errorlevel 1 goto semRede
goto confere

:confere
rem so troca depois de conferir que o que chegou e mesmo o cAirtinhas inteiro
powershell -NoProfile -Command "$p=$env:NOVO;if(-not (Test-Path $p)){exit 1};if((Get-Item $p).Length -lt 500000){exit 1};if(-not (Select-String -Path $p -Pattern 'cartinhas-dados.json' -SimpleMatch -Quiet)){exit 1}"
if errorlevel 1 goto arquivoEstranho
rem a versao do programa fica escrita dentro do Cartinhas.html (a partir da 2.1.0)
set "VANTES="
set "VNOVA="
for /f "usebackq delims=" %%V in (`powershell -NoProfile -Command "$m=Select-String -Path $env:ALVO -Pattern ('const VERSAO='+[char]39+'([0-9.]+)') | Select-Object -First 1;if($m){$m.Matches[0].Groups[1].Value}" 2^>nul`) do set "VANTES=%%V"
copy /Y "%NOVO%" "!ALVO!" >nul
if errorlevel 1 goto naoGravou
for /f "usebackq delims=" %%V in (`powershell -NoProfile -Command "$m=Select-String -Path $env:ALVO -Pattern ('const VERSAO='+[char]39+'([0-9.]+)') | Select-Object -First 1;if($m){$m.Matches[0].Groups[1].Value}" 2^>nul`) do set "VNOVA=%%V"
del "%NOVO%" >nul 2>&1
echo.
set "FONTEICO=https://raw.githubusercontent.com/nilojrdf-tech/Cartinhas/main/instalacao/cartinhas.ico"
rem renova o icone e o nome do atalho (o atalho antigo so sai se for o desta instalacao)
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='SilentlyContinue';$dir=Split-Path $env:ALVO;$ico=Join-Path $dir 'cartinhas.ico';try{[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12;Invoke-WebRequest -Uri $env:FONTEICO -OutFile ($ico+'.novo') -UseBasicParsing;if((Get-Item ($ico+'.novo')).Length -gt 1000){Move-Item -Force ($ico+'.novo') $ico}else{Remove-Item ($ico+'.novo')}}catch{};$d=if($env:CARTINHAS_ATALHOS){$env:CARTINHAS_ATALHOS}else{[Environment]::GetFolderPath('Desktop')};$velho=Join-Path $d 'Cartinhas.url';$novo=Join-Path $d 'cAirtinhas.url';$u='file:///'+($env:ALVO -replace '\\','/');if(Test-Path $velho){$l=(Select-String -Path $velho -Pattern 'URL=' -SimpleMatch | Select-Object -First 1).Line;if($l -and (($l -replace 'URL=','') -ieq $u)){Set-Content -Path $novo -Value @('[InternetShortcut]',('URL='+$u),('IconFile='+$ico),'IconIndex=0') -Encoding ASCII;Remove-Item $velho}}" >nul 2>&1
echo  Pronto, o cAirtinhas esta atualizado.
if defined VNOVA if defined VANTES echo  Versao: passou de !VANTES! para !VNOVA!.
if defined VNOVA if not defined VANTES echo  Versao instalada agora: !VNOVA!.
echo.
echo  Abra pelo atalho cAirtinhas da Area de Trabalho: o icone e o nome do atalho
echo  foram renovados. Seus dados continuam no cartinhas-dados.json.
echo  Se a tela ainda parecer a antiga, aperte Ctrl+F5 na pagina.
echo.
pause
exit /b 0

:semInstalacao
echo  Nao achei o cAirtinhas nesta maquina.
echo.
echo  Procurei em %PASTA% e no atalho "Cartinhas" da Area
echo  de Trabalho, e nao achei nenhum Cartinhas.html.
echo.
echo  Este arquivo e so para quem ja usa. Para instalar pela primeira vez,
echo  peca o pacote de instalacao e rode o instalar.bat.
echo.
pause
exit /b 1

:atalhoOutro
echo  O seu atalho "Cartinhas" aponta para:
echo    !ALVO!
echo.
echo  Essa nao e a copia instalada (ela se chama Cartinhas.html), entao nada
echo  foi trocado: um arquivo de projeto nao pode ser sobrescrito por aqui.
echo.
echo  Se voce abre o cAirtinhas direto de uma pasta de projeto, atualize por
echo  la mesmo.
echo.
pause
exit /b 1

:semRede
echo.
echo  Nao consegui baixar. A rede daqui pode estar bloqueando o site.
echo  Peca o arquivo Cartinhas.html a quem cuida do cAirtinhas, deixe ele
echo  nesta mesma pasta, ao lado deste atualizar.bat, e rode de novo.
echo.
pause
exit /b 1

:arquivoEstranho
echo.
echo  O que chegou nao parece o cAirtinhas (veio pela metade ou e outra
echo  coisa). Nada foi trocado: o seu cAirtinhas continua como estava.
echo  Tente de novo mais tarde.
echo.
del "%NOVO%" >nul 2>&1
pause
exit /b 1

:naoGravou
echo.
echo  Nao consegui gravar em:
echo    !ALVO!
echo  O cAirtinhas pode estar aberto no navegador, ou a pasta e so de leitura.
echo  Feche a pagina do cAirtinhas e rode de novo. Nada foi trocado.
echo.
del "%NOVO%" >nul 2>&1
pause
exit /b 1
