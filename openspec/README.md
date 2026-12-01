# Índice de OpenSpec

Este directorio documenta la arquitectura, decisiones, requisitos, especificaciones y cambios del sistema Taller Adrián.

## Estado actual

El sistema es un **monolito modular por funcionalidades (Vertical Slice)** con un **Shared Kernel** compartido, y aplica **Clean Architecture/Hexagonal de forma selectiva** en módulos con lógica de negocio compleja. Todo acceso a datos se realiza a través del **Patrón Repositorio** sobre Supabase.

Documentos clave:
- `../ARCHITECTURE.md`
- `decisions/002-modular-monolith.md`
- `decisions/003-repository-and-selective-hexagonal.md`

## Estructura

| Ruta | Contenido |
|---|---|
| `diagrams/` | Diagramas de arquitectura, flujos y despliegue. |
| `specs/` | Especificaciones por capacidad/área. |
| `api/` | Documentación de endpoints. |
| `database/` | Resumen de entidades y esquema. |
| `decisions/` | Registros de decisiones de arquitectura (ADR). |
| `requirements/` | Requisitos funcionales. |
| `changes/` | Cambios propuestos/archivados por OpenSpec. |
| `changelog/` | Historial del proyecto. |

## Ruta rápida

1. Lee `../ARCHITECTURE.md` para el panorama general.
2. Revisa `diagrams/architecture.md` y `diagrams/mvc-flow.md`.
3. Consulta `api/endpoints.md` y `database/schema.md`.
4. Revisa los ADR en `decisions/`.

## Nota

Los archivos de OpenSpec son documentación del sistema. Cuando se requiera, deben mantenerse en español para consistencia con el resto de la documentación.