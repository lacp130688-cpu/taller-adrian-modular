# Ejecución local en Visual Studio Code

## Despliegue de staging (en vivo)

Esta copia se despliega por separado del sistema original. No se tocó producción.

- Frontend: https://taller-adrian-mvc.lacp130688.workers.dev
- API: https://taller-adrian-api-mvc.lacp130688.workers.dev
- Source: https://github.com/lacp130688-cpu/taller-adrian-mvc (private)

Los Workers de staging se despliegan con `config/staging.api.wrangler.jsonc` y `config/staging.view.wrangler.jsonc`. Como `--config` apunta dentro de `config/`, Wrangler resuelve `main`, `assets.directory` y `$schema` relativos a esa carpeta; de ahí los prefijos `../`.

## 1. Abra la carpeta correcta

Abra **`D:\Edit\taller-adrian-mvc\src`** en VS Code: es la raíz del proyecto. La carpeta superior `taller-adrian-mvc` solo contiene `src/`.

> Visual Studio Code es el editor adecuado aquí. El IDE completo de Visual Studio está pensado para .NET/C++ y no ejecuta Next.js de forma nativa.

## 2. Requisitos previos

- Node.js 18.17+ (en esta máquina: v24.19.0, correcto) y npm.
- Las dependencias ya están instaladas: `node_modules` es un directorio real en la raíz del proyecto. Ejecute `npm install` solo si lo elimina.
- `.env` ya contiene las claves reales de Supabase. No lo incluya en commits ni lo comparta.

## 3. Apunte el frontend a la API LOCAL (un archivo)

La base URL de la API se define una sola vez en `Views/js/config.js`, que se carga antes de `js/api.js` en todas las páginas; no hay configuración inline por página. Actualmente, `Views/js/config.js:14` apunta a la API desplegada en Cloudflare. Cambie esa única línea por:

```js
window.API_BASE_URL = 'http://localhost:3000';
```

Deje `SUPABASE_URL` y cualquier valor VAPID como están. Para volver a producción más adelante, restaure en este archivo la URL original de `workers.dev`.

## 4. Inicie los dos servidores (dos terminales)

Terminal 1: API (Next.js, puerto 3000). Desde la raíz del proyecto:

```bash
npm run dev
```

Terminal 2: View Worker estático (puerto 8080). Desde la raíz del proyecto:

```bash
cd Views
npx serve .
```

Abra **http://localhost:8080** en el navegador. El registro, el inicio de sesión, las citas, el inventario y el panel de administración provienen del sitio estático; todas las llamadas a `/api/*` van a la API local en el puerto 3000.

Alternativa para la terminal 2: instale la extensión de VS Code "Live Server", haga clic derecho en `Views/index.html` → "Open with Live Server".

## 5. Primer administrador

El registro público solo crea usuarios `CLIENTE`. El primer administrador se crea mediante `POST /api/auth/bootstrap-admin`, que requiere `ADMIN_BOOTSTRAP_TOKEN` en `.env`. Esa variable **no** está configurada en el `.env` actual, así que el endpoint responde 503; este es el estado estable previsto. Si necesita crear un administrador en local, añada el token de forma temporal, llame al endpoint y luego retírelo.

## 6. Verificación de la pila (opcional)

Desde la raíz del proyecto:

```bash
npx tsc --noEmit
npm test
npm run test:api
npm run build
```

`npm run build` + `npm start` son para el build de producción; use `npm run dev` para el desarrollo local.

## 7. Problemas frecuentes

- **El frontend muestra datos de producción** → se omitió el paso 3; `config.js` sigue apuntando a `workers.dev`.
- **Error de CORS en el navegador** → confirme que la terminal de la API esté activa en el puerto 3000 y que `config.js` indique `localhost:3000`. En desarrollo local, CORS tiene como valor predeterminado `*`.
- **`MODULE_NOT_FOUND`** → `node_modules` se eliminó o es una unión (junction); reinstale con `npm install` en la raíz del proyecto.
- **Puerto ocupado** → cambie a `npx serve -l 8081 .` (nada más; la API sigue en 3000).
