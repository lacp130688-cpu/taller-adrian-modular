-- Uniformidad de vehículos e historial (citas, servicios, consumos)
-- ==============================================================
-- USO: Ejecutar en Supabase SQL Editor contra el MISMO proyecto que usa la API.
-- Este script es SEGURO por defecto: solo ejecuta DIAGNÓSTICOS (SELECT).
-- Las correcciones están COMENTADAS y deben revisarse una por una.
--
-- REGLAS DE SEGURIDAD
-- - Hacer respaldo lógico/export antes de aplicar UPDATE/DELETE.
-- - Ejecutar primero TODOS los diagnósticos y revisar resultados.
-- - Aplicar solo bloques confirmados, idealmente en transacción y con SELECT de verificación antes/después.
-- - NO ejecutar correcciones a ciegas: ajustar IDs/casos reales.
-- - Evitar cambios destructivos; preferir reasociar al registro canónico.

-- =========================
-- A) DIAGNÓSTICOS (READ-ONLY)
-- =========================

-- A1. Duplicados por placa normalizada (causa común de historial "perdido")
SELECT
  upper(replace(coalesce(placa,''), ' ', '')) AS placa_norm,
  count(*) AS n,
  array_agg(id ORDER BY id) AS ids,
  array_agg(id_cliente ORDER BY id) AS clientes,
  array_agg(placa ORDER BY id) AS placas_originales
FROM vehiculo
GROUP BY 1
HAVING count(*) > 1
ORDER BY n DESC, placa_norm;

-- A2. Huérfanos: citas/servicios con vehículo inexistente
SELECT 'cita_mecanica' AS tabla, c.id, c.id_vehiculo, c.fecha, c.estado
FROM cita_mecanica c
LEFT JOIN vehiculo v ON v.id = c.id_vehiculo
WHERE v.id IS NULL
UNION ALL
SELECT 'servicio_mecanico', s.id, s.id_vehiculo, s.fecha, NULL
FROM servicio_mecanico s
LEFT JOIN vehiculo v ON v.id = s.id_vehiculo
WHERE v.id IS NULL
ORDER BY tabla, id;

-- A3. Servicio vinculado a cita pero con vehículo distinto (inconsistencia histórica)
SELECT
  s.id AS servicio_id,
  s.id_vehiculo AS servicio_vehiculo,
  s.id_cita,
  c.id_vehiculo AS cita_vehiculo,
  s.fecha AS servicio_fecha,
  c.fecha AS cita_fecha,
  c.estado AS cita_estado
FROM servicio_mecanico s
JOIN cita_mecanica c ON c.id = s.id_cita
WHERE s.id_vehiculo <> c.id_vehiculo
ORDER BY s.id DESC;

-- A4. Consumos huérfanos (servicio o repuesto inexistente)
SELECT c.id, c.id_servicio, c.id_repuesto, c.cantidad, c.precio_unitario,
       CASE WHEN s.id IS NULL THEN 'SERVICIO_INEXISTENTE' ELSE 'OK' END AS servicio_ref,
       CASE WHEN r.id IS NULL THEN 'REPUESTO_INEXISTENTE' ELSE 'OK' END AS repuesto_ref
FROM consumo c
LEFT JOIN servicio_mecanico s ON s.id = c.id_servicio
LEFT JOIN repuesto_insumo r ON r.id = c.id_repuesto
WHERE s.id IS NULL OR r.id IS NULL
ORDER BY c.id DESC;

-- A5. Fechas nulas en registros operativos (informativo)
SELECT 'cita_mecanica' AS tabla, id, id_vehiculo, fecha::text, hora::text
FROM cita_mecanica
WHERE fecha IS NULL OR hora IS NULL
UNION ALL
SELECT 'servicio_mecanico', id, id_vehiculo, fecha::text, NULL
FROM servicio_mecanico
WHERE fecha IS NULL
ORDER BY tabla, id;

