# Migración a monolito modular con Repository en `app/`

**Recomendación:** adoptar la estrategia A: crear las capas nuevas bajo `app/src/` junto al enrutador `app/src/app/`, e introducir puertos y adaptadores por rebanada de dominio, empezando por `cliente`. La estrategia B (mover físicamente la raíz de herramientas a `src/`) queda fuera de este cambio: toca 627 ocurrencias del alias `@/` y toda la cadena de herramientas, sin aportar al patrón Repository.

**Alcance:** solo `D:\Edit\taller-adrian-mvc\app`. No se modifica `taller-adrian`, `respaldo`, la base de datos, las credenciales ni despliegues. Esta fase solo produce este documento; no cambia código.

## Ruta rápida

1. Añadir cinco alias de TypeScript antes del comodín `@/lib/*` y una prueba de arquitectura que prohíba importaciones de framework en `domain/` y `application/`.
2. Migrar `cliente` como primera rebanada: puerto, entidad, adaptador Supabase, caso de uso y prueba de contrato; el repositorio concreto existente sigue siendo la implementación subyacente.
3. Repetir por rebanada en el orden de la sección 6; cada paso se valida con `npm run test:api`, `npm test` y `tsc --noEmit`.
4. Cerrar con el ADR 002 que supera al ADR 001 y actualizar `config/README.md` y `openspec/specs/README.md`.

## 1. Objetivo, no objetivos y criterios de éxito

| Categoría | Contenido |
|-----------|-----------|
| Objetivo | Separar `domain` (puertos y conceptos), `application` (casos de uso), `infrastructure` (Supabase y adaptadores) e `interfaces/http` (controladores y middleware), manteniendo `src/app` como adaptador del App Router. |
| Objetivo | Convertir las dependencias de servicios concretas en puertos, para que los casos de uso se prueben con dobles tipados sin `as unknown as`. |
| Objetivo | Dejar una regla automática que impida que el dominio o la aplicación importen Next.js, Supabase, variables de entorno o módulos de infraestructura. |
| No objetivo | Mover la raíz del proyecto a `src/`, rebasear alias o cambiar `next.config.mjs`, Wrangler, Vitest, ESLint, OpenNext o `tsBuildInfoFile`. |
| No objetivo | Cambiar las 50 URL, los códigos de estado, los mensajes en español, el esquema SQL, RLS, migraciones ni credenciales. Staging comparte el proyecto de Supabase de producción. |
| No objetivo | Crear entidades nuevas. Se conservan los tipos existentes: `AuthUser`, `ClienteRow`, `VehiculoRow`, `CitaMecanicaRow`, `ServicioMecanicoRow`, `RepuestoInsumoRow`, `ComentarioRow`, entre otros. |
| No objetivo | Trasladar físicamente los 50 controladores ni los 50 archivos `route.ts` en este cambio. |
| Éxito | Compilan y pasan `tsc --noEmit`, `npm run test:api` y `npm test`; las pruebas funcionales de API siguen verificando las mismas respuestas. |
| Éxito | La prueba de arquitectura falla al introducir una importación prohibida en `src/domain/**` o `src/application/**`. |
| Éxito | Cada rebanada migrada tiene al menos un puerto, un adaptador, un caso de uso y una prueba que usa el puerto como tipo, sin tocar SQL. |

## 2. Estado actual verificado

