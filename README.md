# Taller Adrián — Sistema web

Sistema web para la gestión de un taller mecánico automotriz.

**Dirección del sistema:** https://taller-adrian-modular.lacp130688.workers.dev

## Arquitectura

El proyecto implementa un **monolito modular organizado por funcionalidades (Vertical Slice)**, con un **Shared Kernel** para capacidades transversales, aplicando **Clean Architecture** y principios de **Arquitectura Hexagonal (Ports & Adapters)** de forma selectiva en los módulos con lógica de negocio compleja, y el **Patrón Repositorio** de forma obligatoria para abstraer el acceso a Supabase.

La descripción detallada está en [`ARCHITECTURE.md`](./ARCHITECTURE.md). Las decisiones formales están en:
- [`openspec/decisions/002-modular-monolith.md`](./openspec/decisions/002-modular-monolith.md)
- [`openspec/decisions/003-repository-and-selective-hexagonal.md`](./openspec/decisions/003-repository-and-selective-hexagonal.md)

## Estructura principal

| Ruta | Rol |
|---|---|
| `app/api/**/route.ts` | 50 adaptadores HTTP finos. Contrato congelado: URLs, métodos, estados y envelopes no cambian por refactors internos. |
| `modules/*` | Módulos de negocio por funcionalidad: `auth`, `cita`, `cliente`, `comentario`, `horario-bloqueado`, `inventario`, `servicio`, `vehiculo`. |
| `modules/*/domain` | Entidades, puertos y reglas puras del módulo. |
| `modules/*/application` | Casos de uso y orquestación. |
| `modules/*/infrastructure` | Repositorios/adaptadores y persistencia Supabase. |
| `modules/*/interfaces` | Controladores HTTP del módulo. |
| `domain/`, `application/`, `infrastructure/`, `interfaces/`, `config/` | Shared Kernel: contratos, utilidades, errores, clientes técnicos, composición y configuración compartida. |
| `Views/` | Frontend estático (HTML/CSS/JS) servido por Cloudflare Assets Worker. |
| `database/` | Migraciones, funciones Edge y artefactos de base de datos. |
| `openspec/` | Especificaciones, decisiones, diagramas, requisitos y cambios archivados. |
| `tests/` | Pruebas unitarias, API y guardas arquitectónicas. |

## Despliegue actual

- **Repositorio**: `https://github.com/lacp130688-cpu/taller-adrian-modular` (privado)
- **API Worker**: `https://taller-adrian-modular-api.lacp130688.workers.dev`
- **Assets Worker (frontend)**: `https://taller-adrian-modular.lacp130688.workers.dev`

Configuración de despliegue:
- API: `config/wrangler.api.jsonc`
- Assets: `config/assets.wrangler.jsonc`
- Staging: `config/staging.api.wrangler.jsonc`, `config/staging.view.wrangler.jsonc`

## Desarrollo local

Consulta [`LOCAL-DEV.md`](./LOCAL-DEV.md) para levantar el entorno local.

Resumen rápido:

```bash
npm install
npm run dev
```

En otra terminal, para servir la UI estática:

```bash
cd Views
npx serve .
```

Antes de probar localmente, ajusta `Views/js/config.js` para que `API_BASE_URL` apunte a `http://localhost:3000`.

## Verificación

```bash
npx tsc --noEmit
npm test
npm run test:api
npm run build
```

## Convenciones

- No agregar lógica de negocio en `app/api/**/route.ts`.
- No importar `@supabase/*`, `next/*` o usar `process.env` en `domain/` o `application/`.
- Todo acceso a datos pasa por repositorios/adaptadores.
- Mantener contratos HTTP existentes.
- Commits con Conventional Commits, sin atribución de IA.
