## Caso de uso

```mermaid
flowchart LR
  cliente["«actor»<br/>Cliente"]

  subgraph Sistema["Límite del sistema · Taller Mecánico Adrián"]
    uc1(["Iniciar sesión"])
    uc2(["Reservar una cita"])
    uc3(["Ver mis citas"])
    uc4(["Subir foto de mi vehículo"])
    uc5(["Publicar un comentario"])
    uc6(["Atender y confirmar citas"])
    uc7(["Generar orden y recibo PDF"])
    uc8(["Gestionar clientes y vehículos"])
    uc9(["Gestionar servicios y repuestos"])
    uc10(["Moderar comentarios"])
  end

  administrador["«actor»<br/>Administrador"]

  cliente --- uc1
  cliente --- uc2
  cliente --- uc3
  cliente --- uc4
  cliente --- uc5

  uc1 --- administrador
  uc6 --- administrador
  uc7 --- administrador
  uc8 --- administrador
  uc9 --- administrador
  uc10 --- administrador
```

## Clases

```mermaid
classDiagram
  direction LR

  class Cliente {
    +number id
    +string nombre
    +string nombres
    +string apellidos
    +string auth_uid
    +string rango
  }
  note for Cliente "id es la llave primaria. nombre es el nombre completo derivado; los campos atomicos son nombres (1-3 palabras) y apellidos (1-2 palabras)."

  class Vehiculo {
    +number id
    +number id_cliente
    +string placa
    +string foto_url
  }

  class CitaMecanica {
    +number id
    +number id_vehiculo
    +string fecha
    +string hora
    +string estado
    +string confirmada_en
  }

  class ServicioMecanico {
    +number id
    +number id_vehiculo
    +number id_cita
    +number mano_obra
    +string concluido_at
  }

  class RepuestoInsumo {
    +number id
    +string nombre
    +string tipo
    +number stock_minimo
  }

  class Consumo {
    +number id
    +number id_servicio
    +number id_repuesto
    +number cantidad
  }

  class MovimientoInventario {
    +number id
    +number id_repuesto
    +string tipo
    +number cantidad
  }

  class ClienteRepository {
    +crear(data) ClienteRow
    +obtenerPorAuthUid(authUid) ClienteRow
    +obtenerPorId(id) ClienteRow
  }

  class VehiculoRepository {
    +crear(data) VehiculoRow
    +obtenerPorId(id) VehiculoRow
  }

  class CitaRepository {
    +crear(data) CitaMecanicaRow
    +cambiarEstado(id, estado) CitaMecanicaRow
    +confirmar(id) CitaMecanicaRow
    +listarActivasEnRango(fecha, inicio, fin) CitaMecanicaRow
  }

  class ComentarioRepository {
    +listarPublicos(filtro) ComentarioFila
    +crear(data) ComentarioRow
    +contarCitasAtendidasPorCliente(idCliente) number
  }

  class HorarioBloqueadoRepository {
    +crear(data) HorarioBloqueadoRow
    +tieneBloqueoEn(fecha, inicio, fin) boolean
  }

  class ServicioRepository {
    +crear(data) ServicioMecanicoRow
    +obtenerConDetalles(id) object
  }

  class RepuestoRepository {
    +crear(data) RepuestoInsumoRow
  }

  class InventarioRepository

  class StorageRepository

  class ClienteService {
    +crear(input, opciones) ClienteRow
  }

  class VehiculoService {
    +crear(input) VehiculoRow
    +crearParaCliente(idCliente, input) VehiculoRow
  }

  class CitaService {
    +crearParaCliente(idCliente, input) CitaMecanicaRow
    +crear(input) CitaMecanicaRow
    +disponibilidad(fecha) DisponibilidadDia
    +cambiarEstado(id, estado) CitaMecanicaRow
    +confirmar(id) CitaMecanicaRow
    +confirmarDeCliente(idCliente, id) CitaMecanicaRow
    -asegurarFranjaLibre(fecha, hora, duracion) void
  }

  class ComentarioService {
    +listarPublicos(paginacion) object
    +crear(idCliente, input) ComentarioPublico
  }

  class HorarioBloqueadoService {
    +crear(input) HorarioBloqueadoRow
  }

  class ServicioService {
    +crear(input) ServicioMecanicoRow
  }

  class RepuestoService {
    +crear(input) RepuestoInsumoRow
  }

  class InventarioService

  class ReciboPdfService {
    +generarPdfCita(idCita, logoPng) Uint8Array
    +generarPdfServicio(idServicio, logoPng) Uint8Array
  }

  class getUser
  class requireAdmin
  class requireClienteId
  class createServerClient
  class createAdminClient
  class getSupabaseAnon
  class getSupabaseAdmin
  class FixedWindowRateLimiter
  class ApiError

  class AuthLoginController["api-auth-login.controller.ts"]
  class AuthMeController["api-auth-me.controller.ts"]
  class MisCitasController["api-mis-citas.controller.ts"]
  class ClientesController["api-clientes.controller.ts"]
  class ComentariosController["api-comentarios.controller.ts"]
  class ReciboController["api-servicios-id-recibo.controller.ts"]

  AuthLoginController ..> getSupabaseAnon : usa
  AuthLoginController ..> getSupabaseAdmin : usa
  AuthMeController ..> getUser : usa
  MisCitasController --> CitaService : usa
  ClientesController --> ClienteService : usa
  ClientesController ..> getUser : llama
  ClientesController ..> requireAdmin : llama
  ComentariosController --> ComentarioService : usa
  ReciboController --> ReciboPdfService : usa

  ClienteService --> ClienteRepository : usa
  VehiculoService --> VehiculoRepository : usa
  VehiculoService --> ClienteRepository : usa
  VehiculoService --> StorageRepository : usa
  CitaService --> CitaRepository : usa
  CitaService --> VehiculoRepository : usa
  CitaService --> HorarioBloqueadoRepository : usa
  CitaService --> ServicioRepository : usa
  ComentarioService --> ComentarioRepository : usa
  ComentarioService --> ClienteRepository : usa
  HorarioBloqueadoService --> HorarioBloqueadoRepository : usa
  HorarioBloqueadoService --> CitaRepository : usa
  ServicioService --> ServicioRepository : usa
  ServicioService --> VehiculoRepository : usa
  ServicioService --> RepuestoRepository : usa
  ServicioService --> InventarioRepository : usa
  ServicioService --> CitaRepository : usa
  RepuestoService --> RepuestoRepository : usa
  InventarioService --> InventarioRepository : usa
  InventarioService --> RepuestoRepository : usa
  ReciboPdfService --> CitaRepository : usa
  ReciboPdfService --> ClienteRepository : usa
  ReciboPdfService --> ServicioRepository : usa
  ReciboPdfService --> StorageRepository : usa
```

