# Running locally in Visual Studio Code

## Staging deployment (live)

This copy is deployed separately from the original system. Production was
NOT touched.

- Frontend: https://taller-adrian-mvc.lacp130688.workers.dev
- API: https://taller-adrian-api-mvc.lacp130688.workers.dev
- Source: https://github.com/lacp130688-cpu/taller-adrian-mvc (private)

The staging Workers are deployed with `config/staging.api.wrangler.jsonc`
and `config/staging.view.wrangler.jsonc`. Because `--config` points inside
`config/`, Wrangler resolves `main`, `assets.directory` and `$schema`
relative to that folder, hence the `../` prefixes.

## 1. Open the right folder

Open **`D:\Edit\taller-adrian-mvc\app`** in VS Code — NOT the parent
`taller-adrian-mvc` (that folder contains only `app/`).

> Visual Studio Code is the right editor here. The full Visual Studio IDE is
> for .NET/C++ and does not run Next.js natively.

## 2. Prerequisites

- Node.js 18.17+ (current machine: v24.19.0 — OK) and npm.
- Dependencies are already installed: `app/node_modules` is a real directory.
  Run `npm install` only if you delete it.
- `.env` already contains the real Supabase keys. Do not commit or share it.

## 3. Point the frontend at the LOCAL API (one file)

`Views/js/config.js:14` currently targets the deployed Cloudflare API.
Change that ONE line to:

```js
window.API_BASE_URL = 'http://localhost:3000';
```

Leave `SUPABASE_URL` and any VAPID values as they are. To go back to
production later, restore the original `workers.dev` URL in this file.

## 4. Start the two servers (two terminals)

Terminal 1 — API (Next.js, port 3000). From `app/`:

```bash
npm run dev
```

Terminal 2 — static View Worker (port 8080). From `app/`:

```bash
cd Views
npx serve .
```

Open **http://localhost:8080** in the browser. Registration, login,
appointments, inventory and the admin panel come from the static site;
all `/api/*` calls go to the local API on port 3000.

Alternative for terminal 2: install the VS Code extension "Live Server",
right-click `Views/index.html` → "Open with Live Server".

## 5. First administrator

Public registration only creates `CLIENTE` users. The first admin is created
by `POST /api/auth/bootstrap-admin`, which requires `ADMIN_BOOTSTRAP_TOKEN`
in `.env`. That variable is **not** set in the current `.env`, so the endpoint
answers 503 — this is the intended steady state. If you need to create an
admin locally, add the token temporarily, call the endpoint, then remove it.

## 6. Verify the stack (optional)

From `app/`:

```bash
npx tsc --noEmit
npm test
npm run test:api
npm run build
```

`npm run build` + `npm start` are for the production build; use `npm run dev`
for local development.

## 7. Common problems

- **Frontend shows data from production** → you skipped step 3; `config.js`
  still points to `workers.dev`.
- **CORS error in the browser** → confirm the API terminal is running on 3000
  and `config.js` says `localhost:3000`. CORS defaults to `*` for local dev.
- **`MODULE_NOT_FOUND`** → `node_modules` was removed or junctioned; reinstall
  with `npm install` inside `app/`.
- **Port in use** → change `npx serve -l 8081 .` (and nothing else; the API
  stays on 3000).
