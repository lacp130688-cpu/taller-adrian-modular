# Ejecución local (Visual Studio Code)

Guía para ejecutar Taller Adrián en entorno local.

## 1. Abrir la carpeta correcta

Abre `D:\Edit\taller-adrian-mvc\src` en VS Code. Esta es la raíz del proyecto.

> Visual Studio Code es el editor adecuado. Visual Studio (IDE completo) está orientado a .NET/C++ y no es el flujo natural para Next.js.

## 2. Requisitos previos

- Node.js 18.17+ y npm.
- Dependencias instaladas (`npm install` si falta `node_modules`).
- Archivo `.env` con las variables necesarias. No lo incluyas en commits ni lo compartas.

## 3. Apuntar el frontend a la API local

La URL base de la API se define en `Views/js/config.js`. Para desarrollo local, cambia:

```js
window.API_BASE_URL = 'http://localhost:3000';
```

Para volver al despliegue modular, restaura:

```js
window.API_BASE_URL = 'https://taller-adrian-modular-api.lacp130688.workers.dev';
```

No modifiques claves públicas de Supabase ni valores VAPID salvo que sea necesario.

## 4. Iniciar servidores

### Terminal 1 — API (Next.js, puerto 3000)

Desde la raíz del proyecto:

```bash
npm run dev
```

### Terminal 2 — Frontend estático (puerto 8080)

Desde la raíz del proyecto:

```bash
cd Views
npx serve .
```

Abre `http://localhost:8080` en el navegador. El frontend estático consume la API local en `http://localhost:3000`.

Alternativa: extensión "Live Server" de VS Code sobre `Views/index.html`.

## 5. Primer administrador

El registro público crea usuarios `CLIENTE`. El primer administrador se crea con `POST /api/auth/bootstrap-admin` y requiere `ADMIN_BOOTSTRAP_TOKEN` en `.env`.

Si el endpoint responde 503, falta configurar `ADMIN_BOOTSTRAP_TOKEN`. Para usarlo en local: define el token temporalmente, llama al endpoint y retíralo después.

## 6. Verificación opcional

Desde la raíz del proyecto:

```bash
npx tsc --noEmit
npm test
npm run test:api
npm run build
```

Para desarrollo usa `npm run dev`. `npm run build` + `npm start` son para flujo de producción.

## 7. Problemas frecuentes

- **El frontend muestra datos del despliegue**: revisa `Views/js/config.js`; probablemente sigue apuntando a Workers.
- **Error CORS**: confirma que la API local esté activa en el puerto 3000 y que `API_BASE_URL` sea `http://localhost:3000`.
- **`MODULE_NOT_FOUND`**: reinstala dependencias con `npm install`.
- **Puerto ocupado**: usa `npx serve -l 8081 .` para la UI; la API sigue en 3000.
- **Warning de `getCloudflareContext` en dev**: puede aparecer en local; revisa `next.config.mjs` si se quiere inicializar OpenNext para dev. No es regresión del cleanup arquitectónico.