| Área | Evidencia |
|------|-----------|
| Enrutador | `src/app` ya es el directorio detectado por Next.js; `next.config.mjs` no define `srcDir`. Hay 50 archivos `route.ts` que reexportan 50 controladores de `Controllers/`; `src/middleware.ts` reexporta `Middleware/middleware.ts`. Las URL dependen de esas rutas físicas. |
| Capas actuales | `Controllers/` tiene 50 archivos delgados (33–88 líneas); `Services/` tiene 9 servicios extensos (190–1235 líneas); `Models/` tiene 11 archivos, de los cuales 9 son repositorios concretos más `shared.ts` e `index.ts`. |
| Acceso a datos | Hay 84 llamadas a `getSupabaseAdmin()` dentro de `Models/*.repository.ts` y 4 usos privilegiados fuera de ellos: dos controladores de autenticación, `Core/auth/get-user.ts` y `src/app/api/_lib/crear-cuenta.ts`. Los servicios no llaman al cliente Supabase directamente. |
| Contratos | `Models/index.ts` exporta clases concretas y tipos, sin puertos. Las pruebas inyectan dobles con `keyof CitaRepository` y `as unknown as RepuestoRepository`; se detectaron 66 coincidencias de ese patrón en `tests/`. |
| Acoplamiento | Según CodeGraph, `CitaService` tiene 24 llamadores y `CitaRepository` 29; `CitaService` y `ServicioService` se referencian mutuamente a través de repositorios, lo que exige puertos de lectura estrechos para evitar ciclos. |
| Herramientas | `tsconfig.json` tiene 32 claves en `compilerOptions.paths`, incluido el comodín `@/lib/*`. Se contaron 627 ocurrencias de `@/` en 222 archivos `.ts`/`.tsx` relevantes. Un movimiento físico de la raíz afectaría también 5 archivos Wrangler JSONC, los dos archivos de Vitest, el script de ESLint, `open-next.config.ts` y `tsBuildInfoFile`. |
| Pruebas | Vitest 4.1.11; 66 archivos de prueba en total (`npm run test:api` para Unit+Feature, `npm test` para Views). La base está limpia según `git status --porcelain`. |
| Documentación en conflicto | `openspec/decisions/001-use-mvc.md` y `config/README.md` afirman lo contrario: capas en la raíz de `app/` y `src/` solo como adaptador. `openspec/config.yaml` no existe actualmente. |

### Archivos afectados por el cambio

- `tsconfig.json` — cinco alias nuevos antes de `@/lib/*`.
- `Models/*.repository.ts` — fuente de los puertos y de los adaptadores delegados.
- `Services/*.service.ts` — sustitución de tipos concretos por puertos en los constructores.
- `Controllers/*.controller.ts` — punto de entrada HTTP; se mantiene intacto salvo delegación opcional al final.
- `src/app/**/route.ts` y `src/middleware.ts` — se conservan sin cambios para preservar las URL.
- `Core/auth/*` y `src/app/api/_lib/crear-cuenta.ts` — operaciones privilegiadas que requieren puertos de autenticación y creación de cuenta.
- `tests/**` — adición de pruebas de contrato y de arquitectura; ajuste gradual de los dobles tipados.
- `config/eslintrc.json` y `config/vitest.backend.config.mjs` — regla de importaciones y descubrimiento de la prueba de arquitectura.
- `openspec/decisions/001-use-mvc.md`, `config/README.md`, `openspec/specs/README.md` — supersedencia documental.

## 3. Estrategias comparadas

| Estrategia | Ventajas | Desventajas | Esfuerzo |
|------------|----------|-------------|----------|
| A. Añadir capas a lo largo de `src/` e incrementar por rebanada | Cero cambios en Next, Wrangler, Vitest, ESLint u OpenNext; cinco alias nuevos; URL intactas; cada rebanada se revierte de forma aislada; encaja con la inyección por constructor ya existente. | Conviven temporalmente `Controllers/`, `Services/`, `Models/` con las capas nuevas; requiere disciplina para que los adaptadores delegados no se conviertan en una segunda implementación permanente. | Medio |
| B. Mover físicamente la raíz de herramientas a `src/` | Árbol de primer nivel uniforme; una sola raíz conceptual. | Rebase de 627 importaciones `@/`, 32 claves de alias, 5 JSONC de Wrangler, 2 configuraciones de Vitest, script de ESLint, configuración de OpenNext y caché de TypeScript; riesgo alto de romper compilación y despliegue; difusión enorme frente al beneficio arquitectónico. | Alto |

**Recomendación:** A. El patrón Repository se consigue con puertos y adaptadores, no con la ubicación física de `package.json`. La estrategia B puede revisarse después como cambio aislado si el propietario lo solicita explícitamente, nunca dentro de este cambio ni mezclada con la migración de rebanadas.

