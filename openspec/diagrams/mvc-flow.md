# Flujo de solicitudes MVC

**Las capas MVC son la estructura de primer nivel en `app/`; `src/` es solo el adaptador del framework Next.js.** Todas las llamadas `/api/*` pasan por el adaptador delgado de rutas antes de llegar al controlador que contiene el código original del manejador.

| Carpeta del diagrama | Ubicación real |
|----------------------|----------------|
| `Views/` | `app/Views/` — el View Worker estático de 56 archivos, no páginas React. Derivado del frontend original; 8 recursos sin referencias eliminados y 4 botones de auth/hero/citas con relleno simétrico; todas las funcionalidades, ids, etiquetas y hooks de JS permanecen sin cambios. La paridad funcional se verificó con la suite completa de pruebas y la compilación. |
| `Middleware/` | `app/Middleware/middleware.ts`, al que se accede mediante el adaptador `app/src/middleware.ts`. |
| `routes/` | `app/src/app/api/**/route.ts` — el enrutador de Next.js, el equivalente técnico de `routes/web.php`. |
| `Controllers/`, `Services/`, `Models/`, `Core/`, `Helpers/` | `app/<layer>/`. |

## Ruta rápida

1. `app/Views/` envía `fetch` con `Authorization: Bearer <JWT>` y `Content-Type: application/json`.
2. `app/src/middleware.ts` reexporta el middleware de CORS y de limitación de velocidad de `app/Middleware/middleware.ts`.
3. El adaptador reexporta el `GET`, `POST`, `PATCH` o `DELETE` del controlador.
4. La envoltura de respuesta la producen las utilidades compartidas.

## Detalles

```mermaid
sequenceDiagram
  participant V as worker de Views
  participant MW as Middleware
  participant R as adaptador route.ts
  participant C as Controlador
  participant S as Servicio
  participant M as repositorio del modelo
  participant DB as Supabase

  V->>MW: /api/* (Authorization JWT)
  MW->>MW: cabeceras CORS, limitación de velocidad por ventana fija
  MW->>R: despacho de Next.js
  R->>C: manejador reexportado
  C->>S: entrada validada
  S->>M: llamada al repositorio
  M->>DB: PostgREST / Auth / Storage
  DB-->>M: filas o error
  M-->>S: datos tipados
  S-->>C: resultado de dominio
  C-->>R: respuesta de éxito o error
  R-->>V: envoltura JSON
```

## Lista de verificación

- [ ] Las comprobaciones de autenticación permanecen en los controladores y en las utilidades de Core.
- [ ] Las formas de las respuestas no han cambiado desde la fase 1.

## Siguiente paso

Abra `app/Controllers/api-citas.controller.ts` como controlador representativo.
