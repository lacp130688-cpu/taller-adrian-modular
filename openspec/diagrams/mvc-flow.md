# Flujo de solicitudes

Este documento describe el flujo vigente de una solicitud `/api/*` en la arquitectura modular.

## Flujo

```mermaid
sequenceDiagram
  participant B as Navegador/Cliente
  participant R as app/api/**/route.ts
  participant C as Controller (módulo)
  participant U as Caso de uso (application)
  participant P as Puerto (domain)
  participant A as Repositorio/Adaptador (infrastructure)
  participant DB as Supabase

  B->>R: HTTP /api/*
  R->>C: reexporta handler
  C->>C: parsea request, auth, validación de entrada
  C->>U: ejecuta caso de uso
  U->>P: llama puerto
  P->>A: implementación concreta
  A->>DB: consulta/mutación
  DB-->>A: datos/error
  A-->>U: resultado de dominio/aplicación
  U-->>C: resultado
  C-->>B: JSON { success, data/error, message? }
```

## Reglas del flujo

- `app/api/**/route.ts` no contiene lógica de negocio; son adaptadores finos.
- Los controladores viven en `modules/<modulo>/interfaces/http/controllers/`.
- Los casos de uso viven en `modules/<modulo>/application/use-cases/`.
- Los puertos viven en `modules/<modulo>/domain/ports/`.
- Los repositorios/adaptadores viven en `modules/<modulo>/infrastructure/`.
- Los errores se normalizan con el manejo compartido en `infrastructure/core/errors/` e `interfaces/http/errors/`.

## Referencias

- `../../ARCHITECTURE.md`
- `architecture.md`
- `../api/endpoints.md`