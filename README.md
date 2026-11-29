# Frontend Angular

Ver el README de la carpeta raíz para instalación, ejecución, módulos y conexión con la API.

```powershell
npm ci
npm start
npm run build
```

La estructura del código está organizada por responsabilidad:

- `src/app/views`: pantallas y rutas de cada módulo.
- `src/app/components`: componentes reutilizables (layout, modal y catálogos).
- `src/app/services`: acceso a la API, autenticación y estado del ticket.
- `src/app/styles`: estilos compartidos.
- `src/app/app.routes.ts`: rutas principales; las rutas administrativas viven junto a su vista.

Los archivos generados (`dist` y `.angular`) no se guardan en el código fuente; Angular los recrea al compilar o iniciar el proyecto. `node_modules` se conserva únicamente para poder ejecutar las herramientas locales.

En desarrollo local, `public/config.js` usa la ruta relativa `/papeleria-api/api/` y `proxy.conf.json` redirige las peticiones al backend publicado en Render. En una publicación estática, `public/config.js` usa directamente la URL HTTPS de Render.
