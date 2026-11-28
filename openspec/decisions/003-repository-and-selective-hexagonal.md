# ADR 003: Repositorios obligatorios y Hexagonal selectivo por complejidad

**Estado:** Aceptado. Complementa a ADR 002 sin reemplazarlo.

ADR 002 conserva su vigencia: las capas compartidas siguen en la raíz de `src/` y los 50 adaptadores `app/api/**/route.ts` permanecen byte-estables. Esta decisión precisa tres puntos que ADR 002 no cubría: cuál es la unidad de organización funcional, cuándo se aplica Hexagonal dentro de un módulo y cómo se obliga a pasar por un repositorio para acceder a Supabase.

## Ruta rápida

1. Resolver cada funcionalidad dentro de su slice en `modules/<funcionalidad>/`.
2. Declarar el puerto de persistencia en `domain/ports/` del módulo consumidor e implementarlo en `modules/<funcionalidad>/infrastructure/`.
3. Mantener fuera de `domain/`, `application/`, controllers y `app/api/` cualquier cliente o query builder de Supabase.
4. Verificar con `npm run test:api`, `tsc --noEmit`, `npm run build`, `npm run lint` y `npm test`, además de `git diff --exit-code 4af660b -- app`.

## Contexto

La revisión de la arquitectura actual mostró que los módulos ya están separados por capacidad de negocio y que no hay fugas de Supabase hacia las capas de aplicación o dominio. Quedaban, sin embargo, tres ambigüedades: las capas técnicas de la raíz podían interpretarse como la estructura principal, todos los módulos tenían la misma cantidad de capas con independencia de sus reglas, y la regla de pasar por un repositorio no estaba escrita como política.

Las fuentes consultadas respaldan la primera parte de la decisión, pero no la imponen completa:

- Kamil Grzybek describe el monolito modular como una sola unidad de despliegue con módulos de negocio autocontenidos y contratos estables, y afirma que la aplicación de capas no debe ser una decisión global por módulo, sino que cada caso de uso debe evaluarse por separado (`modular-monolith-primer`, `modular-monolith-domain-centric-design`).
- Jimmy Bogard define Vertical Slice como agrupar las preocupaciones de cada solicitud y advierte contra la regla universal de que un controlador debe hablar con un servicio y este con un repositorio (`vertical-slice-architecture`).
- Alistair Cockburn define Ports & Adapters como el aislamiento de la aplicación respecto de la interfaz de usuario y la base de datos, de modo que pueda impulsarse por pruebas y desarrollarse sin esos dispositivos (`hexagonal-architecture`). Robert C. Martin advierte que una arquitectura puede volverse excesivamente limpia (`TooClean`).
- Martin Fowler define el repositorio como una mediación entre dominio y persistencia mediante una interfaz similar a una colección (`eaaCatalog/repository`). La guía de Microsoft sitúa la interfaz en el modelo de dominio y la implementación en un adaptador de infraestructura, desaconseja un repositorio por tabla y señala que los repositorios no son obligatorios (`infrastructure-persistence-layer-design`).
- La documentación de Supabase documenta Row Level Security, tipos TypeScript generados a partir del esquema y la separación entre cliente de navegador y cliente de servidor con claves secretas solo en el servidor. No prescribe el patrón Repositorio.

En consecuencia, la obligatoriedad de los repositorios y la aplicación selectiva de Hexagonal son política del sistema, no una regla derivada de esas fuentes. Se registran aquí para que la excepción sea explícita y no una interpretación accidental del código.

## Decisión

1. **Organización funcional.** La unidad de cambio es el slice en `modules/<funcionalidad>/`, que contiene sus controladores, casos de uso, reglas y adaptadores. Las capas de la raíz (`domain/`, `application/`, `infrastructure/`, `interfaces/`) siguen existiendo según ADR 002, pero se limitan a contratos neutrales, utilidades compartidas, clientes técnicos y composición. No contienen reglas de negocio ni sirven de atajo para importaciones entre slices.

2. **Hexagonal selectivo.** La estructura completa de `domain/`, `application/`, puertos e infraestructura se aplica cuando hay reglas que la justifican: `servicio`, `cita` e `inventario` son los casos claros; `cliente`, `horario-bloqueado`, `vehiculo` y `auth` la conservan mientras sus reglas sigan vivas. Los módulos de operación mayormente CRUD no están obligados a sostener seis capas. Las clases de un solo método que solo delegan no se consideran casos de uso con valor propio. Los puertos son propiedad del consumidor y se declaran en `domain/ports/` del módulo que los necesita.

3. **Repositorios obligatorios en el límite de Supabase.** Todo acceso a Supabase pasa por un puerto declarado en `domain/ports/` e implementado en `modules/<funcionalidad>/infrastructure/`. Los clientes compartidos viven únicamente en `infrastructure/core/supabase/` y los tipos generados, migraciones y pruebas de RLS se tratan como artefactos de base de datos, no como contratos de dominio. Las filas de PostgREST se convierten en contratos neutrales de `domain/read-models.ts` dentro del adaptador. El repositorio se define por comportamiento de negocio, no por tabla, y no expone query builders, RLS ni credenciales hacia arriba.