## 4. Regla de dependencias y prevención de deriva

| Capa | Puede importar | No puede importar |
|------|----------------|-------------------|
| `src/domain/entities`, `src/domain/value-objects`, `src/domain/repositories` | Tipos y contratos propios del dominio, incluidos puertos de otras rebanadas cuando la regla lo requiera. | `next/*`, `@supabase/*`, `@/lib/*`, `@/Models/*`, `@/Services/*`, `@/Controllers/*`, `@/Core/*`, `@/Helpers/*`, `node:*`, `process.env`, `cloudflare`. |
| `src/application/use-cases` | Puertos, entidades y objetos de valor del dominio; errores de aplicación propios. | Infraestructura, framework, Supabase, adaptadores y casos de uso de otras rebanadas. |
| `src/infrastructure/supabase`, `src/infrastructure/repositories` | Cliente Supabase, `Models/*` durante la transición, mappers y puertos del dominio. | Controladores, páginas y casos de uso. |
| `src/interfaces/http/controllers`, `src/interfaces/http/middleware` | `next/server`, zod, ayudas de respuesta, puertos y casos de uso. | Consultas SQL, cliente Supabase directo, repositorios concretos. |
| `src/app` | Reexportaciones de controladores y páginas del App Router. | Reglas de negocio. |
| `src/config/env.ts` | Proceso de entorno del servidor. | Reglas de negocio; debe conservar los nombres y valores de las variables actuales. |

**Comprobación concreta:** añadir `tests/Unit/arquitectura/dependencias-capas.test.ts`, incluida en `npm run test:api`, que recorra `src/domain/**/*.ts` y `src/application/**/*.ts` con `node:fs` y `node:path` y compruebe que ningún `import`/`require` coincida con:

```text
next|@supabase/|@/lib/|@/Models/|@/Services/|@/Controllers/|@/Core/|@/Helpers/|node:|process.env|cloudflare
```

Complementar con una regla `no-restricted-imports` de ESLint en `config/eslintrc.json` para esos mismos patrones, con `overrides` limitados a `src/domain/**/*.ts` y `src/application/**/*.ts`. La prueba vive en `tests/`, por lo que puede usar `node:fs` sin violar la regla.

**Error de dominio:** los servicios actuales lanzan `ApiError` desde `Core/errors`. Cada rebanada migrada debe pasar a un error propio de aplicación y dejar la conversión a `ApiError` en `src/interfaces/http`, preservando códigos y mensajes. Hasta que esa frontera exista en una rebanada, el servicio heredado conserva `ApiError`; no se permite importarlo en casos de uso nuevos.

## 5. Fronteras de dominio y puertos

Convención propuesta: el puerto lleva el sufijo `Port` y la implementación el prefijo `Supabase`. Se conservan los identificadores existentes en español; no se traducen métodos ni tipos.

