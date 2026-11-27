/** Thin stock reads; balance maths and the reorder flag stay in the service. */
import type { RepuestosConLedger } from "@/inventario/domain/entities/repuesto-inventario";
import type { LecturaInventarioPort } from "@/inventario/domain/ports/repuesto-inventario";

export class ConsultarStock {
  constructor(private readonly inventario: LecturaInventarioPort) {}

  deRepuesto(idRepuesto: number): Promise<number> {
    return this.inventario.stockDeRepuesto(idRepuesto);
  }

  catalogoConLedger(): Promise<RepuestosConLedger> {
    return this.inventario.listarRepuestosConStock();
  }
}