## Base de datos

```mermaid
erDiagram
  auth_users["auth.users"] {
    uuid id PK
  }

  cliente {
    int id PK "llave primaria"
    string nombre "nombre completo derivado de nombres y apellidos, por compatibilidad"
    string nombres "nombres de pila, 1 a 3 palabras"
    string apellidos "apellidos, 1 a 2 palabras"
    string telefono UK "índice cliente_telefono_unico_uidx; UNIQUE directa, nombre sin verificar"
    string email UK "índice cliente_email_unico_uidx; restricción cliente_email_unico"
    string direccion
    uuid auth_uid FK "SET NULL"
    string rango
    timestamp created_at
  }

  vehiculo {
    int id PK
    int id_cliente FK "RESTRICT"
    string placa UK "índice vehiculo_placa_unica_uidx; restricción vehiculo_placa_unica"
    string marca
    string modelo
    int anio
    string color
    string foto_url
    timestamp created_at
  }

  cita_mecanica {
    int id PK
    int id_vehiculo FK "RESTRICT"
    date fecha
    time hora
    string descripcion
    string estado "CITA_ESTADOS"
    int duracion_minutos
    timestamp confirmada_en
    timestamp created_at
  }

  servicio_mecanico {
    int id PK
    int id_vehiculo FK "RESTRICT"
    int id_cita FK "SET NULL"
    string descripcion
    numeric mano_obra
    numeric tiempo_trabajo
    date fecha
    timestamp created_at
    timestamp concluido_at
    string concluido_por
  }

  repuesto_insumo {
    int id PK
    string nombre
    string tipo "TIPOS_REPUESTO"
    string marca
    string nro_parte
    string tamano
    string modelo_aplica
    string unidad_medida
    numeric stock_minimo
    numeric precio_compra
    numeric precio_venta
    numeric cantidad_maxima
    timestamp created_at
  }

  consumo {
    int id PK
    int id_servicio FK "CASCADE"
    int id_repuesto FK "RESTRICT"
    numeric cantidad
    numeric precio_unitario
    timestamp created_at
  }

  movimiento_inventario {
    int id PK
    int id_repuesto FK "RESTRICT"
    string tipo "TIPOS_MOVIMIENTO"
    numeric cantidad
    timestamp fecha
    string motivo
    timestamp created_at
  }

  horario_bloqueado {
    int id PK
    date fecha
    time hora_inicio
    time hora_fin
    string motivo
    string tipo "TIPOS_HORARIO_BLOQUEADO"
    int recordatorio_minutos
    timestamp recordatorio_atendido_at
    timestamp created_at
  }

  comentario {
    int id PK
    int id_cliente FK "RESTRICT"
    int calificacion
    string comentario
    timestamp created_at
  }

  auth_users |o--o| cliente : "auth_uid UNIQUE, SET NULL, opcional"
  cliente ||--o{ vehiculo : "id_cliente RESTRICT"
  vehiculo ||--o{ cita_mecanica : "id_vehiculo RESTRICT"
  vehiculo ||--o{ servicio_mecanico : "id_vehiculo RESTRICT"
  cliente ||--o{ comentario : "id_cliente RESTRICT"
  cita_mecanica ||--o{ servicio_mecanico : "id_cita SET NULL"
  servicio_mecanico ||--o{ consumo : "id_servicio CASCADE"
  repuesto_insumo ||--o{ consumo : "id_repuesto RESTRICT"
  repuesto_insumo ||--o{ movimiento_inventario : "id_repuesto RESTRICT"
```

