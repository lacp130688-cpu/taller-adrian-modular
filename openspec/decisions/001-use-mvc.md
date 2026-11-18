# ADR 001: Usar capas MVC con adaptadores de rutas de Next.js

**Estado:** Aceptado.

**Decisión reiterada: las capas MVC son la estructura de primer nivel en `app/`; `src/` es solo el adaptador del framework Next.js.**

| Carpeta del diagrama | Ubicación real |
|----------------------|----------------|
| `Controllers/`, `Models/`, `Services/`, `Core/`, `Helpers/`, `Middleware/` | `app/<layer>/` |
| `Views/` | `app/Views/` — View Worker estático de 56 archivos, no páginas React; derivado del frontend original; 8 recursos sin referencias eliminados, 4 botones simetrizados, ids/etiquetas/hooks sin cambios; paridad verificada mediante pruebas y compilación. |
| `routes/` | `app/src/app/api/**/route.ts` — enrutador de Next.js, el equivalente técnico de `routes/web.php` |
| `src/` | `app/src/` — solo `app/` y `middleware.ts` |

Los archivos del framework permanecen donde la cadena de herramientas los resuelve; no se afirma la ausencia total de archivos del framework («cero archivos del framework»).

## Ruta rápida

1. Mantener los controladores como el código real de solicitud/respuesta.
2. Mantener los archivos `route.ts` en sus rutas de Next.js como reexportaciones delgadas.
3. Mantener el sistema original y su respaldo sin modificaciones.

## Detalles

| Tema | Decisión |
|------|----------|
| Contexto | La API funcional de Next.js 14 tenía 50 manejadores de rutas, 48 archivos en `lib/` y un View worker estático separado. El propietario solicitó una disposición MVC profesional. |
| Decisión | Trasladar la infraestructura a `Controllers`, `Models`, `Services`, `Core`, `Helpers`, `Middleware` y `Views`; dejar `app/src/app/api/**/route.ts` como adaptadores. |
| Por qué los controladores son código real | El análisis de solicitudes HTTP, las comprobaciones de autenticación y la construcción de respuestas ya estaban en los manejadores de rutas. Copiarlos byte a byte preserva el comportamiento. |
| Por qué los adaptadores deben permanecer | El App Router de Next.js deriva las URL públicas de las rutas físicas `app/src/app/api/**/route.ts`. Mover un manejador a `app/Controllers/` cambiaría su URL; dejar un `route.ts` que reexporta mantiene intactas la URL y la exportación. |
| Por qué el original no se modificó | El propietario exigió una copia reestructurada separada. Todo el trabajo se realizó en `taller-adrian-mvc`; `taller-adrian` y `respaldo/taller-adrian` solo se leyeron para verificación. |
| Consecuencia | Las importaciones heredadas `@/lib/...` siguen resolviéndose mediante alias explícitos de TypeScript, por lo que no fue necesario cambiar ningún texto de importación. |
| Alternativa rechazada | Mover físicamente los manejadores de rutas a `Controllers/` y eliminar `app/src/app/api/**` rompería las 50 URL. |

## Lista de verificación

- [ ] 50 controladores y 50 adaptadores verificados.
- [ ] El original y el respaldo se verificaron como idénticos byte a byte tras ambas fases; el `app/Views/` derivado (56 archivos) no es idéntico byte a byte (8 recursos sin referencias eliminados, 4 botones simetrizados; ids, etiquetas y hooks de JS sin cambios; paridad verificada mediante pruebas y compilación).

## Siguiente paso

Consulte `app/openspec/diagrams/architecture.md` para conocer el mapa de capas actual y los adaptadores de la cadena de herramientas. Las siete capas están en la raíz de `app/`; `app/` sigue siendo la raíz del proyecto Next.js para los archivos de herramientas, y `src/` contiene solo el enrutador `app/` y el adaptador `middleware.ts`. La antigua carpeta de documentación `routes/` se incorporó a `app/openspec/api/endpoints.md`, y `vendor/` se eliminó porque los conceptos de Composer no aplican a este proyecto de Next.js/JS.