| Rebanada | Responsabilidad existente | Puertos propuestos | Relaciones permitidas |
|----------|---------------------------|--------------------|-----------------------|
| `cliente` | CRUD de `cliente`, búsqueda por nombre/teléfono/correo, detección de duplicados, enlace `auth_uid`, lecturas con vehículos e historial. | `ClienteRepositoryPort` con las operaciones actuales de `ClienteRepository`: `listar`, `obtenerPorId`, `obtenerPorEmail`, `buscarPorLocalParteEmail`, `buscarPorTelefono`, `buscarPorTokensNombre`, `obtenerPorAuthUid`, `actualizarAuthUid`, `crear`, `actualizar`, `eliminar`, `contar`, `obtenerConVehiculos`, `obtenerConHistorial`. | Solo objetos de valor compartidos; `auth/usuario` consume el puerto para resolver la fila enlazada. |
| `vehiculo` | CRUD de `vehiculo`, búsqueda por placa y propietario, historial, foto de perfil. | `VehiculoRepositoryPort` y `AlmacenamientoFotosPort` para `StorageRepository`. | `cita` y `servicio` pueden usar una vista de lectura del puerto, nunca el caso de uso. |
| `horario-bloqueado` | Bloqueos de agenda, recordatorios de abastecimiento, solapamientos por fecha y hora. | `HorarioBloqueadoRepositoryPort` con `listarPorFecha`, `listar`, `obtenerPorId`, `crear`, `actualizar`, `marcarRecordatorioAtendido`, `eliminar`, `tieneBloqueoEn`. | `cita` consume `LecturaBloqueosPort`, vista estrecha del puerto. |
| `repuesto` | Catálogo `repuesto_insumo`, búsqueda por nombre y consumo por servicio. | `RepuestoRepositoryPort` con `listar`, `obtenerPorId`, `obtenerPorNombre`, `crear`, `actualizar`, `eliminar`, `contar`, `listarMovimientos`, `buscarPorNombre`. | `servicio` consume una vista de lectura; `inventario` comparte el identificador de repuesto, no la entidad concreta. |
| `inventario` | Libro de movimientos de `movimiento_inventario` y cálculo de stock. | `InventarioRepositoryPort` con `listarMovimientos`, `crearMovimiento`, `stockDeRepuesto`, `listarRepuestosConStock`. | `servicio` usa el puerto para registrar consumos; no importa el adaptador Supabase. |
| `cita` | `cita_mecanica`, disponibilidad, alertas, confirmación y cancelación automática. | `CitaRepositoryPort` con las 14 operaciones actuales de `CitaRepository`; vistas `LecturaVehiculosPort`, `LecturaBloqueosPort` y `LecturaServiciosPort` para las reglas de agenda. | Una vista de lectura de `cita` sirve a `comentario` y `servicio`; evita el ciclo actual con `ServicioRepository`. |
| `servicio` | Órdenes `servicio_mecanico`, consumos, costos y tiempos por cita. | `ServicioRepositoryPort` con CRUD de servicio, `obtenerPorCita`, `listarTiemposPorCitas`, `obtenerConDetalles` y operaciones de consumo. | Consume vistas de lectura de `cita`, `vehiculo`, `repuesto` e `inventario`; nunca importa sus casos de uso. |
| `comentario` | Comentarios públicos, creación autenticada, moderación y verificación de citas atendidas. | `ComentarioRepositoryPort` con `listarPublicos`, `contar`, `obtenerPorId`, `crear`, `eliminar`, `contarCitasAtendidasPorCliente`; `LecturaCitasAtendidasPort` para la regla de elegibilidad. | El puerto de citas se usa solo para contar; no se comparte la lógica de agenda. |
| `auth/usuario` | Verificación de JWT, roles `UserRole`, creación compensada de cuenta con fila `cliente`, cierre de sesión. | `AutenticacionPort` (`verificarToken` → `AuthUser`), `GestionCuentasPort` (`crearCuentaConCliente` con compensación), `RevocacionSesionesPort`. | Consume `ClienteRepositoryPort` para `auth_uid`; no define una entidad `User` nueva. |

**Objetos de valor iniciales:** `RangoPaginado`, `Paginado<T>`, `CitaEstado` y `UserRole`, que ya existen como conceptos en `Models/shared.ts` y `Models/types/api.ts`. En la primera pasada sus formas pueden reflejar las filas de Supabase, pero se declaran en `src/domain/` y se asignan explícitamente en el adaptador. No se trasladan a dominio reglas de escape `LIKE` ni normalización de búsqueda: hoy son detalle de PostgREST.

## 6. Orden de migración y reversión

Cada fila es un corte independiente y reversible. Ninguno modifica SQL, credenciales ni contratos HTTP. TDD: primero la prueba de contrato del puerto en rojo, después el adaptador y el caso de uso en verde.

