# StockFlow Escritorio

Esta carpeta contiene la versión web de escritorio, separada del proyecto móvil original.

## Iniciar

```powershell
npm install
npm run web
```

Para generar los archivos de producción web:

```powershell
npm run build:web
```

## Aplicación de escritorio para Windows

Para abrir la versión de escritorio durante el desarrollo:

```powershell
npm.cmd run desktop
```

Para crear el instalador de Windows (`StockFlow-Setup.exe`):

```powershell
npm.cmd install
npm.cmd run make:windows
```

El instalador se genera en `out/make/squirrel.windows/x64/`. La aplicación instalada requiere conexión a internet para comunicarse con Supabase.

La autenticación web usa `sessionStorage` para limitar la sesión a la pestaña actual. El acceso biométrico y las notificaciones push móviles no aparecen en esta versión.
