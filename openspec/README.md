# Índice de OpenSpec

**Las capas MVC son la estructura de primer nivel en `app/`; `src/` es solo el adaptador del framework Next.js.** Este árbol documenta el sistema actual de Taller Adrian: una API de Next.js 14 sobre Cloudflare Workers, persistencia en Supabase y un View Worker estático independiente. No contiene supuestos sobre PHP ni funcionalidades inventadas. Las rutas de este árbol son relativas a `taller-adrian-mvc/`; la raíz del proyecto de API es `app/`, las capas MVC se encuentran en su raíz y `src/` contiene solo `app/` (el enrutador) y `middleware.ts` (el adaptador). Los documentos anteriores de `app/routes/` se incorporaron a `api/endpoints.md`, y `app/vendor/` se eliminó; los archivos de herramientas con nombres fijos permanecen en `app/`.

| Carpeta del diagrama | Ubicación real |
|----------------------|----------------|
| `Controllers/`, `Models/`, `Services/`, `Core/`, `Helpers/`, `Middleware/` | `app/<layer>/` |
| `Views/` | `app/Views/` — View Worker estático de 56 archivos, no páginas React; derivado del frontend original; 8 recursos sin referencias eliminados, 4 botones simetrizados, ids/etiquetas/hooks sin cambios; paridad verificada mediante pruebas y compilación. |
| `routes/` | `app/src/app/api/**/route.ts` — enrutador de Next.js, el equivalente técnico de `routes/web.php` |
| `src/` | `app/src/` — solo `app/` y `middleware.ts` |

Los archivos del framework no se omiten ni se niegan: consulte `diagrams/architecture.md` para la lista completa.

## Ruta rápida

1. Comience con [diagrams/architecture.md](diagrams/architecture.md) para conocer el mapa de capas.
2. Siga [diagrams/mvc-flow.md](diagrams/mvc-flow.md) para recorrer una solicitud.
3. Use [api/endpoints.md](api/endpoints.md) y [database/schema.md](database/schema.md) para los contratos.
4. Lea [decisions/001-use-mvc.md](decisions/001-use-mvc.md) para conocer la justificación de la disposición.

## Detalles

| Ruta | Contenido |
|------|-----------|
| `diagrams/` | Diagramas de arquitectura, flujo de solicitudes y despliegue. |
| [diagrams/diagramas.md](diagrams/diagramas.md) | Diagramas de caso de uso, clases, base de datos, componentes y secuencia. |
| `specs/` | Notas sobre funcionalidades derivadas del código existente. |
| `api/` | Grupos de endpoints y envoltura de respuestas. |
| `database/` | Resumen de entidades con referencias a las migraciones. |
| `decisions/` | Registros de decisiones de arquitectura. |
| `requirements/` | Requisitos funcionales derivados de las funcionalidades existentes. |
| `changelog/` | Historial de la reestructuración. |

## Lista de verificación

- [ ] Cada afirmación puede rastrearse hasta el código, la configuración o las migraciones de este repositorio.
- [ ] No aparecen secretos en este árbol.

## Siguiente paso

Abra `app/openspec/specs/README.md` para consultar la lista de funcionalidades implementadas.