| Paso | Cambio | Validación | Límite de reversión |
|------|--------|------------|---------------------|
| 0 | Alias en `tsconfig.json`, prueba de arquitectura, regla de ESLint y borrador de ADR 002. | `npm run test:api`, `npm run lint`, `tsc --noEmit`. | Revertir los cinco alias, la prueba, la regla y el borrador; no hay código de ejecución afectado. |
| 1 — `cliente` | Puerto, entidad, `SupabaseClienteRepository` delegado en `Models/ClienteRepository`, caso de uso y prueba de contrato; `ClienteService` pasa a depender del puerto. | `tests/Feature/api/clientes.route.test.ts`, pruebas de validación de cliente, prueba nueva, `tsc --noEmit`. | Eliminar los archivos nuevos y restaurar el tipo del constructor; el repositorio concreto y los controladores quedan intactos. |
| 2 — `auth/usuario` | Puertos de token, cuenta y revocación; adaptadores alrededor de `Core/auth/*` y `crear-cuenta.ts`. | Pruebas de login, registro y logout; verificar los mensajes 400/401/409. | Restaurar las importaciones anteriores en los controladores de autenticación; sin cambios en Auth ni en `cliente.auth_uid`. |
| 3 — `vehiculo` | Puerto de vehículo y de fotos; caso de uso de búsqueda y lectura por cliente. | Pruebas de `vehiculo-busqueda`, rutas de vehículos y `mis-vehiculos`. | Volver al tipo concreto en `VehiculoService`; el adaptador de almacenamiento sigue delegando en `StorageRepository`. |
| 4 — `horario-bloqueado` | Puerto y vista `LecturaBloqueosPort`; caso de uso de abastecimiento. | Pruebas de disponibilidad y bloqueos; comprobar solapamientos. | Restaurar el constructor de `HorarioBloqueadoService`. |
| 5 — `repuesto` e `inventario` | Puertos de catálogo y de libro de movimientos; vistas de lectura para `servicio`. | Pruebas de repuestos, stock y movimientos. | Revertir ambos cortes juntos por la dependencia de stock; repositorios concretos intactos. |
| 6 — `cita` | Puerto de citas y vistas de lectura de vehículos, bloqueos y servicios; casos de uso de agenda, alertas y confirmación. | Suite completa de `CitaService` y rutas de citas; verificar cancelación automática. | Restaurar los cuatro parámetros concretos del constructor de `CitaService`; las vistas de lectura se eliminan sin afectar a otras rebanadas. |
| 7 — `servicio` | Puerto de órdenes y consumos; caso de uso de costos y finalización. | Pruebas de `ServicioService` y de fecha futura; verificar consumos. | Restaurar los cinco parámetros concretos del constructor; las vistas de lectura permanecen como contratos hasta el cierre. |
| 8 — `comentario` | Puerto y vista de citas atendidas; caso de uso de publicación y moderación. | Pruebas de comentarios y límite de citas atendidas. | Restaurar el constructor de `ComentarioService`. |
| 9 — Cierre | `src/interfaces/http/controllers` con reexportaciones o delegación delgada por rebanada, `src/interfaces/http/middleware`, `src/config/env.ts` para código nuevo, ADR 002 y actualización de documentos. | `npm run test:api`, `npm test`, `npm run build`, `tsc --noEmit`; verificar las 50 URL. | Revertir este corte documental y de fachadas; los 50 `route.ts` y los controladores reales no se han movido. |

**Por qué `cliente` primero:** es la rebanada más pequeña con contrato completo, tiene pruebas de ruta y validación, no depende de los ciclos `cita`/`servicio` y ejercita la cadena puerto → adaptador → caso de uso → controlador sin tocar operaciones privilegiadas.

## 7. Riesgos y preguntas abiertas

