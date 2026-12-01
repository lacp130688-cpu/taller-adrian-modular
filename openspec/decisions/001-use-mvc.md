# ADR 001: Usar capas MVC con adaptadores de rutas de Next.js

**Estado:** Sustituido por ADR 002 (`002-modular-monolith.md`).

## Resumen

Este ADR documentó una primera reestructuración hacia capas MVC con adaptadores `app/api/**/route.ts`. **Ya no representa la arquitectura vigente.** La arquitectura actual es un **monolito modular por funcionalidades (Vertical Slice)** con Shared Kernel, descrito en ADR 002 y ADR 003.

## Contexto histórico (resumen)

- La API funcionaba sobre Next.js 14 con manejadores en rutas de App Router.
- Se propuso una disposición MVC para separar controladores, modelos, servicios y utilidades.
- La decisión conservó los adaptadores `route.ts` para no romper URLs.

## Estado actual

Consulta estos documentos para la arquitectura vigente:

- `ARCHITECTURE.md` (raíz del proyecto)
- `openspec/decisions/002-modular-monolith.md`
- `openspec/decisions/003-repository-and-selective-hexagonal.md`
- `openspec/diagrams/architecture.md`
- `openspec/diagrams/deployment.md`

## Nota

Este archivo se mantiene como registro histórico en español. No lo uses como referencia para la estructura actual del código.