/**
 * js/historial.js — "Historial de mis vehículos" (mis-citas.html).
 * Carga DESPUÉS de js/mis-citas.js.
 *
 * Endpoint (CLIENTE, Bearer):
 *   GET /api/mis-vehiculos?limit&offset
 *   GET /api/mis-vehiculos/[id]/historial -> { vehiculo, citas[], servicios[], consumos[] }
 *
 * Requisitos:
 * - Historial por vehículo, muy detallado.
 * - Separado en dos bloques por tipo: citas y servicios (más reciente primero).
 * - Normalización visual completa con fallbacks para datos históricos no uniformes.
 */
(function () {
    'use strict';

    if (typeof guardPagina === 'undefined' || !guardPagina(['CLIENTE'])) return;
    if (typeof API === 'undefined' || typeof CitasUtils === 'undefined') return;

    var selector = document.getElementById('historial-selector');
    var contenedor = document.getElementById('historial-contenedor');
    if (!contenedor) return;

    var estado = {
        vehiculos: [],
        seleccionado: null,
        historiales: {},
        errorVehiculos: null
    };

    var esc = CitasUtils.escapar;
    var ND = '—';

    function normalizarHistorial(payload) {
        if (!payload || typeof payload !== 'object') return { vehiculo: {}, citas: [], servicios: [], consumos: [] };
        var data = payload;
        if (payload.data && typeof payload.data === 'object' && (payload.data.vehiculo || payload.data.historial || payload.data.citas || payload.data.servicios)) {
            data = payload.data;
        }
        // Flat shape (local/backend esperado): { vehiculo, citas, servicios, consumos }
        if (Array.isArray(data.citas) || Array.isArray(data.servicios) || (data.vehiculo && !Array.isArray(data.historial))) {
            return {
                vehiculo: data.vehiculo || {},
                citas: Array.isArray(data.citas) ? data.citas : [],
                servicios: Array.isArray(data.servicios) ? data.servicios : [],
                consumos: Array.isArray(data.consumos) ? data.consumos : []
            };
        }
        // Live/grouped shape: { vehiculo, historial: [ { cita, servicios: [ { servicio, consumos } ] } ] }
        if (Array.isArray(data.historial)) {
            var citas = [];
            var servicios = [];
            var consumos = [];
            var citaVistas = {};
            data.historial.forEach(function (item) {
                if (!item) return;
                var cita = item.cita || null;
                if (cita && cita.id != null && !citaVistas[String(cita.id)]) {
                    citaVistas[String(cita.id)] = true;
                    citas.push(cita);
                }
                var servs = Array.isArray(item.servicios) ? item.servicios : [];
                servs.forEach(function (sitem) {
                    if (!sitem) return;
                    var servicio = sitem.servicio && typeof sitem.servicio === 'object' ? sitem.servicio : sitem;
                    if (servicio && typeof servicio === 'object' && (servicio.id != null || servicio.id_vehiculo != null || servicio.fecha || servicio.descripcion)) {
                        servicios.push(servicio);
                    }
                    var cons = Array.isArray(sitem.consumos) ? sitem.consumos : [];
                    cons.forEach(function (c) {
                        if (c && typeof c === 'object') consumos.push(c);
                    });
                });
            });
            return { vehiculo: data.vehiculo || {}, citas: citas, servicios: servicios, consumos: consumos };
        }
        return {
            vehiculo: data.vehiculo || {},
            citas: Array.isArray(data.citas) ? data.citas : [],
            servicios: Array.isArray(data.servicios) ? data.servicios : [],
            consumos: Array.isArray(data.consumos) ? data.consumos : []
        };
    }

    function unwrap(payload) { return normalizarHistorial(payload); }

    function num(valor) {
        var n = Number(valor);
        return isFinite(n) ? n : 0;
    }

    function moneda(valor) {
        return 'Bs ' + num(valor).toFixed(2);
    }

    function texto(valor, fallback) {
        if (valor == null) return fallback == null ? ND : fallback;
        var s = String(valor).trim();
        return s ? s : (fallback == null ? ND : fallback);
    }

    function isoFecha(valor) {
        if (!valor) return '';
        var s = String(valor);
        var m = s.match(/^(\d{4}-\d{2}-\d{2})/);
        if (m) return m[1];
        var d = new Date(s);
        if (isNaN(d.getTime())) return '';
        var p = function (n) { return String(n).padStart(2, '0'); };
        return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    }

    function fechaLegible(valor) {
        if (!valor) return 'Sin fecha registrada';
        var f = CitasUtils.fechaLegible(valor);
        return f ? f : texto(valor, 'Sin fecha registrada');
    }

    function horaLegible(valor) {
        if (!valor) return 'Sin hora';
        return CitasUtils.aHoraLegible(valor) || texto(valor, 'Sin hora');
    }

    function duracionLegible(valor) {
        if (valor == null || valor === '') return ND;
        return CitasUtils.duracionLegible(valor) || (num(valor) ? (num(valor) + ' min') : ND);
    }

    function horasTrabajoLegible(valor) {
        var n = num(valor);
        if (!n) return 'No registrado';
        return CitasUtils.horasLegible(valor) || (n + ' h');
    }

    function fechaHoraCorta(valor) {
        if (!valor) return ND;
        var d = new Date(valor);
        if (isNaN(d.getTime())) return texto(valor, ND);
        var pad = function (n) { return String(n).padStart(2, '0'); };
        return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() +
            ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    }

    function estadoConcluida(s) {
        if (s && s.concluido_at) {
            return '<span class="badge bg-success">Concluida</span>' +
                ' <small class="text-muted">Concluida el ' + esc(fechaHoraCorta(s.concluido_at)) + '</small>';
        }
        var mo = num(s && s.mano_obra);
        var tt = num(s && s.tiempo_trabajo);
        if (mo > 0 || tt > 0) return '<span class="badge bg-primary">Atendida / con trabajo registrado</span>';
        return '<span class="badge bg-warning text-dark">Pendiente / sin cierre registrado</span>';
    }

    function detalleRepuesto(c) {
        var partes = [];
        if (c.repuesto_nro_parte) partes.push('Nro. parte: ' + texto(c.repuesto_nro_parte));
        if (c.repuesto_marca) partes.push('Marca repuesto: ' + texto(c.repuesto_marca));
        var caracteristicas = c.repuesto_modelo_aplica || c.repuesto_tamano;
        if (caracteristicas) partes.push('Características/modelo aplica: ' + texto(caracteristicas));
        if (c.repuesto_tamano && c.repuesto_modelo_aplica && c.repuesto_tamano !== c.repuesto_modelo_aplica) {
            partes.push('Tamaño/medida: ' + texto(c.repuesto_tamano));
        }
        if (c.repuesto_unidad_medida) partes.push('Unidad de medida: ' + texto(c.repuesto_unidad_medida));
        if (c.id_repuesto != null) partes.push('ID repuesto: #' + c.id_repuesto);
        return partes.length ? '<div class="small text-muted mt-1">' + esc(partes.join(' · ')) + '</div>' : '';
    }

    function tablaInsumos(insumos) {
        if (!insumos || !insumos.length) {
            return '<p class="historial-vacio mb-0">No se registraron insumos o repuestos para este servicio.</p>';
        }
        var filas = '';
        var totalInsumos = 0;
        insumos.forEach(function (c, i) {
            var cantidad = num(c.cantidad);
            var precio = num(c.precio_unitario);
            var subtotal = cantidad * precio;
            totalInsumos += subtotal;
            var nombre = texto(c.repuesto_nombre, '') || ('Insumo #' + texto(c.id_repuesto, '?'));
            filas += '<tr>' +
                '<td class="text-muted">' + (i + 1) + '</td>' +
                '<td><div><strong>' + esc(nombre) + '</strong></div>' + detalleRepuesto(c) + '</td>' +
                '<td class="text-nowrap">' + esc(cantidad ? String(cantidad) : ND) + '</td>' +
                '<td class="text-nowrap">' + moneda(precio) + '</td>' +
                '<td class="text-nowrap text-end"><strong>' + moneda(subtotal) + '</strong></td>' +
                '</tr>';
        });
        filas += '<tr class="table-light"><td colspan="4" class="text-end"><strong>Total insumos/repuestos</strong></td>' +
            '<td class="text-end"><strong>' + moneda(totalInsumos) + '</strong></td></tr>';
        return '<div class="table-responsive"><table class="table table-sm align-middle mb-0 historial-tabla">' +
            '<thead><tr><th>#</th><th>Insumo / repuesto (detalle)</th><th>Cantidad</th><th>Precio unitario</th><th class="text-end">Subtotal</th></tr></thead>' +
            '<tbody>' + filas + '</tbody></table></div>';
    }

    function tarjetaServicio(s, consumos, citasPorId) {
        var insumos = (consumos || []).filter(function (c) { return String(c.id_servicio) === String(s.id); });
        var manoObra = num(s.mano_obra);
        var totalInsumos = 0;
        insumos.forEach(function (c) { totalInsumos += num(c.cantidad) * num(c.precio_unitario); });
        var totalServicio = manoObra + totalInsumos;
        var cita = s.id_cita != null ? citasPorId[String(s.id_cita)] : null;

        var detalles = [];
        detalles.push(['ID servicio', s.id != null ? '#' + s.id : ND]);
        detalles.push(['Fecha', fechaLegible(s.fecha)]);
        detalles.push(['Vehículo (ID)', s.id_vehiculo != null ? '#' + s.id_vehiculo : ND]);
        detalles.push(['Cita vinculada', s.id_cita != null ? ('#' + s.id_cita + (cita ? (' · ' + fechaLegible(cita.fecha) + ' ' + horaLegible(cita.hora) + ' · ' + texto(cita.estado, 'sin estado')) : '')) : 'No vinculada']);
        detalles.push(['Tiempo de trabajo', horasTrabajoLegible(s.tiempo_trabajo)]);
        detalles.push(['Tiempo (minutos)', s.tiempo_trabajo != null ? (num(s.tiempo_trabajo) * 60 ? (Math.round(num(s.tiempo_trabajo) * 60) + ' min') : ND) : ND]);
        detalles.push(['Mano de obra', moneda(manoObra)]);
        detalles.push(['Costo insumos/repuestos', moneda(totalInsumos)]);
        detalles.push(['Costo total del servicio', moneda(totalServicio)]);

        var dl = '<div class="row g-2 small mb-3">';
        detalles.forEach(function (d) {
            dl += '<div class="col-md-6 col-lg-4"><div class="border rounded p-2 h-100"><div class="text-muted">' + esc(d[0]) + '</div><div><strong>' + esc(d[1]) + '</strong></div></div></div>';
        });
        dl += '</div>';

        return '<article class="historial-servicio border rounded p-3 mb-3 bg-white">' +
            '<div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">' +
                '<div><h6 class="mb-1"><i class="fa fa-wrench text-primary me-2"></i>Servicio / reparación / revisión</h6>' +
                '<div>' + estadoConcluida(s) + '</div></div>' +
                '<div class="text-end"><div class="small text-muted">Costo total del servicio</div>' +
                '<div class="fs-5"><strong class="historial-total">' + moneda(totalServicio) + '</strong></div></div>' +
            '</div>' +
            '<div class="mb-2"><strong>Descripción del trabajo:</strong><div class="mt-1">' + esc(texto(s.descripcion, 'Sin descripción registrada')) + '</div></div>' +
            dl +
            '<div><strong class="d-block mb-2">Repuestos e insumos usados (detalle completo)</strong>' + tablaInsumos(insumos) + '</div>' +
            '</article>';
    }

    function tarjetaCita(c, serviciosPorCita) {
        var vinculados = serviciosPorCita[String(c.id)] || [];
        var vinc = vinculados.length ? ('Servicios vinculados: #' + vinculados.map(function (s) { return s.id; }).join(', #')) : 'Sin servicio vinculado registrado';
        return '<article class="border rounded p-3 mb-3 bg-light">' +
            '<div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">' +
                '<div><h6 class="mb-1"><i class="fa fa-calendar-check text-primary me-2"></i>Cita</h6></div>' +
                '<div class="text-nowrap">' + CitasUtils.badgeEstado(c.estado) + '</div>' +
            '</div>' +
            '<div class="row g-2 small">' +
                infoBox('ID cita', c.id != null ? '#' + c.id : ND) +
                infoBox('Fecha', fechaLegible(c.fecha)) +
                infoBox('Hora', horaLegible(c.hora)) +
                infoBox('Duración estimada', duracionLegible(c.duracion_minutos)) +
                infoBox('Estado', texto(c.estado, ND)) +
                infoBox('Vinculación', vinc) +
            '</div>' +
            '<div class="mt-2"><strong>Motivo / descripción:</strong><div>' + esc(texto(c.descripcion, 'Sin descripción registrada')) + '</div></div>' +
            '</article>';
    }

    function infoBox(label, value) {
        return '<div class="col-md-6 col-lg-4"><div class="border rounded p-2 h-100 bg-white"><div class="text-muted">' + esc(label) + '</div><div><strong>' + esc(value) + '</strong></div></div></div>';
    }

    /**
     * Orden del historial: más reciente primero.
     *
     * Se compara primero la fecha ISO y después la hora, porque dos registros
     * pueden compartir día. Los registros SIN fecha van al final: no se sabe
     * cuándo ocurrieron, así que no pueden encabezar la lista.
     */
    function ordenHistorial(a, b) {
        var fa = isoFecha(a && a.fecha), fb = isoFecha(b && b.fecha);
        if (fa !== fb) return fa < fb ? 1 : -1;
        var ha = String((a && a.hora) || ''), hb = String((b && b.hora) || '');
        if (ha !== hb) return ha < hb ? 1 : -1;
        return num(b && b.id) - num(a && a.id);
    }

    /**
     * Acordeón del historial: cada bloque ("Citas", "Servicios") se abre y se
     * cierra con su botón. Delega en #historial-contenedor porque su innerHTML
     * se reemplaza en cada cambio de vehículo.
     */
    var secuenciaHistorial = 0;

    function alternarSeccion(btn) {
        var panel = document.getElementById(btn.getAttribute('data-hist-toggle'));
        if (!panel) return;
        var abierto = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', abierto ? 'false' : 'true');
        panel.hidden = abierto;
        var icono = btn.querySelector('.fa-chevron-down, .fa-chevron-up');
        if (icono) {
            icono.classList.toggle('fa-chevron-down', abierto);
            icono.classList.toggle('fa-chevron-up', !abierto);
        }
    }

    /** Botón de bloque del historial (con su contador) y panel colapsable. */
    function seccionHistorial(icono, titulo, cantidad, cuerpo, vacio) {
        var id = 'hist-sec-' + (++secuenciaHistorial);
        return '<section class="mb-4">' +
            '<button type="button" class="btn btn-outline-primary w-100 d-flex justify-content-between align-items-center text-start" data-hist-toggle="' + id + '" aria-expanded="false" aria-controls="' + id + '">' +
                '<span><i class="fa ' + icono + ' me-2"></i>' + esc(titulo) + '</span>' +
                '<span class="d-flex align-items-center gap-2"><span class="badge bg-secondary">' + cantidad + '</span><i class="fa fa-chevron-down"></i></span>' +
            '</button>' +
            '<div id="' + id + '" class="mt-3" hidden>' + (cantidad ? cuerpo : '<p class="historial-vacio mb-0">' + esc(vacio) + '</p>') + '</div>' +
            '</section>';
    }

    function cargarVehiculos() {
        estado.errorVehiculos = null;
        return CitasUtils.getVehiculos({ limit: 100, offset: 0 })
            .then(function (res) { estado.vehiculos = (res && res.lista) || []; })
            .catch(function (err) {
                estado.vehiculos = [];
                estado.errorVehiculos = (err && err.message) || 'No pudimos cargar tus vehículos.';
            });
    }

    function cargarHistorial(id) {
        if (estado.historiales[id]) {
            renderHistorial(estado.historiales[id]);
            return Promise.resolve();
        }
        contenedor.innerHTML =
            '<div class="text-center text-muted py-5">' +
            '<div class="spinner-border text-primary" role="status"></div>' +
            '<p class="mt-3 mb-0">Cargando el historial detallado del vehículo...</p></div>';

        return API.get('/api/mis-vehiculos/' + encodeURIComponent(id) + '/historial', { token: true })
            .then(function (datos) {
                estado.historiales[id] = unwrap(datos) || {};
                if (String(estado.seleccionado) === String(id)) renderHistorial(estado.historiales[id]);
            })
            .catch(function (err) {
                if (String(estado.seleccionado) !== String(id)) return;
                contenedor.innerHTML =
                    '<div class="comment-empty"><i class="fas fa-exclamation-circle"></i>' +
                    esc((err && err.message) || 'No pudimos cargar el historial de este vehículo.') +
                    '<div class="small mt-2 text-muted">Verificá tu sesión y que estés consultando el vehículo correcto.</div></div>';
            });
    }

    function renderSelector() {
        if (!selector) return;
        if (estado.vehiculos.length < 2) { selector.innerHTML = ''; return; }
        var html = '<p class="text-center text-muted mb-2">Elija el vehículo para ver su historial detallado:</p>' +
            '<div class="d-flex flex-wrap gap-2 justify-content-center">';
        estado.vehiculos.forEach(function (v) {
            var activo = String(v.id) === String(estado.seleccionado);
            html += '<button type="button" class="btn btn-sm historial-pill' + (activo ? ' active' : '') + '"' +
                ' data-id="' + esc(v.id) + '" aria-pressed="' + (activo ? 'true' : 'false') + '">' +
                '<i class="fa fa-car me-1"></i>' + esc(CitasUtils.etiquetaVehiculo(v)) + '</button>';
        });
        selector.innerHTML = html + '</div>';
    }

    function renderHistorial(datos) {
        var data = unwrap(datos) || {};
        var v = data.vehiculo || {};
        var citas = Array.isArray(data.citas) ? data.citas : [];
        var servicios = Array.isArray(data.servicios) ? data.servicios : [];
        var consumos = Array.isArray(data.consumos) ? data.consumos : [];
        var etiqueta = CitasUtils.etiquetaVehiculo(v);

        var cabeceraFoto = v.foto_url
            ? '<img class="historial-foto" src="' + esc(v.foto_url) + '" alt="' + esc(etiqueta) + '">'
            : '<div class="historial-foto historial-foto-ph"><i class="fa fa-car"></i></div>';

        var extras = [];
        extras.push('ID vehículo: ' + (v.id != null ? '#' + v.id : ND));
        extras.push('Placa: ' + texto(v.placa));
        extras.push('Marca: ' + texto(v.marca));
        extras.push('Modelo: ' + texto(v.modelo));
        extras.push('Año: ' + (v.anio != null ? texto(v.anio) : ND));
        extras.push('Color: ' + texto(v.color));

        var totalServicios = 0;
        servicios.forEach(function (s) {
            var t = num(s.mano_obra);
            consumos.filter(function (c) { return String(c.id_servicio) === String(s.id); }).forEach(function (c) {
                t += num(c.cantidad) * num(c.precio_unitario);
            });
            totalServicios += t;
        });

        var html = '<div class="historial-card">' +
            '<div class="historial-cabecera">' + cabeceraFoto +
                '<div><h4 class="mb-1">' + esc(etiqueta) + '</h4>' +
                '<small class="text-muted d-block">' + esc(extras.join(' · ')) + '</small>' +
                '<small class="text-muted">Historial detallado, normalizado y separado por citas y servicios.</small></div>' +
            '</div>' +
            '<div class="row g-2 small mt-3 mb-3">' +
                infoBox('Citas registradas', String(citas.length)) +
                infoBox('Servicios/revisiones registrados', String(servicios.length)) +
                infoBox('Líneas de insumo/repuesto', String(consumos.length)) +
                infoBox('Costo total acumulado (servicios)', moneda(totalServicios)) +
            '</div>';

        var citasPorId = {};
        citas.forEach(function (c) { if (c && c.id != null) citasPorId[String(c.id)] = c; });
        var serviciosPorCita = {};
        servicios.forEach(function (s) {
            if (s && s.id_cita != null) {
                var k = String(s.id_cita);
                serviciosPorCita[k] = serviciosPorCita[k] || [];
                serviciosPorCita[k].push(s);
            }
        });

        citas.sort(ordenHistorial);
        servicios.sort(ordenHistorial);

        var htmlCitas = '';
        citas.forEach(function (c) { htmlCitas += tarjetaCita(c, serviciosPorCita); });

        var htmlServicios = '';
        servicios.forEach(function (s) { htmlServicios += tarjetaServicio(s, consumos, citasPorId); });

        html += seccionHistorial('fa-calendar-check', 'Citas', citas.length, htmlCitas, 'Sin citas registradas.') +
            seccionHistorial('fa-wrench', 'Servicios', servicios.length, htmlServicios, 'Sin servicios registrados.');

        html += '</div>';
        contenedor.innerHTML = html;
    }

    function render() {
        if (estado.errorVehiculos) {
            if (selector) selector.innerHTML = '';
            contenedor.innerHTML = '<div class="comment-empty"><i class="fas fa-exclamation-circle"></i>' + esc(estado.errorVehiculos) + '</div>';
            return;
        }
        if (!estado.vehiculos.length) {
            if (selector) selector.innerHTML = '';
            contenedor.innerHTML = '<div class="comment-empty"><i class="fas fa-car"></i>' +
                'Todavía no cargaste ningún vehículo, así que no hay historial que mostrar.' +
                '<div class="mt-3"><a href="citas.html" class="btn btn-primary py-2 px-4">Registrar mi vehículo<i class="fa fa-arrow-right ms-2"></i></a></div></div>';
            return;
        }
        if (estado.seleccionado == null || !estado.vehiculos.some(function (v) { return String(v.id) === String(estado.seleccionado); })) {
            estado.seleccionado = estado.vehiculos[0].id;
        }
        renderSelector();
        cargarHistorial(estado.seleccionado);
    }

    function wire() {
        // Botones de bloque: delegado en el contenedor, que se re-renderiza
        // cada vez que el cliente cambia de vehículo.
        if (contenedor) {
            contenedor.addEventListener('click', function (e) {
                var t = e.target;
                var btn = (t && t.closest) ? t.closest('[data-hist-toggle]') : null;
                if (btn) alternarSeccion(btn);
            });
        }
        if (!selector) return;
        selector.addEventListener('click', function (e) {
            var btn = e.target.closest('.historial-pill');
            if (!btn || btn.disabled) return;
            var id = btn.getAttribute('data-id');
            if (id == null || String(id) === String(estado.seleccionado)) return;
            estado.seleccionado = isNaN(Number(id)) ? id : Number(id);
            renderSelector();
            cargarHistorial(estado.seleccionado);
        });
    }

    wire();
    cargarVehiculos().then(render);
})();