| Riesgo | Mitigación |
|--------|------------|
| El ADR 001 y `config/README.md` sostienen la decisión contraria. | Crear ADR 002 que marque al ADR 001 como superado y actualizar `config/README.md` y `openspec/specs/README.md` en el paso 9. Requiere confirmación del propietario. |
| Staging comparte el Supabase de producción. | No ejecutar SQL ni migraciones; no cambiar variables, claves ni RLS; las pruebas usan dobles. Las credenciales y la URL permanecen exactamente igual. |
| Cambiar tipos concretos por puertos puede mantener `as unknown as` y ocultar deriva de contrato. | Definir el puerto con la firma exacta usada por el caso de uso y añadir una prueba de contrato que compruebe los métodos con `satisfies`. Retirar las conversiones forzadas por rebanada. |
| Los tipos de dominio hoy son filas generadas por Supabase. | Declarar tipos propios en `src/domain/entities` y mapear explícitamente en el adaptador; prohibir la importación de `@/lib/supabase/types` desde dominio. |
| `CitaService` y `ServicioService` se dependen entre sí mediante repositorios. | Usar puertos de lectura estrechos (`LecturaServiciosPort`, `LecturaCitasPort`) y prohibir importaciones de casos de uso entre rebanadas. |
| `ApiError` vive en `Core/errors`. | Introducir errores de aplicación por rebanada y mapearlos en `src/interfaces/http`, conservando códigos y mensajes; la prueba de arquitectura impide la importación directa en casos de uso nuevos. |
| Carga de revisión alta si se concentra en un solo PR. | Entregar diez cortes encadenados; el corte 9 y la documentación no se mezclan con las rebanadas. |
| `openspec/config.yaml` no existe. | No crearlo en esta fase; la fase de propuesta debe decidir si se inicializa la configuración SDD antes del cambio. |

**Preguntas abiertas para el propietario:**

1. ¿Se acepta marcar el ADR 001 como superado por el ADR 002, conservando el texto original como registro histórico?
2. ¿Debe `src/config/env.ts` crearse en el paso 0 como fachada de solo lectura o solo en el cierre?
3. ¿Se retiran los `as unknown as` existentes en cada rebanada o se permite dejarlos hasta el paso 9?
4. ¿Se confirma la entrega encadenada en diez cortes antes de iniciar la implementación?

## 8. Carga de trabajo estimada

| Bloque | Archivos | Líneas modificadas aproximadas |
|--------|----------|--------------------------------|
| Fundamentos (alias, prueba de arquitectura, ESLint, borrador de ADR) | 4 | 120 |
| Nueve rebanadas, 4–6 archivos nuevos y 1–2 editados por rebanada | 55–63 | 1.980–2.340 |
| Corte de `auth/usuario`, adicional al bloque anterior | 3–4 | 150 |
| Cierre de interfaces, `env.ts` y documentación con reexportaciones delgadas | 6–10 | 300–600 |
| **Total recomendado** | **68–81** | **2.550–3.210** |

Variante no recomendada: mover físicamente los 50 controladores a `src/interfaces/http/controllers` añadiría unos 50 archivos y 2.500–3.000 líneas de eliminación/adicción, elevando el total a más de 5.000 líneas. Debe abordarse, si acaso, en un cambio posterior aislado.

```text
Decision needed before apply: Yes
Chained PRs recommended: Yes
400-line budget risk: High
```

El riesgo agregado es alto; cada corte individual se estima en 200–370 líneas, dentro del presupuesto de 400 si se entregan encadenados. El paso 6 (`cita`) y el paso 7 (`servicio`) son los más cercanos al límite y requieren atención especial.

## Lista de verificación para la propuesta

- [ ] La estrategia A queda registrada como decisión y la B como alternativa diferida.
- [ ] Las nueve rebanadas tienen puertos con nombres y operaciones derivadas del código real.
- [ ] La regla de dependencias tiene una comprobación automática concreta.
- [ ] El orden de migración empieza por `cliente` y cada paso tiene reversión explícita.
- [ ] La supersedencia del ADR 001 y el riesgo de base de datos compartida quedan visibles.
- [ ] La estimación permite al orquestador decidir sobre entrega encadenada antes de aplicar.

## Siguiente paso

Ejecutar `sdd-propose` con esta exploración como entrada: redactar la propuesta, el ADR 002 y el plan de cortes encadenados. No iniciar `sdd-apply` sin la confirmación del propietario sobre la supersedencia del ADR y la entrega en varios PR.
