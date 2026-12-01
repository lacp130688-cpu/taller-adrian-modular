# Arquitectura del Sistema — Taller Adrián

## Resumen

Taller Adrián es una aplicación web para la gestión de un taller mecánico automotriz. El sistema está implementado como un **monolito modular organizado por funcionalidades (Vertical Slice)**, con un **Shared Kernel** para capacidades transversales, aplicando **Clean Architecture** y principios de **Arquitectura Hexagonal (Ports & Adapters)** de forma selectiva en los módulos con lógica de negocio compleja, y el **Patrón Repositorio** de forma obligatoria para abstraer el acceso a Supabase.

Esta decisión está formalizada en los ADR activos:
- `openspec/decisions/002-modular-monolith.md`
- `openspec/decisions/003-repository-and-selective-hexagonal.md`

## Objetivos arquitectónicos

- **Modularidad por dominio**: cada capacidad de negocio vive en su propio módulo.
- **Límites claros**: la lógica de negocio no depende de frameworks, HTTP, Supabase ni detalles de entrega.
- **Evolución pragmática**: se aplica más estructura donde hay complejidad real, sin imponer ceremonia innecesaria en CRUD simples.
- **Contrato externo congelado**: las rutas `app/api/**/route.ts` se mantienen como adaptadores finos; URLs, métodos, estados y envelopes no cambian por refactors internos.
- **Testabilidad**: dominio y aplicación deben poder probarse sin infraestructura real.

## Vista de alto nivel

| Capa | Ubicación | Responsabilidad |
|---|---|---|
| Entrega HTTP | `app/api/**/route.ts` | 50 adaptadores finos. Solo reexportan controladores de módulo. Contrato congelado. |
| Módulos de negocio | `modules/<modulo>/` | Vertical slices por funcionalidad: dominio, aplicación, infraestructura e interfaces. |
| Shared Kernel | `domain/`, `application/`, `infrastructure/`, `interfaces/`, `config/` | Contratos, utilidades, errores, clientes técnicos, composición y middleware compartidos. |
| UI estática | `Views/` | Frontend estático servido por Cloudflare Assets Worker. No es React/Next UI. |
| Persistencia | Supabase Postgres + Storage | Acceso abstraído por repositorios/adaptadores. |
| Edge Functions | `database/functions/` | Runtime separado de Supabase; no forma parte del runtime Next/Workers de la app. |

## 1. Monolito modular por funcionalidades (Vertical Slice)

El sistema se despliega como una sola unidad (monolito), pero su código está organizado por capacidades de negocio (módulos). Cada módulo agrupa lo necesario para una funcionalidad, en lugar de separar todo el sistema por capas técnicas globales.

### Módulos actuales

| Módulo | Responsabilidad principal | Complejidad |
|---|---|---|
| `auth` | Autenticación, registro, bootstrap admin, recuperación de contraseña, sesión | Media. Tiene compensación de creación de cuenta. |
| `cita` | Citas, disponibilidad, confirmación, alertas, conteo, PDF, mis citas | Alta. Reglas de disponibilidad, solapamiento, estados y alertas. |
| `cliente` | Gestión de clientes, perfil, historial | Media/Baja. CRUD con reglas de identidad/duplicados. |
| `comentario` | Comentarios/reseñas de clientes | Baja. Regla de elegibilidad por citas atendidas. |
| `horario-bloqueado` | Bloqueos de agenda, conflictos, abastecimiento | Media. Reglas de agenda y conflictos. |
| `inventario` | Repuestos, stock, entradas, salidas, movimientos | Alta. Reglas de stock, movimientos y consistencia. |
| `servicio` | Órdenes de servicio, consumos, costo, recibo, concluir/reabrir | Alta. Flujo operativo y cálculo de costos. |
| `vehiculo` | Vehículos, historial, foto, mis vehículos | Media. CRUD con relaciones y almacenamiento de foto. |

### Estructura típica de un módulo

```text
modules/<modulo>/
  domain/
    entities/
    ports/
    ...
  application/
    use-cases/
  infrastructure/
    repositories/
    persistence/
  interfaces/
    http/
      controllers/
```

No todos los módulos tienen exactamente el mismo peso en cada carpeta: la estructura existe para mantener límites claros, pero la profundidad de lógica depende de la complejidad del módulo.

## 2. Shared Kernel (capacidades transversales)

El Shared Kernel contiene código compartido y neutral. No debe contener reglas de negocio específicas de un módulo.

### `domain/` (raíz)
Contratos y tipos compartidos:
- `api.ts`: envoltura/contratos API.
- `auth.ts`: tipos/contratos de autenticación.
- `horario.ts`: contratos de horario.
- `inventario.ts`: contratos de inventario.
- `read-models.ts`: modelos de lectura compartidos.
- `servicio.ts`: contratos compartidos de servicio.

