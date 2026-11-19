-- Diagnóstico de uniformidad: vehículos, citas, servicios, consumos (READ-ONLY)
-- Ejecutar en Supabase SQL Editor contra el MISMO proyecto que usa la API.
-- Reemplazar valores marcados si se investiga otro caso.

-- Caso reportado: vehículo 5318ERI (id 2, cliente 1)
-- 1) Vehículos por placa/ID (detectar duplicados/canónico)
SELECT id, id_cliente, placa, marca, modelo, anio, color, foto_url, created_at
FROM vehiculo
WHERE id = 2 OR upper(replace(coalesce(placa,''), ' ', '')) = upper(replace('5318ERI',' ',''))
ORDER BY id;

-- 2) Cliente dueño (nombre compuesto desde nombres + apellidos)
SELECT id, btrim(coalesce(nombres,'') || ' ' || coalesce(apellidos,'')) AS nombre, nombres, apellidos, telefono, email, auth_uid
FROM cliente
WHERE id IN (SELECT id_cliente FROM vehiculo WHERE id = 2 OR upper(replace(coalesce(placa,''),' ','') ) = '5318ERI');

-- 3) Citas del vehículo canónico
SELECT id, id_vehiculo, fecha, hora, estado, descripcion, duracion_minutos, created_at
FROM cita_mecanica
WHERE id_vehiculo = 2
ORDER BY fecha DESC NULLS LAST, hora DESC NULLS LAST, id DESC;

-- 4) Servicios del vehículo canónico
SELECT id, id_vehiculo, id_cita, fecha, descripcion, mano_obra, tiempo_trabajo, concluido_at, concluido_por, created_at
FROM servicio_mecanico
WHERE id_vehiculo = 2
ORDER BY fecha DESC NULLS LAST, id DESC;

-- 5) Consumos/insumos de esos servicios
SELECT c.*, ri.nombre AS repuesto_nombre, ri.nro_parte, ri.marca, ri.precio_venta
FROM consumo c
LEFT JOIN repuesto_insumo ri ON ri.id = c.id_repuesto
WHERE c.id_servicio IN (SELECT id FROM servicio_mecanico WHERE id_vehiculo = 2)
ORDER BY c.id_servicio, c.id;

-- 6) Posibles duplicados de vehículo por placa normalizada
SELECT upper(replace(coalesce(placa,''),' ','') ) AS placa_norm, count(*) AS n, array_agg(id ORDER BY id) AS ids, array_agg(id_cliente ORDER BY id) AS clientes
FROM vehiculo
GROUP BY 1
HAVING count(*) > 1
ORDER BY n DESC;

-- 7) Citas/servicios huérfanos o con vehículo inexistente (integridad lógica)
SELECT 'cita_mecanica' AS tabla, c.id, c.id_vehiculo
FROM cita_mecanico c LEFT JOIN vehiculo v ON v.id = c.id_vehiculo
WHERE v.id IS NULL
UNION ALL
SELECT 'servicio_mecanico', s.id, s.id_vehiculo
FROM servicio_mecanico s LEFT JOIN vehiculo v ON v.id = s.id_vehiculo
WHERE v.id IS NULL;

-- 8) Formatos de fecha sospechosos (texto) - ajustar según tipo real de columna
-- Si fecha es DATE, estos checks no aplican igual; sirven para detectar NULLs/valores inesperados en vistas/exportaciones.
SELECT 'cita_mecanica' AS tabla, id, id_vehiculo, fecha::text AS fecha_text, hora::text AS hora_text
FROM cita_mecanica
WHERE id_vehiculo = 2
UNION ALL
SELECT 'servicio_mecanico', id, id_vehiculo, fecha::text, NULL
FROM servicio_mecanico
WHERE id_vehiculo = 2;

-- 9) Servicio vinculado a cita: coherencia vehículo/fecha (informativo)
SELECT s.id AS servicio_id, s.id_vehiculo AS servicio_vehiculo, s.id_cita, c.id_vehiculo AS cita_vehiculo, s.fecha AS servicio_fecha, c.fecha AS cita_fecha
FROM servicio_mecanico s
LEFT JOIN cita_mecanica c ON c.id = s.id_cita
WHERE s.id_vehiculo = 2 OR c.id_vehiculo = 2;