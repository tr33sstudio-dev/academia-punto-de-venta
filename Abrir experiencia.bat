@echo off
title Academia del Punto de Venta
cd /d "%~dp0"
if not exist node_modules (
  echo Instalando por primera vez, espere un momento...
  call npm install
)
echo.
echo La experiencia se abrira en el navegador.
echo Para probar en un celular conectado al mismo wifi, use la direccion "Network" que aparece abajo.
echo Para cerrar, cierre esta ventana.
echo.
start "" http://localhost:5173
call npm run dev