### `application/`
Errores y utilidades de aplicación compartidas:
- `errors/api-error.ts`, `errors/error-aplicacion.ts`.
- `helpers/ahora-taller.ts`, `costos.ts`, `horario.ts`, `path-from-public-url.ts`, `stock.ts`.
- `helpers/validations/duplicados.ts`, `reglas.ts`.

### `infrastructure/`
Implementaciones técnicas compartidas:
- `core/supabase/`: clientes Supabase (`admin.ts`, `server.ts`, `types.ts`).
- `core/auth/`: obtención de usuario, permisos, ownership.
- `core/errors/`: manejo de errores.
- `core/rate-limit.ts`: rate limiting.
- `core/config/horario.ts`.
- `helpers/pdf/`: generación de PDFs y logo.
- `helpers/utils/`: utilidades técnicas.
- `helpers/validations/`: validaciones compartidas.
- `persistence/shared.ts`, `persistence/storage.repository.ts`.

### `interfaces/`
Composición y bordes HTTP compartidos:
- `http/controllers/composition/`: fábricas de composición.
- `http/errors/mapper.ts`: mapeo de errores a HTTP.
- `http/middleware/`: CORS y rate limit.

### `config/`
Configuración de despliegue/runtime (Wrangler, env, staging, etc.).

## 3. Clean Architecture y Hexagonal (Ports & Adapters) selectiva

La arquitectura aplica Clean Architecture/Hexagonal **selectivamente**, según complejidad.

### Regla de dependencia

Las dependencias apuntan hacia adentro:

```text
interfaces -> application -> domain
infrastructure -> application/domain (implementa puertos)
```

- **Domain**: entidades, value objects, puertos, reglas puras. No importa Next.js, Supabase, HTTP, env ni infraestructura.
- **Application**: casos de uso/orquestación. Depende de puertos y dominio.
- **Infrastructure**: adaptadores concretos (Supabase, PDF, storage, etc.). Implementa puertos.
- **Interfaces**: controllers/HTTP. Traduce request/response y compone casos de uso con adaptadores.

### Selectividad por complejidad

| Tipo de módulo | Aplicación |
|---|---|
| Complejo (ej. `cita`, `inventario`, `servicio`) | Hexagonal más estricta: puertos claros, casos de uso, adaptadores, separación fuerte. |
| Moderado (ej. `auth`, `cliente`, `vehiculo`, `horario-bloqueado`) | Capas y puertos donde aportan; se mantiene el límite de dependencias. |
| Simple (ej. `comentario`) | Estructura modular y repositorio obligatorio; menor ceremonia, pero sin romper límites. |

### Evidencia en código

- Puertos de dominio: `modules/*/domain/ports/*.ts`.
- Adaptadores: `modules/*/infrastructure/repositories/*.ts`.
- Persistencia: `modules/*/infrastructure/persistence/*.ts`.
- Casos de uso: `modules/*/application/use-cases/*.ts`.
- Controladores: `modules/*/interfaces/http/controllers/*.ts`.
- Rutas congeladas: `app/api/**/route.ts` reexportan controladores.

## 4. Patrón Repositorio obligatorio (abstracción de Supabase)

Todo acceso a datos de Supabase debe pasar por repositorios/adaptadores de infraestructura. La lógica de negocio no debe conocer detalles de tablas, consultas PostgREST, RLS de infraestructura o clientes Supabase.

### Reglas

- Los casos de uso dependen de **puertos** (interfaces), no de Supabase.
- Los adaptadores de infraestructura implementan esos puertos.
- Los repositorios de persistencia encapsulan consultas a Supabase.
- Los clientes Supabase (`admin`, `server`) viven en `infrastructure/core/supabase/`.
- `domain/` y `application/` no importan `@supabase/*`, `next/*`, `process.env` ni infraestructura.

### Excepción documentada

El módulo `auth` tiene una compensación de creación de cuenta en infraestructura (`crear-cuenta-con-cliente.ts`) porque coordina Supabase Auth y la tabla `cliente` sin transacción distribuida. La compensación vive en infraestructura; el caso de uso solo depende del puerto. Está documentada en ADR 003.

## 5. Flujo de solicitud

```text
Cliente HTTP
  -> app/api/**/route.ts (adaptador fino, contrato congelado)
  -> modules/<modulo>/interfaces/http/controllers/*
  -> modules/<modulo>/application/use-cases/*
  -> modules/<modulo>/domain/ports/*
  -> modules/<modulo>/infrastructure/repositories/*
  -> modules/<modulo>/infrastructure/persistence/*
  -> Supabase / servicios externos
```

En el camino de regreso, los errores se normalizan mediante el manejo de errores compartido y el mapper HTTP, preservando el contrato de respuesta.

## 6. Frontend y despliegue

- **Frontend**: `Views/` contiene HTML/CSS/JS estático. Se sirve con Cloudflare Assets Worker (`config/assets.wrangler.jsonc`).
- **API**: Next.js/OpenNext sobre Cloudflare Worker (`config/wrangler.api.jsonc`).
- **Configuración local**: `Views/js/config.js` define `API_BASE_URL` para apuntar a local o despliegue.
- **Staging**: configs en `config/staging.*.wrangler.jsonc`.

