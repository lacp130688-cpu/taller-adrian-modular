# Diagrama de arquitectura

Este diagrama describe la arquitectura vigente de Taller Adrián: un **monolito modular por funcionalidades (Vertical Slice)** con **Shared Kernel**, **Clean Architecture/Hexagonal selectiva** y **Patrón Repositorio** obligatorio sobre Supabase.

## Vista general

```mermaid
flowchart LR
  Browser["Navegador"]

  subgraph Assets["Assets Worker (Cloudflare)"]
    Views["Views/\nHTML, CSS, JS estático"]
  end

  subgraph Api["API Worker (Next.js / OpenNext)"]
    Routes["app/api/**/route.ts\n50 adaptadores finos"]
    Controllers["modules/*/interfaces/http/controllers"]
    UseCases["modules/*/application/use-cases"]
    Ports["modules/*/domain/ports"]
    Repos["modules/*/infrastructure/repositories"]
    Persistence["modules/*/infrastructure/persistence"]
    Shared["Shared Kernel\ndomain/, application/, infrastructure/, interfaces/, config/"]

    Routes --> Controllers --> UseCases --> Ports
    Repos -. implementa .-> Ports
    Repos --> Persistence
    Controllers -. usa .-> Shared
    UseCases -. usa .-> Shared
    Persistence -. usa .-> Shared
  end

  Supabase["Supabase\nPostgres + Auth + Storage"]

  Browser -->|HTML/CSS/JS| Views
  Browser -->|fetch /api/*| Routes
  Persistence --> Supabase
```

## Capas y responsabilidades

| Capa | Ubicación | Responsabilidad |
|---|---|---|
| Adaptadores HTTP | `app/api/**/route.ts` | Contrato congelado. Solo reexportan controladores. |
| Interfaces de módulo | `modules/*/interfaces/http/controllers` | Parseo de request, auth HTTP, composición, respuesta. |
| Aplicación de módulo | `modules/*/application/use-cases` | Casos de uso y orquestación. |
| Dominio de módulo | `modules/*/domain` | Entidades, puertos y reglas puras. Sin framework/infra. |
| Infraestructura de módulo | `modules/*/infrastructure` | Repositorios/adaptadores y persistencia Supabase. |
| Shared Kernel | `domain/`, `application/`, `infrastructure/`, `interfaces/`, `config/` | Código transversal neutro y composición compartida. |
| UI estática | `Views/` | Frontend servido por Cloudflare Assets Worker. |

## Regla de dependencias

```text
interfaces -> application -> domain
infrastructure -> application/domain (implementa puertos)
```

`domain/` y `application/` no importan `next/*`, `@supabase/*`, ni usan `process.env`. La guarda está en `tests/Unit/arquitectura/`.

## Referencias

- `../../ARCHITECTURE.md`
- `../decisions/002-modular-monolith.md`
- `../decisions/003-repository-and-selective-hexagonal.md`