4. **Composición y frontera HTTP.** Los controladores permanecen delgados y reciben sus dependencias por puerto. La composición entre slices se concentra en fábricas bajo `interfaces/http/controllers/composition/`, con una instancia nueva por llamada para preservar la identidad de los dobles de prueba. Las 50 rutas, sus mensajes, códigos y envolturas no se modifican.

5. **Interfaz de usuario.** La UI del sistema permanece como HTML y JavaScript estático en `Views/`, servida por el Worker de assets configurado en `config/assets.wrangler.jsonc`. La existencia de `app/layout.tsx` y `app/page.tsx` como plantilla de Next.js no implica una migración a TSX.

## Consecuencias

- La regla de repositorio obligatorio se verifica con el escaneo arquitectónico: cero usos de cliente o query builder de Supabase fuera de infraestructura y del runtime separado de Edge Functions.
- La complejidad, no el nombre del módulo, decide la cantidad de capas. Reducir capas requiere conservar la regla de negocio que las justificaba, trasladarla a otro módulo o eliminarla con aprobación explícita.
- Las deudas registradas aquí se cerraron en decisiones posteriores: el adaptador de `LecturaCitasPort` y el bypass en `api-vehiculos-id-foto.controller.ts` (`e4a98f5`, `3799077`), los alias heredados sin consumidores (`4b0a0f5`), los barrels compartidos (`f657d5f`) y el atajo de validación de `comentario` (`324f725`). Sigue abierta la reducción estructural de los módulos mayormente CRUD: sus archivos permanecen porque las rutas y las pruebas los fijan.
- La compensación de creación de cuenta en `auth` se mantiene en el adaptador de infraestructura (`modules/auth/infrastructure/repositories/crear-cuenta-con-cliente.ts`): coordina dos sistemas externos sin transacción compartida y reacciona a errores propios del proveedor. El caso de uso de `application` solo reenvía el payload por el puerto, de modo que la capa HTTP no depende del cliente admin. No es una deuda pendiente ni una fuga de regla de negocio: es una excepción documentada en el límite del adaptador.
- No se autorizan cambios de SQL, RLS, migraciones, despliegues ni publicación. Los borrados posteriores se realizaron solo con decisión explícita del responsable del sistema y pasaron por las mismas comprobaciones de referencia.

## Lista de comprobación

- [x] ADR 003 complementa a ADR 002 sin alterar sus aserciones.
- [x] La obligatoriedad de repositorios queda registrada como política del sistema.
- [x] La aplicación selectiva de Hexagonal queda ligada a la complejidad real.
- [x] Cerrar los dos puertos con implementación o consumo incompleto (`e4a98f5`, `3799077`).
- [ ] Redimensionar los módulos mayormente CRUD: parcial. La fachada de validación ya apunta al esquema canónico (`324f725`); borrar el shim o cualquier otro archivo requiere reescribir pruebas y una decisión de borrado.
- [x] Retirar los barrels y los alias heredados sin consumidores (`4b0a0f5`, `f657d5f`). Los alias con consumidores vivos y los que fijan los guards permanecen por diseño.
- [x] Documentar la compensación de creación de cuenta en `auth` como excepción del límite del adaptador.

## Siguiente paso

Solo queda la reducción estructural de los módulos mayormente CRUD. Implica tocar pruebas y borrar archivos fijados por rutas o assertions, por lo que necesita una decisión separada del responsable del sistema. El reordenamiento de las capas de la raíz sigue en el mismo caso.

## Fuentes

- Kamil Grzybek, `modular-monolith-primer`: https://www.kamilgrzybek.com/blog/posts/modular-monolith-primer
- Kamil Grzybek, `modular-monolith-domain-centric-design`: https://www.kamilgrzybek.com/blog/posts/modular-monolith-domain-centric-design
- Jimmy Bogard, `vertical-slice-architecture`: https://jimmybogard.com/vertical-slice-architecture/
- Alistair Cockburn, `hexagonal-architecture`: https://alistair.cockburn.us/hexagonal-architecture/
- Robert C. Martin, `TooClean`: https://blog.cleancoder.com/uncle-bob/2018/08/13/TooClean.html
- Martin Fowler, `Repository`: https://martinfowler.com/eaaCatalog/repository.html
- Microsoft Learn, `infrastructure-persistence-layer-design`: https://learn.microsoft.com/en-us/dotnet/architecture/microservices/microservice-ddd-cqrs-patterns/infrastructure-persistence-layer-design
- Supabase, `row-level-security`: https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase, `generating-types`: https://supabase.com/docs/guides/api/rest/generating-types
- Supabase, `api-keys`: https://supabase.com/docs/guides/api/api-keys
- Cloudflare, `static-assets`: https://developers.cloudflare.com/workers/static-assets/
- Next.js, `project-structure`: https://nextjs.org/docs/app/getting-started/project-structure
