-- =============================================================================
-- 0004 — DETALLE DE REPUESTOS E INSUMOS
--    Pedido del usuario: "cada producto comprado deberá estar muy bien
--    detallado porque hay un sin fin de tipos, para distintas marcas, tamaños
--    o modelos". Se agregan tres columnas opcionales de detalle al catálogo:
--      nro_parte      -> código del fabricante (ej. KF-1048)
--      tamano         -> talla / medida (ej. 13 pulg, 5W-30, 1 L)
--      modelo_aplica  -> modelos de vehículo donde aplica (ej. "Toyota Corolla 2014-2019")
--    Todas son opcionales: un repuesto genérico (ej. "cinta aislante") sigue
--    siendo válido sin detalle.
-- =============================================================================

ALTER TABLE repuesto_insumo
  ADD COLUMN IF NOT EXISTS nro_parte     TEXT,
  ADD COLUMN IF NOT EXISTS tamano        TEXT,
  ADD COLUMN IF NOT EXISTS modelo_aplica TEXT;

COMMENT ON COLUMN repuesto_insumo.nro_parte IS
  'Codigo de parte / referencia del fabricante (opcional).';
COMMENT ON COLUMN repuesto_insumo.tamano IS
  'Talla o medida del item (opcional), ej. "13 pulg", "5W-30", "1 L".';
COMMENT ON COLUMN repuesto_insumo.modelo_aplica IS
  'Modelos de vehiculo donde aplica el item (opcional), ej. "Toyota Corolla 2014-2019".';