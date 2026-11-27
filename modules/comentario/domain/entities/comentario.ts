/** Structural review types mirroring persisted rows, without Supabase imports. */
import type { Paginado, RangoPaginado } from "@/cliente/domain/entities/cliente";
export type { Paginado, RangoPaginado };
export interface ComentarioRow { id: number; id_cliente: number; calificacion: number; comentario: string; created_at: string; }
export interface ComentarioFila extends ComentarioRow { nombre_cliente: string | null; }
export interface ComentarioInsert { id?: number; id_cliente: number; calificacion: number; comentario: string; created_at?: string; }
export interface FiltroComentarios { rango?: RangoPaginado; }
