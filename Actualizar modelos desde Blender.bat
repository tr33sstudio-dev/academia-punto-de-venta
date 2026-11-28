@echo off
title Exportar modelos desde Blender
cd /d "%~dp0"
set BLENDER=C:\Program Files\Blender Foundation\Blender 5.2\blender.exe
set ARCHIVO=C:\Users\User\Desktop\Daniel\Herramientas de Blender\ESCENARIO\EXITO.blend
echo Exportando "%ARCHIVO%"
echo (Se usa la ultima version GUARDADA del archivo. El archivo original no se modifica.)
echo.
"%BLENDER%" -b "%ARCHIVO%" --python "herramientas\exportar_glb.py" -- "%~dp0public\modelos" | findstr /i "exportado TOTAL triangulos Error"
echo.
echo Listo. Recargue la pagina de la experiencia para ver los cambios.
pause
