# Diagrama de despliegue

**Las capas MVC son la estructura de primer nivel en `app/`; `src/` es solo el adaptador del framework Next.js.** El despliegue utiliza dos Cloudflare Workers con raíces distintas. Los nombres que aparecen a continuación provienen de los archivos de Wrangler incluidos en el repositorio. Las rutas son relativas a `taller-adrian-mvc/`; la raíz del proyecto de API es `app/`.

| Carpeta del diagrama | Ubicación real |
|----------------------|----------------|
| `Views/` | `app/Views/` — el View Worker estático de 56 archivos, no páginas React. Derivado del frontend original; 8 recursos sin referencias eliminados y 4 botones de auth/hero/citas con relleno simétrico; todas las funcionalidades, ids, etiquetas y hooks de JS permanecen sin cambios. La paridad funcional se verificó con la suite completa de pruebas y la compilación. |
| `routes/` | `app/src/app/api/**/route.ts` — el enrutador de Next.js, el equivalente técnico de `routes/web.php`. |
| Capas MVC | `app/Controllers/`, `app/Models/`, `app/Services/`, `app/Core/`, `app/Helpers/`, `app/Middleware/`. |
| `src/` | `app/src/` — solo `app/` y `middleware.ts`. |

Los archivos del framework no se omiten: npm, Next.js y Wrangler siguen requiriendo nombres fijos en la raíz del proyecto.

## Ruta rápida

1. Compile el worker de Views desde `app/Views/` con `app/config/assets.wrangler.jsonc`.
2. Compile el worker de API desde `app/` con `npm run build` y después `npx opennextjs-cloudflare build`.
3. Despliegue el worker de API con `app/wrangler.jsonc`, un enlace simbólico de archivo relativo a `config\wrangler.api.jsonc`.

## Detalles

```mermaid
flowchart TB
  subgraph ViewWorker["Worker: taller-adrian"]
    Assets["assets.directory: ../Views<br/>respaldo de aplicación de página única"]
  end

  subgraph ApiWorker["Worker: taller-adrian-api"]
    Next["OpenNext worker.js<br/>compatibility_flags: nodejs_compat, global_fetch_strictly_public"]
    ApiAssets["assets.directory: .open-next/assets<br/>enlace: ASSETS"]
    KV["enlace RATE_LIMIT_KV"]
    Next --> ApiAssets
    Next --> KV
  end

  ViewWorker -->|fetch /api/*| ApiWorker
```

| Worker | Configuración | Raíz |
|--------|---------------|------|
| `taller-adrian` | `app/config/assets.wrangler.jsonc` | Recursos estáticos en `app/Views/`. |
| `taller-adrian-api` | `app/wrangler.jsonc` (enlace simbólico relativo) → `config\wrangler.api.jsonc` | Paquete OpenNext en `app/.open-next/`. |

## Lista de verificación

- [ ] El destino del enlace `wrangler.jsonc` de la raíz es relativo (`config\wrangler.api.jsonc`), de modo que la carpeta puede moverse.
- [ ] `app/config/assets.wrangler.jsonc` resuelve `../Views` al worker estático de 56 archivos en `app/Views/`, derivado del frontend original; 8 recursos sin referencias eliminados, 4 botones simetrizados, ids/etiquetas/hooks sin cambios; paridad verificada mediante pruebas y compilación.
- [ ] No se ejecutó ningún despliegue como parte de esta reestructuración.
- [ ] `RATE_LIMIT_KV` está configurado solo en el worker de API.

## Siguiente paso

Consulte `app/config/README.md` para conocer el motivo por el que los archivos de configuración permanecen en la raíz del proyecto.