> **Unicidad.** Los índices de expresión `cliente_email_unico_uidx`, `vehiculo_placa_unica_uidx` y `cliente_telefono_unico_uidx` son los árbitros reales: normalizan mayúsculas y espacios. Las restricciones directas correspondientes son `cliente_email_unico` y `vehiculo_placa_unica` (0023); el teléfono también tiene una restricción UNIQUE directa en vivo, pero su nombre exacto no está verificado y no aparece en ninguna migración. 0022 reafirmó los tres índices y revirtió 0015, que permitía compartir teléfonos.

## Componentes

```mermaid
flowchart TB
  Navegador["Navegador"]

  subgraph ViewsLayer["Views/ - Worker estático de assets, no páginas React"]
    Views["Views/"]
  end

  subgraph SrcLayer["src/ - adaptadores del framework"]
    MiddlewareAdapter["src/middleware.ts"]
    Router["src/app/api/**/route.ts"]
  end

  subgraph MiddlewareLayer["Middleware/ y Core/"]
    Middleware["Middleware/middleware.ts"]
    RateLimit["Core/rate-limit.ts"]
    KV["RATE_LIMIT_KV"]
  end

  subgraph MVC["Capas MVC en la raíz de app/"]
    Controllers["Controllers/"]
    Services["Services/"]
    Models["Models/"]
    Core["Core/"]
    Helpers["Helpers/"]
  end

  Supabase["Supabase<br/>Postgres + Auth + Storage"]

  Navegador -->|"HTML/CSS/JS"| Views
  Views -->|"fetch /api/*"| MiddlewareAdapter
  MiddlewareAdapter -->|"reexporta"| Middleware
  Middleware -->|"aplica"| RateLimit
  RateLimit -->|"usa"| KV
  MiddlewareAdapter -->|"despacha"| Router
  Router -->|"reexporta"| Controllers
  Controllers -->|"delega"| Services
  Services -->|"usa"| Models
  Models -->|"PostgREST"| Supabase
  Core -->|"soporte"| Controllers
  Core -->|"soporte"| Services
  Helpers -->|"soporte"| Services
```

## Secuencia: inicio de sesión con sesión única

```mermaid
sequenceDiagram
  participant N as Navegador
  participant A as api-auth-login.controller.ts
  participant AN as getSupabaseAnon
  participant AD as getSupabaseAdmin
  participant D as Dispositivo anterior
  participant M as api-auth-me.controller.ts

  N->>A: POST /api/auth/login
  A->>AN: auth.signInWithPassword con email y password
  AN-->>A: session.access_token
  A->>AD: auth.admin.signOut con token y others
  AD-->>A: sesiones anteriores revocadas
  A-->>N: 200 con JWT y user_role
  D->>M: GET /api/auth/me con JWT revocado
  M-->>D: 401 no autorizado
  D->>D: cierre automático de sesión
```

