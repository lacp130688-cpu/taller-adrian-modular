/** Shared full vehicle/appointment rows for the work-order service tests. */
import type { CitaFila } from "@/cita/domain/entities/cita";
import type { VehiculoFila } from "@/vehiculo/domain/entities/vehiculo";
const CREADO = "2026-05-01T00:00:00Z";
export function vehiculoRow(over: Partial<VehiculoFila> = {}): VehiculoFila {
  return { id: 1, id_cliente: 1, placa: "ABC-123", marca: null, modelo: null, anio: null, color: null, foto_url: null, created_at: CREADO, ...over };
}
export function citaRow(over: Partial<CitaFila> = {}): CitaFila {
  return { id: 5, id_vehiculo: 1, fecha: null, hora: null, descripcion: null, estado: "PROGRAMADA", duracion_minutos: 30, confirmada_en: null, created_at: CREADO, ...over };
}