-- A6. Caso puntual (ajustar ID/placa si aplica)
SELECT id, id_cliente, placa, marca, modelo, anio, color, foto_url
FROM vehiculo
WHERE id = 2 OR upper(replace(coalesce(placa,''), ' ', '')) = '5318ERI'
ORDER BY id;

SELECT id, id_vehiculo, fecha, hora, estado, duracion_minutos
FROM cita_mecanica
WHERE id_vehiculo = 2
ORDER BY fecha DESC NULLS LAST, id DESC;

SELECT id, id_vehiculo, id_cita, fecha, mano_obra, tiempo_trabajo, concluido_at
FROM servicio_mecanico
WHERE id_vehiculo = 2
ORDER BY fecha DESC NULLS LAST, id DESC;

-- =========================
-- B) CORRECCIONES (COMENTADAS - REVISAR ANTES DE EJECUTAR)
-- =========================

-- B1. Duplicado de vehículo por placa: ELEGIR CANÓNICO Y REASOCIAR
-- 1) Ver duplicados con A1.
-- 2) Elegir id_canónico (el correcto) e id_duplicado (a retirar).
-- 3) Verificar qué historial tiene cada uno:
--    SELECT 'cita' t, count(*) n FROM cita_mecanica WHERE id_vehiculo IN (:id_canonico,:id_duplicado) GROUP BY 1
--    UNION ALL SELECT 'servicio', count(*) FROM servicio_mecanico WHERE id_vehiculo IN (:id_canonico,:id_duplicado);
-- 4) Solo si confirmás, reasociar (ejemplo):
-- BEGIN;
-- UPDATE cita_mecanica    SET id_vehiculo = :id_canonico WHERE id_vehiculo = :id_duplicado;
-- UPDATE servicio_mecanico SET id_vehiculo = :id_canonico WHERE id_vehiculo = :id_duplicado;
-- -- Verificar que el duplicado quedó sin referencias antes de borrarlo:
-- SELECT count(*) FROM cita_mecanica WHERE id_vehiculo = :id_duplicado;
-- SELECT count(*) FROM servicio_mecanico WHERE id_vehiculo = :id_duplicado;
-- -- Si ambas son 0 y confirmás que es duplicado real: DELETE FROM vehiculo WHERE id = :id_duplicado;
-- COMMIT;

-- B2. Servicio-cita con vehículo distinto (A3): corregir solo si confirmás la relación correcta
-- Revisar caso por caso: normalmente el servicio debe heredar id_vehiculo de su cita vinculada,
-- o desvincular id_cita si la vinculación es errónea. NO aplicar en lote sin revisión.
-- Ejemplo (caso confirmado): UPDATE servicio_mecanico SET id_vehiculo = (SELECT id_vehiculo FROM cita_mecanica WHERE id = servicio_mecanico.id_cita) WHERE id = :servicio_id AND id_cita IS NOT NULL;

-- B3. Normalización de placa (espacios/caso) - solo presentación, sin cambiar identidad
-- 0009 ya protege unicidad normalizada. Si hay placas con espacios raros, revisar:
-- SELECT id, placa, upper(regexp_replace(trim(placa), '\s+', ' ', 'g')) AS placa_normalizada
-- FROM vehiculo WHERE placa <> upper(regexp_replace(trim(placa), '\s+', ' ', 'g')) OR placa <> trim(placa);
-- Aplicar solo si no crea conflicto de unicidad:
-- UPDATE vehiculo SET placa = upper(regexp_replace(trim(placa), '\s+', ' ', 'g')) WHERE id = :id;

-- =========================
-- C) PREVENCIÓN FUTURA (revisar estado actual antes de aplicar)
-- =========================
-- Ya existen/actúan (según migraciones/código): unicidad de placa normalizada (0009),
-- validaciones de fecha/hora reales en backend, consistencia servicio-cita-vehículo en ServicioService.
-- Antes de agregar constraints nuevos, confirmar con A1-A4 que no hay datos que los violen.
-- Cualquier CREATE INDEX/CONSTRAINT nuevo debe probarse primero en entorno seguro.