## Secuencia: reservar cita

```mermaid
sequenceDiagram
  participant V as Views
  participant R as api-mis-citas.controller.ts
  participant O as requireClienteId
  participant CS as CitaService
  participant VR as VehiculoRepository
  participant BR as HorarioBloqueadoRepository
  participant CR as CitaRepository
  participant DB as Supabase

  V->>R: POST /api/mis-citas
  R->>O: requireClienteId con request
  O-->>R: idCliente
  R->>CS: crearParaCliente con idCliente e input
  CS->>VR: obtenerPorId con id_vehiculo
  VR-->>CS: vehículo del cliente
  CS->>CS: crear con input
  CS->>CS: asegurarFranjaLibre valida fecha, hora y duración
  CS->>CR: listarActivasEnRango para fecha y franja
  CR-->>CS: citas activas
  CS->>BR: tieneBloqueoEn para fecha y franja
  BR-->>CS: sin bloqueo
  CS->>CR: crear con CitaMecanicaInsert
  CR->>DB: INSERT en cita_mecanica
  DB-->>CR: CitaMecanicaRow
  CR-->>CS: cita creada
  CS-->>R: cita creada
  R-->>V: 201 con cita
```

## Secuencia: alta de cliente por administrador

```mermaid
sequenceDiagram
  participant N as Navegador
  participant R as api-clientes.controller.ts
  participant G as getUser
  participant P as requireAdmin
  participant CS as ClienteService
  participant CR as ClienteRepository
  participant DB as Supabase

  N->>R: POST /api/clientes
  R->>G: getUser con request
  G-->>R: AuthUser
  R->>P: requireAdmin con user
  P-->>R: rol ADMIN confirmado
  R->>CS: ClienteService.crear con datos y forzar
  CS->>CR: ClienteRepository.crear
  CR->>DB: INSERT en cliente
  DB-->>CR: ClienteRow
  CR-->>CS: cliente creado
  CS-->>R: cliente creado
  R-->>N: 201 con cliente
```

## Secuencia: comentario público

```mermaid
sequenceDiagram
  participant V as Views
  participant R as api-comentarios.controller.ts
  participant CS as ComentarioService
  participant CR as ComentarioRepository
  participant O as requireClienteId
  participant DB as Supabase

  V->>R: GET /api/comentarios
  R->>CS: listarPublicos con paginación
  CS->>CR: ComentarioRepository.listarPublicos
  CR->>DB: SELECT en comentario
  DB-->>CR: filas públicas
  CR-->>CS: página de comentarios
  CS-->>R: página de comentarios
  R-->>V: 200 con comentarios públicos
  V->>R: POST /api/comentarios
  R->>O: requireClienteId con request
  O-->>R: idCliente
  R->>CS: crear con idCliente e input
  CS->>CR: contarCitasAtendidasPorCliente con idCliente
  CR->>DB: SELECT de citas ATENDIDA
  DB-->>CR: cantidad de citas
  CR-->>CS: cantidad de citas
  CS->>CS: CITAS_ATENDIDAS_MINIMAS igual a 2
  CS->>CR: crear con ComentarioInsert
  CR->>DB: INSERT en comentario
  DB-->>CR: ComentarioRow
  CR-->>CS: comentario creado
  CS-->>R: comentario creado
  R-->>V: 201 con comentario
```

## Secuencia: recibo PDF de orden de servicio

```mermaid
sequenceDiagram
  participant N as Navegador
  participant R as api-servicios-id-recibo.controller.ts
  participant G as getUser
  participant P as requireAdmin
  participant L as cargarLogoPng
  participant PDF as ReciboPdfService
  participant SR as ServicioRepository
  participant CR as ClienteRepository

  N->>R: GET /api/servicios/[id]/recibo
  R->>G: getUser con request
  G-->>R: AuthUser
  R->>P: requireAdmin con user
  P-->>R: rol ADMIN confirmado
  R->>L: cargarLogoPng con request.url
  L-->>R: bytes del logo
  R->>PDF: generarPdfServicio con id y logoPng
  PDF->>SR: obtenerConDetalles con id
  SR-->>PDF: servicio, vehículo y consumos
  PDF->>CR: obtenerPorId con id_cliente del vehículo
  CR-->>PDF: cliente
  PDF-->>R: bytes del PDF
  R-->>N: 200 application/pdf
```
