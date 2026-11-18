/**
 * `repuesto_insumo` table - the parts/consumables catalogue.
 */
import type { TipoRepuesto } from "./api";

/** Full row as returned by the database. */
export interface RepuestoInsumo {
  id: number;
  nombre: string;
  tipo: TipoRepuesto;
  marca: string | null;
  unidad_medida: string | null;
  stock_minimo: number;
  precio_compra: number;
  precio_venta: number;
  /** Maximum quantity per service order. `null` = no limit. */
  cantidad_maxima: number | null;
  created_at: string;
}

/** Payload accepted when creating a catalogue item. */
export interface RepuestoInsumoCreate {
  nombre: string;
  tipo: TipoRepuesto;
  marca?: string | null;
  unidad_medida?: string | null;
  stock_minimo?: number;
  precio_compra?: number;
  precio_venta?: number;
  cantidad_maxima?: number | null;
}

/** Payload accepted when updating a catalogue item. */
export type RepuestoInsumoUpdate = Partial<RepuestoInsumoCreate>;