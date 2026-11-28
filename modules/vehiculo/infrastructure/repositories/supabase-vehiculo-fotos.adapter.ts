/** Forwards photo operations to Storage; path and bucket rules stay there. */
import type { SubidaFoto } from "@/vehiculo/domain/entities/vehiculo";
import type { AlmacenamientoFotosPort } from "@/vehiculo/domain/ports/vehiculo";
import { StorageRepository } from "@/infrastructure/persistence/storage.repository";

export class SupabaseAlmacenamientoFotos implements AlmacenamientoFotosPort {
  constructor(private readonly delegate: AlmacenamientoFotosPort = new StorageRepository()) {}

  subirFotoVehiculo(
    vehiculoId: number,
    buffer: Buffer,
    contentType: string
  ): Promise<SubidaFoto> {
    return this.delegate.subirFotoVehiculo(vehiculoId, buffer, contentType);
  }

  eliminarFoto(path: string): Promise<void> {
    return this.delegate.eliminarFoto(path);
  }

  obtenerFotoPublica(path: string): Promise<Buffer> {
    return this.delegate.obtenerFotoPublica(path);
  }
}