## 7. Pruebas y guardas arquitectónicas

- **Unitarias**: Vitest, incluyendo guardas de arquitectura.
- **Guardas de dependencia**: `tests/Unit/arquitectura/scan-dependencias.ts` prohíbe imports de framework/infra/Supabase en `domain/` y `application/`.
- **API tests**: verifican contratos de endpoints.
- **OpenSpec**: decisiones, specs, diagramas y cambios archivados en `openspec/`.

## 8. Deuda y decisiones abiertas

- **Reducción estructural de módulos CRUD simples**: ADR 003 deja abierta la simplificación física de shims/carpetas cuando no haya riesgo para rutas congeladas y tests.
- **Hardening de seguridad**: CSP/headers, CORS por entorno, endurecimiento de búsquedas `.or()` PostgREST, triage de dependencias, auditoría de sinks `innerHTML`.
- **Verificación viva pendiente**: AuthZ/IDOR en entorno autorizado y revisión de RLS/policies en Supabase (owner DBA).

## 9. Reglas prácticas para contribuir

- No agregar lógica de negocio en `app/api/**/route.ts`.
- No importar Supabase/Next/env en `domain/` o `application/`.
- Todo acceso a datos va por repositorio/adaptador.
- Mantener contratos HTTP existentes.
- Preferir cambios pequeños y verificables.
- Documentar decisiones arquitectónicas relevantes en `openspec/decisions/`.

## 10. Patrones, paradigma y stack tecnológico

### 10.1 Patrones de diseño aplicados

| Patrón | Dónde se aplica |
|---|---|
| **Repository** | Obligatorio para abstraer Supabase. Los casos de uso dependen de puertos; los adaptadores viven en `modules/*/infrastructure/`. |
| **Ports & Adapters (Hexagonal)** | Selectivo, en módulos con lógica de negocio compleja (`cita`, `inventario`, `servicio`). |
| **Vertical Slice** | Organización por capacidad de negocio en `modules/*`, no por capa técnica global. |
| **Shared Kernel** | Código transversal neutro en `domain/`, `application/`, `infrastructure/`, `interfaces/` y `config/`. |
| **Composition Root / Factory** | `modules/*/interfaces/http/controllers/composition/`: arma casos de uso con sus adaptadores concretos. |
| **DTO + Mapper** | Traducción request/response sin filtrar detalles de infraestructura al dominio. |
| **Error Handler + Mapper HTTP** | Normalización de errores y respuestas en `infrastructure/core/errors/` e `interfaces/http/errors/`. |
| **Value Objects / reglas puras** | Encapsulan invariantes de dominio donde aportan claridad. |

### 10.2 Paradigma de programación

- **Orientado a objetos** en TypeScript: clases, interfaces, puertos e inyección manual por constructor.
- **Programación funcional** de forma parcial: helpers puros y transformaciones sin efectos secundarios.
- **Tipado estático** como red de seguridad en tiempo de compilación.
- **UI declarativa/imperativa clásica** en JavaScript estático (`Views/`), sin framework reactivo.

No es funcional puro ni reactivo: es OOP pragmática con separación estricta de capas.

### 10.3 Tecnologías seleccionadas

| Área | Tecnología |
|---|---|
| Lenguaje | TypeScript 5 |
| Framework API | Next.js 14.2.35 (App Router) |
| UI base del framework | React 18 (dependencia de Next; la UI real es estática) |
| Datos y autenticación | `@supabase/supabase-js` 2.x |
| Validación | `zod` |
| Generación de PDF | `pdf-lib` |
| Pruebas | Vitest 4 + jsdom |
| Calidad | ESLint + `eslint-config-next` |
| Build y despliegue | OpenNext Cloudflare 1.15 + Wrangler 4 |
| Edge Functions | Deno (Supabase Functions) |

### 10.4 Infraestructura tecnológica

| Componente | Detalle |
|---|---|
| API Worker | `taller-adrian-modular-api` — Next.js/OpenNext sobre Cloudflare Workers. |
| Assets Worker | `taller-adrian-modular` — sirve `Views/` como frontend estático. |
| Cloudflare KV | `RATE_LIMIT_KV` para rate limiting. |
| Base de datos | Supabase Postgres (persistencia). |
| Autenticación | Supabase Auth (identidad y sesiones). |
| Archivos | Supabase Storage (fotos y binarios). |
| Edge Functions | Supabase Functions sobre Deno. |
| Configuración | `config/wrangler.api.jsonc`, `config/assets.wrangler.jsonc` y variantes de staging. |
| Secretos | Variables de Wrangler (`wrangler secret put`); nunca versionados. |
| Repositorio | GitHub (`taller-adrian-modular`, privado). |
| Entorno local | Next.js en `:3000` y servidor estático sobre `Views/` en `:8080`. |
