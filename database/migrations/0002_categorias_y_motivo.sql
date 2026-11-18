-- Categorías del catálogo: taxonomía por sistema del vehículo (aprobada por el dueño).
-- La base está vacía, por lo que reemplazar el CHECK es limpio.
ALTER TABLE repuesto_insumo DROP CONSTRAINT IF EXISTS repuesto_insumo_tipo_check;
ALTER TABLE repuesto_insumo
  ADD CONSTRAINT repuesto_insumo_tipo_check
  CHECK (tipo IN ('FRENOS','MOTOR','SUSPENSION_DIRECCION','TRANSMISION','ELECTRICO_ILUMINACION','FILTROS','ACEITES_LUBRICANTES','REFRIGERACION','CARROCERIA','INSUMOS','OTROS'));

-- Motivo opcional en el libro mayor: permite rastrear movimientos compensatorios
-- generados por el sistema (reversión de consumo, ajuste de cantidad, cambio de repuesto).
ALTER TABLE movimiento_inventario ADD COLUMN IF NOT EXISTS motivo TEXT;
