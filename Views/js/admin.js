/**
 * js/admin.js — Panel de administración (admin.html), rol ADMIN.
 *
 * Consume la API del backend bajo JWT (Bearer). Las respuestas vienen
 * en el envelope { success, data, message }; los listados paginados
 * traen { data, meta } y CitasUtils.normalizarLista() los normaliza.
 *
 * Estados reales de cita (enum del backend): PROGRAMADA | ATENDIDA |
 * CANCELADA. La transición canónica es POST /api/citas/{id}/estado.
 *
 * Sin build system: se carga como <script> después de js/api.js y
 * js/citas-utils.js.
 */
(function () {
    'use strict';

    // Shared validation rules: js/reglas.js is the single source of truth for
    // the workshop's identifiers (the frontend mirror of the backend
    // `lib/validations/reglas.ts`). It MUST be loaded before this file.
    var Reglas = (typeof globalThis !== 'undefined' && globalThis.ReglasTaller) ? globalThis.ReglasTaller : null;

    // The literals below are only a FALLBACK for the case where js/reglas.js
    // was not loaded; that file must ALWAYS be loaded before js/admin.js.
    var TELEFONO_RE = Reglas ? Reglas.TELEFONO_REGEX : /^[567][0-9]{7}$/;
    var PLACA_RE = Reglas ? Reglas.PLACA_REGEX : /^\d{1,4}-[A-Za-z]{3}$/;
    var NOMBRE_PERSONA_RE = Reglas ? Reglas.NOMBRE_REGEX : /^[A-Za-z\u00c0-\u00ff\u00d1\u00f1][A-Za-z\u00c0-\u00ff\u00d1\u00f1]*(?: +[A-Za-z\u00c0-\u00ff\u00d1\u00f1][A-Za-z\u00c0-\u00ff\u00d1\u00f1]*)+$/;    var MODELO_VEHICULO_RE = Reglas ? Reglas.MODELO_VEHICULO_REGEX : /^[A-Za-z\u00c0-\u00ff0-9][A-Za-z\u00c0-\u00ff0-9\-\/]*(?: [A-Za-z\u00c0-\u00ff0-9][A-Za-z\u00c0-\u00ff0-9\-\/]*)?$/;

    if (typeof API === 'undefined') return;
    if (!guardPagina(['ADMIN'])) return;

    var U = (typeof CitasUtils !== 'undefined') ? CitasUtils : null;

    /* ---------------- utilidades ---------------- */

    function el(id) { return document.getElementById(id); }

    function esc(texto) {
        if (U && typeof U.escapar === 'function') return U.escapar(texto);
        var d = document.createElement('div');
        d.appendChild(document.createTextNode(texto == null ? '' : String(texto)));
        return d.innerHTML;
    }

    // Customer display name is always derived from the atomic fields; the
    // legacy `nombre` column is never read from API rows.
    function nombreCliente(c) {
        if (!c) return '';
        if (Reglas && typeof Reglas.nombreCompleto === 'function') {
            return Reglas.nombreCompleto(c.nombres || '', c.apellidos || '');
        }
        return [c.nombres, c.apellidos].filter(Boolean).join(' ').trim();
    }

function tieneVocal(nombre) {
  const vocales = /[aeiouAEIOUáéíóúÁÉÍÓÚ]/;
  return vocales.test(nombre);
}


    function num(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }

    /**
     * Envuelve una tabla en el wrapper responsive de Bootstrap. Sin esto, en
     * celular o tablet las columnas empujan el layout en vez de poder
     * desplazarse horizontalmente.
     */
    function tablaResponsiva(html) {
        return '<div class="table-responsive">' + html + '</div>';
    }

    /**
     * Normaliza un texto para búsquedas: minúsculas y sin acentos, de modo
     * que "pastillas" encuentre "Pastillas de freno" y "aceite" coincida
     * aunque el catálogo tenga "Aceite" o "ACEITE".
     */
    function normalizarTexto(s) {
        return String(s == null ? '' : s)
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
    }

    function monto(v) {
        // Unificada a "Bs" (moneda del proyecto); antes usaba "$ " de la plantilla.
        return monedaBs(v);
    }

    /**
     * Moneda de los elementos nuevos de stock/precio. Usa la etiqueta "Bs"
     * (la moneda establecida del proyecto, como en el historial del cliente)
     * con 2 decimales, en el mismo estilo de monto().
     */
    function monedaBs(v) {
        return 'Bs ' + num(v).toFixed(2);
    }

    function hoyISO() {
        if (U && typeof U.hoyISO === 'function') return U.hoyISO();
        var f = new Date();
        function p(n) { return String(n).padStart(2, '0'); }
        return f.getFullYear() + '-' + p(f.getMonth() + 1) + '-' + p(f.getDate());
    }

    /** 5 estrellas según calificación (1..5), mismo patrón que home.js. */
    function estrellas(calificacion) {
        var n = Math.max(0, Math.min(5, parseInt(calificacion, 10) || 0));
        var html = '';
        for (var i = 1; i <= 5; i++) {
            html += '<i class="' + (i <= n ? 'fas' : 'far') + ' fa-star' + (i <= n ? '' : ' star-empty') + '"></i>';
        }
        return html;
    }

    function fechaCorta(iso) {
        if (U && typeof U.fechaLegible === 'function') return U.fechaLegible(iso);
        var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
        return m ? m[3] + '/' + m[2] + '/' + m[1] : String(iso || '');
    }

    function fechaHoraCorta(iso) {
        if (!iso) return '—';
        var f = new Date(iso);
        if (isNaN(f.getTime())) return String(iso);
        function p(n) { return String(n).padStart(2, '0'); }
        return p(f.getDate()) + '/' + p(f.getMonth() + 1) + '/' + f.getFullYear() +
            ' ' + p(f.getHours()) + ':' + p(f.getMinutes());
    }

    /* ---------------- modales Bootstrap ---------------- */

    function modal(id) {
        var nodo = el(id);
        if (!nodo || typeof bootstrap === 'undefined') return null;
        var inst = bootstrap.Modal.getInstance(nodo);
        if (!inst) inst = new bootstrap.Modal(nodo);
        return inst;
    }

    function abrirModal(id) { var m = modal(id); if (m) m.show(); }
    function cerrarModal(id) { var m = modal(id); if (m) m.hide(); }

    function limpiarAlertasModal(formId) {
        var form = el(formId);
        if (!form) return;
        var al = form.querySelector('.modal-alertas');
        if (al) { al.hidden = true; al.innerHTML = ''; }
    }

    /* ---------------- paginador genérico ---------------- */

    /**
     * Renderiza paginación anterior/siguiente sobre meta { total, limit, offset }.
     * @param {HTMLElement} contenedor
     * @param {object} meta
     * @param {function(number)} irA recibe el nuevo offset
     */
    function paginador(contenedor, meta, irA) {
        if (!contenedor) return;
        var total = num(meta && meta.total);
        var limit = num(meta && meta.limit) || 10;
        var offset = num(meta && meta.offset) || 0;
        var pagina = Math.floor(offset / limit) + 1;
        var paginas = Math.max(1, Math.ceil(total / limit));
        var desde = total === 0 ? 0 : offset + 1;
        var hasta = Math.min(offset + limit, total);
        var html =
            '<div class="d-flex justify-content-between align-items-center flex-wrap gap-2">' +
                '<small class="text-muted">Mostrando ' + desde + '–' + hasta + ' de ' + total + '</small>' +
                '<div class="btn-group">' +
                    '<button type="button" class="btn btn-sm btn-outline-primary" data-ir="prev"' + (pagina <= 1 ? ' disabled' : '') + '>Anterior</button>' +
                    '<button type="button" class="btn btn-sm btn-outline-primary" data-ir="next"' + (pagina >= paginas ? ' disabled' : '') + '>Siguiente</button>' +
                '</div>' +
            '</div>';
        contenedor.innerHTML = html;
        var botones = contenedor.querySelectorAll('[data-ir]');
        Array.prototype.forEach.call(botones, function (b) {
            b.addEventListener('click', function () {
                if (b.disabled) return;
                var siguiente = b.getAttribute('data-ir') === 'next';
                irA(siguiente ? offset + limit : Math.max(0, offset - limit));
            });
        });
    }

    /* ---------------- mapas de referencia (joins en memoria) ---------------- */

    var MAPA = { vehiculos: [], clientes: [], repuestos: [], citas: [] };

    function plana(payload) {
        return Array.isArray(payload) ? payload : (payload && payload.data) || [];
    }

    function cargarMapas() {
        return Promise.all([
            API.get('/api/vehiculos?limit=0', { token: true })
                .then(function (r) { MAPA.vehiculos = plana(r); }, function () { MAPA.vehiculos = []; }),
            API.get('/api/clientes?limit=0', { token: true })
                .then(function (r) { MAPA.clientes = plana(r); }, function () { MAPA.clientes = []; }),
            API.get('/api/repuestos?limit=0', { token: true })
                .then(function (r) { MAPA.repuestos = plana(r); }, function () { MAPA.repuestos = []; }),
            API.get('/api/citas?limit=0', { token: true })
                .then(function (r) { MAPA.citas = plana(r); }, function () { MAPA.citas = []; })
        ]);
    }

    /**
     * stockPorRepuesto: id_repuesto -> { stock_actual, precio_venta,
     * precio_compra, unidad_medida }. Se alimenta de GET /api/inventario
     * (array plano, sin paginar) y sirve para mostrar stock y precios
     * "frescos" en selects, tablas y el modal de consumo sin que MAPA
     * (que no trae stock) tenga que recargarse.
     */
    var stockPorRepuesto = new Map();

    function actualizarStockPorRepuesto(items) {
        stockPorRepuesto = new Map();
        (Array.isArray(items) ? items : []).forEach(function (it) {
            var id = it && (it.id_repuesto != null ? it.id_repuesto : it.id);
            if (id != null) stockPorRepuesto.set(id, it);
        });
    }

    function cargarStockRepuestos() {
        return API.get('/api/inventario', { token: true })
            .then(function (payload) {
                actualizarStockPorRepuesto(plana(payload));
            })
            .catch(function () {
                // El mapa es una mejora informativa: si falla, seguimos con
                // stock desconocido ("—") en vez de romper el panel.
                stockPorRepuesto = new Map();
            });
    }

    function refrescarTablasStock() {
        cargarStockRepuestos();
        if (CARGADO.repuestos) cargarRepuestos();
        if (CARGADO.inventario) cargarInventario();
    }

    function porId(lista, id) {
        for (var i = 0; i < lista.length; i++) {
            if (lista[i].id === id) return lista[i];
        }
        return null;
    }

    function vehiculoPorId(id) { return porId(MAPA.vehiculos, id); }
    function clientePorId(id) { return porId(MAPA.clientes, id); }
    function repuestoPorId(id) { return porId(MAPA.repuestos, id); }

    function etiquetaVehiculo(v) {
        if (U && typeof U.etiquetaVehiculo === 'function') return U.etiquetaVehiculo(v);
        if (!v) return '—';
        var base = [v.marca, v.modelo, v.anio].filter(Boolean).join(' ').trim();
        if (base && v.placa) return base + ' – ' + v.placa;
        if (base) return base;
        return v.placa || 'Vehículo #' + v.id;
    }

    function etiquetaRepuesto(r, conStock) {
        if (!r) return 'Repuesto';
        var base = r.nombre + (r.marca ? ' (' + r.marca + ')' : '');
        if (conStock) {
            var s = stockPorRepuesto.get(r.id);
            if (s && s.stock_actual != null) {
                base += ' — Stock: ' + num(s.stock_actual) +
                    (s.precio_venta != null ? ' · ' + monedaBs(s.precio_venta) : '');
            }
        }
        return base;
    }

    /**
     * Etiqueta del select del modal de consumo: agrega el tope por orden cuando
     * el insumo lo tiene, para que el admin lo vea ANTES de escribir la cantidad.
     * Solo informativo; el backend valida el tope de verdad.
     */
    function etiquetaRepuestoConsumo(r) {
        var base = etiquetaRepuesto(r, true);
        if (r && r.cantidad_maxima != null) {
            base += ' · Tope: ' + num(r.cantidad_maxima);
        }
        return base;
    }

    /* ---------------- selects dependientes de los mapas ---------------- */

    function popularSelect(select, lista, seleccionado, etiquetaFn, placeholder) {
        if (!select) return;
        var html = '<option value="">' + (placeholder || 'Elegir...') + '</option>';
        lista.forEach(function (item) {
            html += '<option value="' + item.id + '"' + (item.id === seleccionado ? ' selected' : '') + '>' +
                esc(etiquetaFn(item)) + '</option>';
        });
        select.innerHTML = html;
    }

    function popularVehiculos(select, seleccionado) {
        popularSelect(select, MAPA.vehiculos, seleccionado, function (v) {
            var dueno = clientePorId(v.id_cliente);
            return etiquetaVehiculo(v) + (dueno ? ' — ' + nombreCliente(dueno) : '');
        }, 'Elegir vehículo...');
    }

    /**
     * Visitas del vehículo elegido, para el modal de orden de servicio.
     * La opción vacía del placeholder manda `value=""`, que el handler de
     * envío interpreta como "sin visita vinculada" (no se envía id_cita).
     */
    function popularVisitas(select, idVehiculo, seleccionado) {
        var visitas = (MAPA.citas || []).filter(function (c) { return c.id_vehiculo === idVehiculo; });
        popularSelect(select, visitas, seleccionado, function (c) {
            return fechaCorta(c.fecha) + ' · ' + U.aHoraLegible(c.hora) +
                (c.descripcion ? ' — ' + c.descripcion : '');
        }, 'Sin visita vinculada');
    }

    function popularClientes(select, seleccionado) {
        popularSelect(select, MAPA.clientes, seleccionado, function (c) {
            return nombreCliente(c) + (c.telefono ? ' — ' + c.telefono : '');
        }, 'Elegir cliente...');
    }

    function popularRepuestos(select, seleccionado) {
        popularSelect(select, MAPA.repuestos, seleccionado, function (r) {
            return etiquetaRepuesto(r, true);
        }, 'Elegir repuesto / insumo...');
    }

    /** Texto normalizado de un repuesto para el buscador: nombre + marca + categoría. */
    function textoBuscableRepuesto(r) {
        return normalizarTexto([r.nombre, r.marca, r.tipo].filter(Boolean).join(' '));
    }

    /**
     * Repuebla el select del modal de consumo aplicando lo escrito en el
     * buscador (#consumo-buscar). Filtra por nombre, marca y categoría
     * (sin acentos). Conserva la selección previa si sigue en la lista;
     * si no, la limpia (vuelve al placeholder) y refresca el hint de stock.
     */
    function filtrarRepuestosConsumo() {
        var select = el('consumo-repuesto');
        if (!select) return;
        var buscador = el('consumo-buscar');
        var crudo = buscador ? String(buscador.value) : '';
        var t = normalizarTexto(crudo).trim();
        var previo = select.value === '' ? null : parseInt(select.value, 10);
        var lista = MAPA.repuestos.filter(function (r) {
            return !t || textoBuscableRepuesto(r).indexOf(t) !== -1;
        });
        var placeholder = t
            ? (lista.length
                ? 'Elegir de ' + lista.length + (lista.length === 1 ? ' coincidencia...' : ' coincidencias...')
                : 'Sin coincidencias para "' + crudo.trim() + '"')
            : 'Elegir repuesto / insumo...';
        popularSelect(select, lista, previo, function (r) {
            return etiquetaRepuestoConsumo(r);
        }, esc(placeholder));
        actualizarInfoStockConsumo();
    }

    /* ---------------- tabs ---------------- */

    var CARGADO = {
        dashboard: false, citas: false, horarios: false, clientes: false,
        vehiculos: false, servicios: false, repuestos: false, inventario: false,
        comentarios: false
    };

    function activarTab(tab) {
        var pills = document.querySelectorAll('#admin-tabs .nav-link');
        Array.prototype.forEach.call(pills, function (p) {
            p.classList.toggle('active', p.getAttribute('data-tab') === tab);
        });
        var panes = document.querySelectorAll('#admin-tab-content .tab-pane');
        Array.prototype.forEach.call(panes, function (p) {
            p.classList.remove('show', 'active');
        });
        var pane = el('tab-' + tab);
        if (pane) pane.classList.add('show', 'active');
        // Recargamos la pestaña en CADA activación: al cachearla, los
        // indicadores del dashboard y las tablas quedaban desactualizados
        // después de crear/editar/borrar datos.
        CARGADO[tab] = true;
        cargarTab(tab);
    }

    function cargarTab(tab) {
        switch (tab) {
            case 'dashboard': cargarDashboard(); break;
            case 'citas': cargarCitas(); break;
            case 'horarios': cargarHorarios(); break;
            case 'clientes': cargarClientes(); break;
            case 'vehiculos': cargarVehiculos(); break;
            case 'servicios': cargarServicios(); break;
            case 'repuestos': cargarRepuestos(); break;
            case 'inventario': cargarInventario(); break;
            case 'comentarios': cargarComentarios(); break;
        }
    }

    /* ================= DASHBOARD ================= */

    function tarjetaResumen(idValor, icono, titulo, color) {
        return '<div class="col-md-6 col-xl-3">' +
            '<div class="bg-light rounded p-4 h-100">' +
                '<div class="d-flex align-items-center justify-content-between mb-3">' +
                    '<h6 class="text-uppercase mb-0">' + titulo + '</h6>' +
                    '<i class="fa ' + icono + ' fa-2x ' + color + '"></i>' +
                '</div>' +
                '<h2 class="mb-0" id="' + idValor + '">—</h2>' +
            '</div>' +
        '</div>';
    }

    function cargarDashboard() {
        var cards = el('dashboard-cards');
        cards.innerHTML =
            tarjetaResumen('d-hoy', 'fa-calendar-day', 'Citas para hoy', 'text-primary') +
            tarjetaResumen('d-programadas', 'fa-calendar-check', 'Programadas', 'text-info') +
            tarjetaResumen('d-vehiculos', 'fa-car', 'Vehículos', 'text-secondary') +
            tarjetaResumen('d-clientes', 'fa-users', 'Clientes', 'text-success');

        var hoy = hoyISO();
        Promise.all([
            API.get('/api/citas?limit=0', { token: true }).catch(function () { return []; }),
            API.get('/api/citas/conteo?estado=PROGRAMADA', { token: true }).catch(function () { return { total: 0 }; }),
            API.get('/api/vehiculos?limit=1', { token: true }).catch(function () { return { meta: { total: 0 } }; }),
            API.get('/api/clientes?limit=1', { token: true }).catch(function () { return { meta: { total: 0 } }; }),
            API.get('/api/comentarios?limit=5', { token: true }).catch(function () { return []; })
        ]).then(function (r) {
            var todas = plana(r[0]);
            var hoyCount = 0;
            todas.forEach(function (c) {
                if (String(c.fecha).slice(0, 10) === hoy) hoyCount++;
            });
            el('d-hoy').textContent = hoyCount;
            el('d-programadas').textContent = num(r[1] && r[1].total);
            // El backend envía { data: [...], meta } DENTRO de `data`, y API.datos
            // no adjunta `_meta` en ese caso (el meta queda en payload.meta).
            el('d-vehiculos').textContent = num(r[2] && r[2].meta && r[2].meta.total);
            el('d-clientes').textContent = num(r[3] && r[3].meta && r[3].meta.total);

            var recientes = plana(r[4]);
            pintarTablero(todas);
            renderComentarios(recientes, el('dashboard-comentarios'));
        });
    }

    /* ---------------- tablero visual del resumen ---------------- */

    var DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

    /**
     * `fecha` llega del backend como "YYYY-MM-DD". `new Date('2026-11-14')` la
     * interpreta en UTC, y en Bolivia (UTC-4) eso retrocede un día: sábado 14
     * pasaría a viernes 13. Por eso se arma con los tres números y el
     * constructor local, que no toca zonas horarias.
     */
    function fechaLocal(iso) {
        var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (!m) return null;
        return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    }

    function isoDe(fecha) {
        function p(n) { return String(n).padStart(2, '0'); }
        return fecha.getFullYear() + '-' + p(fecha.getMonth() + 1) + '-' + p(fecha.getDate());
    }

    function tarjetaTablero(titulo, icono, cuerpo) {
        return '<div class="col-12 col-lg-4">' +
            '<div class="dash-card">' +
                '<div class="dash-card-titulo"><i class="fa ' + icono + '"></i>' + esc(titulo) + '</div>' +
                cuerpo +
            '</div>' +
            '</div>';
    }

    /**
     * Gráfico de barras en HTML puro. `columnas` = [{ valor, etiqueta, titulo,
     * hoy }]. El alto es relativo a la columna más alta y las que tienen 0 no
     * pintan barra: así se lee la ausencia de citas y no un mínimo inventado.
     */
    function barrasTablero(columnas) {
        var maximo = 1;
        columnas.forEach(function (c) { if (c.valor > maximo) maximo = c.valor; });
        var html = '<div class="dash-barras">';
        columnas.forEach(function (c) {
            var alto = c.valor ? Math.max(Math.round(c.valor / maximo * 100), 8) : 0;
            html += '<div class="dash-col' + (c.hoy ? ' dash-col--hoy' : '') + '"' +
                    ' title="' + esc(c.titulo || c.etiqueta) + '">' +
                '<span class="dash-valor">' + (c.valor || '') + '</span>' +
                '<div class="dash-pista"><div class="dash-barra" style="height:' + alto + '%"></div></div>' +
                '<span class="dash-etiqueta">' + esc(c.etiqueta) + '</span>' +
                '</div>';
        });
        return html + '</div>';
    }

    /** Hoy + 6 días, sin las canceladas: es la carga que efectivamente viene. */
    function barrasProximosDias(citas) {
        var hoy = fechaLocal(hoyISO());
        var columnas = [];
        var porFecha = {};
        var i;
        for (i = 0; i < 7; i++) {
            var f = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + i);
            var clave = isoDe(f);
            var col = {
                valor: 0,
                etiqueta: DIAS_CORTOS[f.getDay()],
                titulo: fechaCorta(clave) + ' (' + DIAS_CORTOS[f.getDay()] + ')',
                hoy: i === 0
            };
            porFecha[clave] = col;
            columnas.push(col);
        }
        citas.forEach(function (c) {
            var col = porFecha[String(c.fecha || '').slice(0, 10)];
            if (col) col.valor++;
        });
        columnas.forEach(function (c) {
            c.titulo += ': ' + c.valor + (c.valor === 1 ? ' cita' : ' citas');
        });
        return barrasTablero(columnas);
    }

    /** Reparto por estado: barra apilada + leyenda con número y porcentaje. */
    function barraEstados(citas) {
        var total = citas.length;
        if (!total) return '<p class="dash-vacio">Todavía no hay citas registradas.</p>';

        var segmentos = [
            { clave: 'PROGRAMADA', etiqueta: 'Programadas', clase: 'dash-seg--programada' },
            { clave: 'ATENDIDA', etiqueta: 'Atendidas', clase: 'dash-seg--atendida' },
            { clave: 'CANCELADA', etiqueta: 'Canceladas', clase: 'dash-seg--cancelada' },
            { clave: 'OTRAS', etiqueta: 'Otras', clase: 'dash-seg--otros' }
        ];
        var cuenta = {};
        segmentos.forEach(function (s) { cuenta[s.clave] = 0; });
        citas.forEach(function (c) {
            var clave = String(c.estado || '').toUpperCase();
            if (cuenta[clave] == null) clave = 'OTRAS';
            cuenta[clave]++;
        });

        var barra = '<div class="dash-stack" role="img" aria-label="Reparto de ' + total + ' citas por estado">';
        var leyenda = '';
        segmentos.forEach(function (s) {
            var n = cuenta[s.clave];
            if (!n) return;
            var pct = Math.round(n / total * 1000) / 10;
            barra += '<span class="dash-seg ' + s.clase + '" style="width:' + (n / total * 100) + '%"' +
                    ' title="' + s.etiqueta + ': ' + n + ' (' + pct + '%)"></span>';
            leyenda += '<li><span class="dash-punto ' + s.clase + '"></span>' + s.etiqueta +
                    '<b>' + n + '</b></li>';
        });
        barra += '</div>';

        return barra + '<ul class="dash-leyenda">' + leyenda + '</ul>' +
            '<p class="dash-total">' + total + (total === 1 ? ' cita en total' : ' citas en total') + '</p>';
    }

    /** Qué día de la semana concentra el trabajo (lunes primero, como se lee). */
    function barrasPorDiaSemana(citas) {
        var orden = [1, 2, 3, 4, 5, 6, 0];
        var cuenta = [0, 0, 0, 0, 0, 0, 0];
        var conFecha = 0;
        citas.forEach(function (c) {
            var f = fechaLocal(c.fecha);
            if (!f) return;
            cuenta[f.getDay()]++;
            conFecha++;
        });
        if (!conFecha) return '<p class="dash-vacio">Todavía no hay citas registradas.</p>';

        var columnas = orden.map(function (dia) {
            return {
                valor: cuenta[dia],
                etiqueta: DIAS_CORTOS[dia],
                titulo: DIAS_CORTOS[dia] + ': ' + cuenta[dia] + (cuenta[dia] === 1 ? ' cita' : ' citas')
            };
        });
        var diaMax = orden[0];
        orden.forEach(function (dia) { if (cuenta[dia] > cuenta[diaMax]) diaMax = dia; });

        return barrasTablero(columnas) +
            '<p class="dash-nota">El más cargado: <strong>' + DIAS_CORTOS[diaMax] + '</strong>, con ' +
            cuenta[diaMax] + ' de ' + conFecha + ' citas.</p>';
    }

    function pintarTablero(citas) {
        var caja = el('dashboard-visual');
        if (!caja) return;
        if (!citas || !citas.length) {
            caja.innerHTML = '<div class="col-12"><p class="dash-vacio mb-0">' +
                'El tablero aparece cuando haya citas registradas.</p></div>';
            return;
        }
        var activas = citas.filter(function (c) {
            return String(c.estado || '').toUpperCase() !== 'CANCELADA';
        });
        caja.innerHTML =
            tarjetaTablero('Próximos 7 días', 'fa-chart-bar', barrasProximosDias(activas)) +
            tarjetaTablero('Estado de las citas', 'fa-chart-pie', barraEstados(citas)) +
            tarjetaTablero('Día más cargado', 'fa-calendar-week', barrasPorDiaSemana(activas));
    }

    /* ================= CITAS ================= */

    var citasOffset = 0;
    var citasLimite = 10;
    var alertasCitasTimer = null;

    function cargarCitas() {
        var estado = el('filtro-citas-estado').value;
        var buscar = el('citas-buscar').value.trim();
        var fecha = el('citas-fecha').value;
        var path = '/api/citas?limit=' + citasLimite + '&offset=' + citasOffset +
            (estado ? '&estado=' + encodeURIComponent(estado) : '') +
            (buscar ? '&buscar=' + encodeURIComponent(buscar) : '') +
            (fecha ? '&fecha=' + encodeURIComponent(fecha) : '');
        API.get(path, { token: true })
            .then(function (payload) {
                var n = U.normalizarLista(payload);
                renderTablaCitas(n.lista);
                // The server cancels citas that passed the one-hour grace period
                // before answering. Saying so avoids the "¿yo cancelé esto?"
                // question when a row shows CANCELADA out of nowhere.
                var auto = payload && payload.canceladasAutomaticamente;
                var cajaAlertas = el('citas-alertas');
                if (cajaAlertas) {
                    limpiarMensajes(cajaAlertas);
                    if (auto > 0) {
                        mostrarInfo(cajaAlertas,
                            'Se canceló automáticamente ' + auto +
                            (auto === 1 ? ' cita' : ' citas') +
                            ' por no asistir: pasó más de 1 hora desde su horario.');
                    }
                }
                paginador(el('paginacion-citas'), n.meta, function (off) {
                    citasOffset = off;
                    cargarCitas();
                });
            })
            .catch(function (err) {
                el('tabla-citas').innerHTML = '<p class="text-muted">No se pudieron cargar las citas.</p>';
                mostrarError(el('citas-alertas'), err.message || 'Error al cargar las citas.');
            });
    }

    /**
     * Banner global de citas: viene de /api/citas/alertas, no de la página
     * actual de la tabla (que cambia con filtros y paginación).
     */
    function cargarAlertasCitas() {
        return API.get('/api/citas/alertas', { token: true })
            .then(function (datos) {
                var caja = el('citas-vencidas-alertas');
                if (!caja || !datos) return;

                var pasando = Number(datos.horaPasando) || 0;
                var proximas = Number(datos.proximas) || 0;
                if (!pasando && !proximas) {
                    caja.innerHTML = '';
                    caja.hidden = true;
                    return;
                }

                var html = '';
                if (pasando) {
                    html +=
                        '<div class="alert alert-warning mb-3" role="alert">' +
                        '<strong><i class="fa fa-exclamation-triangle me-1"></i>Hora pasando:</strong> ' +
                        pasando + ' cita' + (pasando > 1 ? 's programadas' : ' programada') +
                        ' no fue' + (pasando > 1 ? 'ron' : '') + ' atendida' + (pasando > 1 ? 's' : '') + ' a tiempo. ' +
                        'Se cancelará' + (pasando > 1 ? 'n' : '') + ' automáticamente al cumplirse 1 hora de retraso.' +
                        '</div>';
                }
                if (proximas) {
                    html +=
                        '<div class="alert alert-info mb-3" role="alert">' +
                        '<strong><i class="fa fa-clock me-1"></i>Próximas:</strong> ' +
                        proximas + ' cita' + (proximas > 1 ? 's programadas' : ' programada') +
                        ' empieza' + (proximas > 1 ? 'n' : '') + ' en las próximas 24 horas.' +
                        '</div>';
                }
                caja.innerHTML = html;
                caja.hidden = false;
            })
            .catch(function () {
                // El banner es complementario: un fallo no debe romper la tabla.
            });
    }

    function iniciarAlertasCitas() {
        cargarAlertasCitas();
        if (alertasCitasTimer) clearInterval(alertasCitasTimer);
        alertasCitasTimer = setInterval(cargarAlertasCitas, 60000);
    }

    // Cambiar un filtro SIEMPRE vuelve a la primera página: buscar desde la
    // página 3 devolvería una lista vacía que parece "sin resultados" cuando en
    // realidad sí hay coincidencias en la página 1.
    function reiniciarYCargarCitas() {
        citasOffset = 0;
        cargarCitas();
    }

    function citaHoraPasando(c) {
        return U && typeof U.citaHoraPasando === 'function' && U.citaHoraPasando(c);
    }

    // El botón "Atender" aparece recién el día de la cita, usando la hora del
    // taller (no la del navegador). Se compara solo la fecha: se puede atender
    // aunque falte para la hora programada.
    function citaFechaFutura(c) {
        if (!c || !c.fecha || !U || typeof U.ahoraEnTaller !== 'function') return false;
        var fechaCita = String(c.fecha).slice(0, 10);
        var ahora = U.ahoraEnTaller();
        var hoy = ahora.getUTCFullYear() + '-' +
            String(ahora.getUTCMonth() + 1).padStart(2, '0') + '-' +
            String(ahora.getUTCDate()).padStart(2, '0');
        return fechaCita > hoy;
    }

    function renderTablaCitas(lista) {
        if (!lista || lista.length === 0) {
            el('tabla-citas').innerHTML = '<p class="text-muted">No hay citas para mostrar.</p>';
            return;
        }

        var html = '<table class="table table-hover align-middle mb-0">' +
            '<thead class="table-light"><tr>' +
            '<th scope="col">Fecha</th>' +
            '<th scope="col">Hora</th>' +
            '<th scope="col">Vehículo / Cliente</th>' +
            '<th scope="col">Estado</th>' +
            '<th scope="col">Duración</th>' +
            '<th scope="col" class="text-end">Acciones</th>' +
            '</tr></thead><tbody>';
        lista.forEach(function (c) {
            var v = vehiculoPorId(c.id_vehiculo);
            var dueno = v ? clientePorId(v.id_cliente) : null;
            var vencida = citaHoraPasando(c);
            html += '<tr' + (vencida ? ' class="table-warning"' : '') + '>' +
                '<td>' + esc(fechaCorta(c.fecha)) + '</td>' +
                '<td>' + esc(U.aHoraLegible(c.hora)) + (vencida ? '<br><span class="badge bg-warning text-dark">Hora pasando</span>' : '') + '</td>' +
                '<td>' + esc(etiquetaVehiculo(v)) +
                    (dueno ? '<br><small class="text-muted">' + esc(nombreCliente(dueno)) + '</small>' : '') +
                '</td>' +
                '<td>' + U.badgeEstado(c.estado) +
                    (U && typeof U.badgeConfirmacion === 'function' ? U.badgeConfirmacion(c) : '') + '</td>' +
                '<td>' + esc(U.duracionLegible(c.duracion_minutos)) + '</td>' +
                '<td class="text-end text-nowrap">' + botonesCita(c, vencida) + '</td>' +
                '</tr>';
        });
        html += '</tbody></table>';
        el('tabla-citas').innerHTML = tablaResponsiva(html);
    }

    function botonesCita(c, vencida) {
        var b = '<button type="button" class="btn btn-sm btn-outline-primary me-1 mb-1" data-accion="pdf" data-id="' + c.id + '" title="Comprobante PDF"><i class="fa fa-file-pdf"></i></button>';
        if (c.estado === 'PROGRAMADA') {
            if (!citaFechaFutura(c)) {
                b += '<button type="button" class="btn btn-sm btn-success me-1 mb-1" data-accion="atender" data-id="' + c.id + '">Atender</button>';
            }
            b += '<button type="button" class="btn btn-sm ' + (vencida ? 'btn-danger' : 'btn-outline-danger') + ' me-1 mb-1" data-accion="cancelar" data-id="' + c.id + '"' + (vencida ? ' title="La hora ya pasó: decidir si cancelar"' : '') + '>Cancelar</button>';
        } else if (c.estado === 'CANCELADA') {
            b += '<button type="button" class="btn btn-sm btn-info me-1 mb-1" data-accion="reactivar" data-id="' + c.id + '">Reactivar</button>';
        }
        b += '<button type="button" class="btn btn-sm btn-warning me-1 mb-1" data-accion="editar" data-id="' + c.id + '" title="Editar"><i class="fa fa-pen"></i></button>';
        b += '<button type="button" class="btn btn-sm btn-outline-danger mb-1" data-accion="eliminar" data-id="' + c.id + '" title="Eliminar"><i class="fa fa-trash"></i></button>';
        return b;
    }

    function transitarEstado(id, estado, pregunta) {
        if (!confirm(pregunta)) return;
        API.post('/api/citas/' + encodeURIComponent(id) + '/estado', { estado: estado }, { token: true })
            .then(function () {
                // Atender genera la orden de servicio del lado del backend, así que
                // recargamos la pestaña Servicios para que aparezca sin recargar la
                // página, y avisamos dónde quedó listada.
                if (estado === 'ATENDIDA') {
                    mostrarExito(el('citas-alertas'), 'Cita atendida. La orden de servicio ya figura en la pestaña Servicios.');
                    cargarServicios();
                } else {
                    mostrarExito(el('citas-alertas'), 'Estado de la cita actualizado.');
                }
                cargarCitas();
            })
            .catch(function (err) {
                mostrarError(el('citas-alertas'), err.message || 'No se pudo actualizar el estado.');
            });
    }

    function prepararFormCita(cita) {
        var form = el('form-cita');
        form.reset();
        limpiarAlertasModal('form-cita');
        el('cita-id').value = cita ? cita.id : '';
        popularVehiculos(el('cita-vehiculo'), cita ? cita.id_vehiculo : null);
        el('modal-cita-titulo').textContent = cita ? 'Editar cita' : 'Nueva cita';
        if (cita) {
            var hoy = hoyISO();
            var fechaCita = String(cita.fecha).slice(0, 10);
            // No se puede elegir una fecha anterior, pero sí conservar la actual
            // de una cita vencida (para editar sólo la hora o la descripción).
            el('cita-fecha').min = (fechaCita && fechaCita < hoy) ? fechaCita : hoy;
            el('cita-fecha').value = fechaCita;
            el('cita-hora').value = cita.hora;
            el('cita-duracion').value = String(cita.duracion_minutos || 60);
            el('cita-descripcion').value = cita.descripcion || '';
        } else {
            el('cita-fecha').min = hoyISO();
            el('cita-fecha').value = hoyISO();
            el('cita-hora').value = '09:00';
            el('cita-duracion').value = '60';
        }
    }

    function cargarCitaParaEdicion(id) {
        API.get('/api/citas/' + encodeURIComponent(id), { token: true })
            .then(function (cita) {
                prepararFormCita(cita);
                abrirModal('modal-cita');
            })
            .catch(function (err) {
                mostrarError(el('citas-alertas'), err.message || 'No se pudo cargar la cita.');
            });
    }

    /* ================= HORARIOS BLOQUEADOS ================= */

    var horariosOffset = 0;
    var horariosLimite = 10;

    function cargarHorarios() {
        API.get('/api/horarios-bloqueados?limit=' + horariosLimite + '&offset=' + horariosOffset, { token: true })
            .then(function (payload) {
                var n = U.normalizarLista(payload);
                renderTablaHorarios(n.lista);
                paginador(el('paginacion-horarios'), n.meta, function (off) {
                    horariosOffset = off;
                    cargarHorarios();
                });
            })
            .catch(function (err) {
                el('tabla-horarios').innerHTML = '<p class="text-muted">No se pudieron cargar los horarios.</p>';
                mostrarError(el('horarios-alertas'), err.message || 'Error al cargar horarios bloqueados.');
            });
    }

    function renderTablaHorarios(lista) {
        if (!lista || lista.length === 0) {
            el('tabla-horarios').innerHTML = '<p class="text-muted">No hay horarios bloqueados.</p>';
            return;
        }
        var html = '<table class="table table-hover align-middle mb-0">' +
            '<thead class="table-light"><tr>' +
            '<th scope="col">Fecha</th><th scope="col">Desde</th>' +
            '<th scope="col">Hasta</th><th scope="col">Tipo</th><th scope="col">Motivo</th>' +
            '<th scope="col" class="text-end">Acciones</th>' +
            '</tr></thead><tbody>';
        lista.forEach(function (b) {
            var esAbastecimiento = b.tipo === 'ABASTECIMIENTO';
            var tipoBadge = esAbastecimiento
                ? '<span class="badge bg-warning text-dark"><i class="fa fa-shopping-cart me-1"></i>Abastecimiento</span>'
                : '<span class="badge bg-secondary">General</span>';
            var motivo = esc(b.motivo || '—');
            if (esAbastecimiento) {
                var aviso = b.recordatorio_atendido_at
                    ? 'recordatorio atendido'
                    : 'aviso ' + num(b.recordatorio_minutos) + ' min antes';
                motivo += '<div class="small text-muted">' + esc(aviso) + '</div>';
            }
            html += '<tr>' +
                '<td>' + esc(fechaCorta(b.fecha)) + '</td>' +
                '<td>' + esc(U.aHoraLegible(b.hora_inicio)) + '</td>' +
                '<td>' + esc(U.aHoraLegible(b.hora_fin)) + '</td>' +
                '<td>' + tipoBadge + '</td>' +
                '<td>' + motivo + '</td>' +
                '<td class="text-end text-nowrap">' +
                    '<button type="button" class="btn btn-sm btn-warning me-1" data-haccion="editar" data-id="' + b.id + '" title="Editar"><i class="fa fa-pen"></i></button>' +
                    '<button type="button" class="btn btn-sm btn-outline-danger" data-haccion="eliminar" data-id="' + b.id + '" title="Eliminar"><i class="fa fa-trash"></i></button>' +
                '</td></tr>';
        });
        html += '</tbody></table>';
        el('tabla-horarios').innerHTML = tablaResponsiva(html);
    }

    function prepararFormBloqueo(bloqueo) {
        var form = el('form-bloqueo');
        form.reset();
        limpiarAlertasModal('form-bloqueo');
        limpiarConflictosBloqueo();
        el('bloqueo-id').value = bloqueo ? bloqueo.id : '';
        el('modal-bloqueo-titulo').textContent = bloqueo ? 'Editar horario bloqueado' : 'Bloquear horario';
        if (bloqueo) {
            el('bloqueo-fecha').value = String(bloqueo.fecha).slice(0, 10);
            el('bloqueo-inicio').value = bloqueo.hora_inicio;
            el('bloqueo-fin').value = bloqueo.hora_fin;
            el('bloqueo-motivo').value = bloqueo.motivo || '';
            el('bloqueo-tipo').value = bloqueo.tipo === 'ABASTECIMIENTO' ? 'ABASTECIMIENTO' : 'GENERAL';
            el('bloqueo-recordatorio').value = num(bloqueo.recordatorio_minutos) || 15;
            bloqueoRangoOriginal = rangoDeBloqueo(bloqueo);
        } else {
            el('bloqueo-fecha').min = hoyISO();
            el('bloqueo-fecha').value = hoyISO();
            el('bloqueo-inicio').value = '09:00';
            el('bloqueo-fin').value = '10:00';
            el('bloqueo-tipo').value = 'GENERAL';
            el('bloqueo-recordatorio').value = 15;
            bloqueoRangoOriginal = null;
        }
        actualizarCamposTipoBloqueo();
    }

    /**
     * El aviso previo solo tiene sentido en un bloqueo de abastecimiento.
     * Mostrarlo siempre invitaba a configurar un recordatorio en un bloqueo
     * general, donde el panel jamas lo usaria.
     */
    function actualizarCamposTipoBloqueo() {
        var esAbastecimiento = el('bloqueo-tipo').value === 'ABASTECIMIENTO';
        el('bloqueo-recordatorio-wrap').hidden = !esAbastecimiento;
    }

    el('bloqueo-tipo').addEventListener('change', actualizarCamposTipoBloqueo);

    /* ================= AVISO DE CITAS DENTRO DEL BLOQUEO ================= */

    // Rango del bloqueo que se esta editando, para no repetir el aviso cuando
    // solo cambia el motivo. `null` significa alta nueva.
    var bloqueoRangoOriginal = null;

    // Resolutor de la confirmacion en curso. Se invoca al cerrar el modal para
    // que la promesa no quede colgada y el boton no siga en "Guardando...".
    var resolverConflictosBloqueo = null;

    function rangoDeBloqueo(b) {
        return {
            fecha: String(b.fecha).slice(0, 10),
            hora_inicio: String(b.hora_inicio).slice(0, 5),
            hora_fin: String(b.hora_fin).slice(0, 5)
        };
    }

    function mismoRangoBloqueo(a, b) {
        return !!a && !!b && a.fecha === b.fecha &&
            a.hora_inicio === b.hora_inicio && a.hora_fin === b.hora_fin;
    }

    function limpiarConflictosBloqueo() {
        var caja = el('bloqueo-conflictos');
        if (!caja) return;
        caja.hidden = true;
        caja.innerHTML = '';
    }

    /**
     * Citas que quedarian dentro del rango. Es un aviso, no un permiso: si la
     * consulta falla se devuelve una lista vacia y el guardado sigue. Frenar el
     * alta por un endpoint auxiliar seria peor que no mostrar el aviso.
     */
    function consultarConflictosBloqueo(body) {
        var q = '?fecha=' + encodeURIComponent(body.fecha) +
            '&hora_inicio=' + encodeURIComponent(body.hora_inicio) +
            '&hora_fin=' + encodeURIComponent(body.hora_fin);
        return API.get('/api/horarios-bloqueados/conflictos' + q, { token: true })
            .then(function (payload) { return plana(payload); })
            .catch(function () { return []; });
    }

    /**
     * Pide confirmacion explicita cuando la franja ya tiene citas.
     * @returns {Promise<boolean>} true = bloquear igual, false = revisar.
     */
    function confirmarBloqueoConCitas(conflictos) {
        var caja = el('bloqueo-conflictos');
        if (!caja) return Promise.resolve(true);

        return new Promise(function (resolve) {
            var resuelto = false;

            function cerrar(valor) {
                if (resuelto) return;
                resuelto = true;
                caja.removeEventListener('click', alHacerClic);
                limpiarConflictosBloqueo();
                resolverConflictosBloqueo = null;
                resolve(valor);
            }

            function alHacerClic(e) {
                var btn = e.target.closest ? e.target.closest('[data-bloqueo-conflicto]') : null;
                if (!btn) return;
                cerrar(btn.getAttribute('data-bloqueo-conflicto') === 'continuar');
            }

            var filas = conflictos.map(function (c) {
                // La cita se identifica por vehiculo (placa + marca/modelo) y
                // duenio: es como el taller la nombra en el mostrador. Si la
                // fila quedo huerfana se cae a la descripcion.
                var partes = [
                    esc(U.aHoraLegible(c.hora)) + ' a ' + esc(U.aHoraLegible(c.hora_fin))
                ];
                if (c.vehiculo && c.vehiculo.placa) {
                    var marcaModelo = [c.vehiculo.marca, c.vehiculo.modelo]
                        .filter(function (v) { return !!v; }).join(' ');
                    partes.push('<strong>' + esc(c.vehiculo.placa) + '</strong>' +
                        (marcaModelo ? ' ' + esc(marcaModelo) : ''));
                } else {
                    partes.push(c.descripcion ? esc(c.descripcion) : 'Cita #' + c.id);
                }
                if (c.cliente && c.cliente.nombre) partes.push(esc(c.cliente.nombre));
                return '<li>' + partes.join(' · ') + '</li>';
            }).join('');

            caja.innerHTML = '<div class="alert alert-warning mb-3">' +
                '<p class="mb-1 fw-semibold">Esa franja tiene ' + conflictos.length +
                    ' cita' + (conflictos.length === 1 ? '' : 's') + ' adentro.</p>' +
                '<p class="small mb-2">El bloqueo <strong>no las cancela</strong>: siguen en la agenda y hay que atenderlas. Solo impide reservar franjas nuevas.</p>' +
                '<ul class="small mb-3">' + filas + '</ul>' +
                '<div class="d-flex flex-wrap gap-2">' +
                    '<button type="button" class="btn btn-sm btn-warning" data-bloqueo-conflicto="continuar">Bloquear igual</button>' +
                    '<button type="button" class="btn btn-sm btn-outline-secondary" data-bloqueo-conflicto="cancelar">Revisar horario</button>' +
                '</div>' +
            '</div>';
            caja.hidden = false;
            caja.addEventListener('click', alHacerClic);
            resolverConflictosBloqueo = cerrar;
        });
    }

    // Cerrar el modal con la X o Escape equivale a "revisar horario".
    el('modal-bloqueo').addEventListener('hidden.bs.modal', function () {
        if (resolverConflictosBloqueo) resolverConflictosBloqueo(false);
    });

    /* ================= RECORDATORIO DE ABASTECIMIENTO ================= */

    // Ids que se dieron por atendidos al abrir el modal de repuestos. Solo se
    // sellan si el alta termina bien: cancelar el modal no debe silenciar nada.
    var abastecimientoAckPendiente = [];
    var abastecimientoTimer = null;
    var INTERVALO_RECORDATORIO_MS = 60000;

    function cargarRecordatorioAbastecimiento() {
        return API.get('/api/horarios-bloqueados/abastecimiento', { token: true })
            .then(function (payload) {
                pintarAlertaAbastecimiento(plana(payload));
            })
            .catch(function () {
                // El recordatorio es una ayuda: si la consulta falla no debe
                // romper el panel ni tapar el error real de otra seccion.
            });
    }

    function pintarAlertaAbastecimiento(lista) {
        var caja = el('abastecimiento-alerta');
        if (!caja) return;
        if (!lista || lista.length === 0) {
            caja.hidden = true;
            caja.innerHTML = '';
            abastecimientoAckPendiente = [];
            return;
        }

        var ids = lista.map(function (r) { return r.id; }).join(',');
        var html = '<div class="alert alert-warning border-warning shadow-sm" role="alert">' +
            '<div class="d-flex flex-wrap align-items-start gap-3">' +
                '<i class="fa fa-shopping-cart fa-lg mt-1"></i>' +
                '<div class="flex-grow-1">' +
                    '<h6 class="alert-heading mb-1">No te olvides de registrar lo que compraste</h6>';

        lista.forEach(function (r) {
            var cuando = r.vencido
                ? 'El bloqueo de abastecimiento terminó a las ' + U.aHoraLegible(r.hora_fin) + ' y todavía no registraste nada.'
                : 'Quedan ' + r.minutos_restantes + ' minuto' + (r.minutos_restantes === 1 ? '' : 's') +
                  ' (hasta las ' + U.aHoraLegible(r.hora_fin) + ').';
            html += '<p class="mb-1 small">' + esc(cuando) +
                (r.motivo ? ' <span class="text-muted">· ' + esc(r.motivo) + '</span>' : '') +
                '</p>';
        });

        html += '</div>' +
                '<div class="d-flex flex-column gap-2 text-nowrap">' +
                    '<button type="button" class="btn btn-sm btn-primary" data-abastecimiento="registrar" data-ids="' + ids + '">' +
                        '<i class="fa fa-plus me-1"></i>Registrar repuestos' +
                    '</button>' +
                    '<button type="button" class="btn btn-sm btn-outline-dark" data-abastecimiento="atender" data-ids="' + ids + '">' +
                        '<i class="fa fa-check me-1"></i>Ya los registré' +
                    '</button>' +
                '</div>' +
            '</div>' +
        '</div>';

        caja.innerHTML = html;
        caja.hidden = false;
    }

    function idsDeBoton(btn) {
        return String(btn.getAttribute('data-ids') || '').split(',')
            .map(function (s) { return parseInt(s, 10); })
            .filter(function (n) { return !isNaN(n); });
    }

    /**
     * Sella los recordatorios como atendidos. Cada POST es independiente: si
     * uno falla, los demas igual se guardan, y el panel vuelve a preguntar.
     */
    function atenderRecordatoriosAbastecimiento(ids) {
        if (!ids || ids.length === 0) return Promise.resolve();

        return Promise.all(ids.map(function (id) {
            return API.post('/api/horarios-bloqueados/abastecimiento', { id: id }, { token: true })
                .catch(function () { return null; });
        })).then(function () {
            abastecimientoAckPendiente = [];
            cargarRecordatorioAbastecimiento();
            if (CARGADO.horarios) cargarHorarios();
        });
    }

    el('abastecimiento-alerta').addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('[data-abastecimiento]') : null;
        if (!btn) return;
        var ids = idsDeBoton(btn);

        if (btn.getAttribute('data-abastecimiento') === 'registrar') {
            // El alta de un repuesto desde aca ES la respuesta al recordatorio:
            // al guardar se sella, pero solo si el guardado termina bien.
            abastecimientoAckPendiente = ids;
            activarTab('repuestos');
            prepararFormRepuesto(null);
            abrirModal('modal-repuesto');
        } else {
            atenderRecordatoriosAbastecimiento(ids);
        }
    });

    /**
     * Arranca el sondeo del recordatorio. Cada minuto alcanza: la ventana se
     * mide en minutos, no en segundos, y el panel no necesita mas precision.
     */
    function iniciarRecordatorioAbastecimiento() {
        cargarRecordatorioAbastecimiento();
        if (abastecimientoTimer) clearInterval(abastecimientoTimer);
        abastecimientoTimer = setInterval(cargarRecordatorioAbastecimiento, INTERVALO_RECORDATORIO_MS);
    }

    /* ================= CLIENTES ================= */

    var clientesOffset = 0;
    var clientesLimite = 10;

    function cargarClientes() {
        var buscar = el('clientes-buscar').value.trim();
        var path = '/api/clientes?limit=' + clientesLimite + '&offset=' + clientesOffset +
            (buscar ? '&buscar=' + encodeURIComponent(buscar) : '');
        API.get(path, { token: true })
            .then(function (payload) {
                var n = U.normalizarLista(payload);
                renderTablaClientes(n.lista);
                paginador(el('paginacion-clientes'), n.meta, function (off) {
                    clientesOffset = off;
                    cargarClientes();
                });
            })
            .catch(function (err) {
                el('tabla-clientes').innerHTML = '<p class="text-muted">No se pudieron cargar los clientes.</p>';
                mostrarError(el('clientes-alertas'), err.message || 'Error al cargar clientes.');
            });
    }

    // Ver la nota en reiniciarYCargarCitas: cambiar el filtro vuelve a la
    // página 1, si no la búsqueda parecería vacía por estar en otra página.
    function reiniciarYCargarClientes() {
        clientesOffset = 0;
        cargarClientes();
    }

    /**
     * Etiqueta visible de un rango de cliente. `null` es "sin clasificar", no
     * un cuarto rango: se muestra un guion para no inventar una categoria.
     */
    var RANGOS_CLIENTE = {
        RECURRENTE: { texto: 'Recurrente', clase: 'bg-success' },
        RECOMENDADO: { texto: 'Recomendado', clase: 'bg-info text-dark' },
        CONOCIO: { texto: 'Conocido', clase: 'bg-secondary' }
    };

    function rangoClienteBadge(rango) {
        var def = RANGOS_CLIENTE[rango];
        if (!def) return '<span class="text-muted">—</span>';
        return '<span class="badge ' + def.clase + '">' + def.texto + '</span>';
    }

    function renderTablaClientes(lista) {
        if (!lista || lista.length === 0) {
            el('tabla-clientes').innerHTML = '<p class="text-muted">No hay clientes.</p>';
            return;
        }
        var html = '<table class="table table-hover align-middle mb-0">' +
            '<thead class="table-light"><tr>' +
            '<th scope="col">Nombre</th><th scope="col">Rango</th><th scope="col">Teléfono</th>' +
            '<th scope="col">Correo</th><th scope="col">Dirección</th>' +
            '<th scope="col" class="text-end">Acciones</th>' +
            '</tr></thead><tbody>';
        lista.forEach(function (c) {
            html += '<tr>' +
                '<td>' + esc(nombreCliente(c)) + '</td>' +
                '<td>' + rangoClienteBadge(c.rango) + '</td>' +
                '<td>' + esc(c.telefono || '—') + '</td>' +
                '<td>' + esc(c.email || '—') + '</td>' +
                '<td>' + esc(c.direccion || '—') + '</td>' +
                '<td class="text-end text-nowrap">' +
                    '<button type="button" class="btn btn-sm btn-outline-info me-1" data-caccion="historial" data-id="' + c.id + '" title="Historial"><i class="fa fa-history"></i></button>' +
                    '<button type="button" class="btn btn-sm btn-warning me-1" data-caccion="editar" data-id="' + c.id + '" title="Editar"><i class="fa fa-pen"></i></button>' +
                    '<button type="button" class="btn btn-sm btn-outline-danger" data-caccion="eliminar" data-id="' + c.id + '" title="Eliminar"><i class="fa fa-trash"></i></button>' +
                '</td></tr>';
        });
        html += '</tbody></table>';
        el('tabla-clientes').innerHTML = tablaResponsiva(html);
    }

    function prepararFormCliente(cliente) {
        var form = el('form-cliente');
        form.reset();
        limpiarAlertasModal('form-cliente');
        // El aviso de duplicados es del intento anterior: al abrir el modal
        // vuelve a estar limpio.
        var duplicados = el('cliente-duplicados');
        if (duplicados) { duplicados.hidden = true; duplicados.innerHTML = ''; }
        el('cliente-id').value = cliente ? cliente.id : '';
        el('modal-cliente-titulo').textContent = cliente ? 'Editar cliente' : 'Nuevo cliente';
        if (cliente) {
            var n = cliente.nombres || ''; var a = cliente.apellidos || '';
            if (el('cliente-nombres')) el('cliente-nombres').value = n;
            if (el('cliente-apellidos')) el('cliente-apellidos').value = a;
            if (el('cliente-nombre')) el('cliente-nombre').value = nombreCliente(cliente);
            el('cliente-telefono').value = cliente.telefono || '';
            el('cliente-email').value = cliente.email || '';
            el('cliente-direccion').value = cliente.direccion || '';
            if (el('cliente-rango')) el('cliente-rango').value = cliente.rango || '';
        }
    }

    /**
     * Dibuja el aviso de posibles clientes duplicados.
     *
     * El backend responde 409 con `datos.posibles_duplicados`: la lista de
     * clientes que coinciden por correo (misma parte local), por teléfono o
     * por nombre parecido. NO es un error de validación: el administrador
     * revisa la lista y decide. Por eso el aviso va en su propio bloque y no
     * en la caja de errores del formulario.
     *
     * "Crear igual" reintenta el alta con `forzar: true`, que es la forma de
     * decirle al backend "es otra persona, no me lo bloquees".
     *
     * @returns {boolean} true si el error era de duplicados (y ya se mostró)
     */
    function mostrarPosiblesDuplicados(err) {
        var cont = el('cliente-duplicados');
        if (!cont || !err || err.code !== 'POSIBLE_DUPLICADO') return false;
        // Sin js/core/duplicados.js el aviso no se puede dibujar: se devuelve
        // false y el error cae en el mensaje genérico del formulario.
        if (typeof App === 'undefined' || !App.Duplicados) return false;

        var candidatos = (err.datos && err.datos.posibles_duplicados) || [];

        cont.innerHTML = App.Duplicados.panelDuplicados(candidatos, err.message);
        cont.hidden = false;

        var btnForzar = cont.querySelector('[data-accion="forzar-duplicado"]');
        if (btnForzar) {
            btnForzar.addEventListener('click', function () {
                cont.hidden = true;
                cont.innerHTML = '';
                guardarCliente(true);
            });
        }

        var btnDescartar = cont.querySelector('[data-accion="descartar-duplicados"]');
        if (btnDescartar) {
            btnDescartar.addEventListener('click', function () {
                cont.hidden = true;
                cont.innerHTML = '';
            });
        }

        return true;
    }

    function hvUnwrap(payload) {
        if (!payload || typeof payload !== 'object') return payload;
        if (payload.data && typeof payload.data === 'object' && (payload.data.cliente || payload.data.vehiculos || payload.data.vehiculo || payload.data.historial || payload.data.citas || payload.data.servicios)) {
            return payload.data;
        }
        return payload;
    }

    function verHistorial(id) {
        API.get('/api/clientes/' + encodeURIComponent(id) + '/historial', { token: true })
            .then(function (h) {
                var titulo = el('modal-historial-titulo');
                if (titulo) titulo.innerHTML = '<i class="fa fa-history me-2"></i>Historial del cliente';
                el('historial-contenido').innerHTML = renderHistorial(hvUnwrap(h));
                abrirModal('modal-historial');
            })
            .catch(function (err) {
                mostrarError(el('clientes-alertas'), err.message || 'No se pudo cargar el historial.');
            });
    }

    function renderHistorial(h) {
        h = h || {};
        var cliente = h.cliente || {};
        var vehiculos = h.vehiculos || [];
        var citas = h.citas || [];
        var servicios = h.servicios || [];
        var consumos = h.consumos || [];
        var vehPorId = {};
        vehiculos.forEach(function (v) { vehPorId[v.id] = v; });
        var totalAcum = 0;
        servicios.forEach(function (s) {
            var t = hvNum(s.mano_obra);
            consumos.forEach(function (c) { if (String(c.id_servicio) === String(s.id)) t += hvNum(c.cantidad) * hvNum(c.precio_unitario); });
            totalAcum += t;
        });

        var html = '<div class="border rounded p-3 mb-3 bg-light">' +
            '<h6 class="mb-1"><i class="fa fa-user me-2"></i>' + esc(hvTexto(nombreCliente(cliente), 'Cliente')) + '</h6>' +
            '<div class="small text-muted">ID: ' + esc(cliente.id != null ? '#' + cliente.id : '—') +
            ' · Teléfono: ' + esc(hvTexto(cliente.telefono)) + ' · Email: ' + esc(hvTexto(cliente.email)) +
            ' · Dirección: ' + esc(hvTexto(cliente.direccion)) + '</div>' +
            '<div class="small text-muted mt-1">Historial detallado del cliente, separado por citas y servicios (todos sus vehículos).</div>' +
            '</div>' +
            '<div class="row g-2 small mb-3">' +
            hvBox('Vehículos', String(vehiculos.length)) +
            hvBox('Citas registradas', String(citas.length)) +
            hvBox('Servicios/revisiones', String(servicios.length)) +
            hvBox('Costo total acumulado', monedaBs(totalAcum)) +
            '</div>';

        html += '<h6 class="text-primary mb-2"><i class="fa fa-car me-2"></i>Vehículos del cliente</h6>';
        if (vehiculos.length) {
            html += '<ul class="list-group mb-3">';
            vehiculos.forEach(function (v) {
                html += '<li class="list-group-item d-flex justify-content-between align-items-center gap-2">' +
                    '<span><strong>' + esc(etiquetaVehiculo(v)) + '</strong> <small class="text-muted">(ID #' + esc(String(v.id)) + ', Año: ' + esc(v.anio != null ? String(v.anio) : '—') + ', Color: ' + esc(hvTexto(v.color)) + ')</small></span>' +
                    (v.foto_url ? '<img src="' + esc(v.foto_url) + '" alt="Foto del vehículo" style="max-height:48px;border-radius:4px;">' : '') +
                    '</li>';
            });
            html += '</ul>';
        } else {
            html += '<p class="text-muted small">Sin vehículos registrados.</p>';
        }

        if (!citas.length && !servicios.length) {
            html += '<div class="alert alert-warning mb-0"><strong>No se encontraron citas ni servicios para este cliente.</strong></div>';
            return html;
        }
        html += hvRenderSecciones(h, { vehPorId: vehPorId });
        return html;
    }

    function hvNormalizarVehiculoHistorial(payload) {
        if (!payload || typeof payload !== 'object') return { vehiculo: {}, citas: [], servicios: [], consumos: [] };
        var data = payload;
        if (payload.data && typeof payload.data === 'object' && (payload.data.vehiculo || payload.data.historial || payload.data.citas || payload.data.servicios)) {
            data = payload.data;
        }
        // Flat shape: { vehiculo, citas, servicios, consumos }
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
            var citas = [], servicios = [], consumos = [], citaVistas = {};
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
                    (Array.isArray(sitem.consumos) ? sitem.consumos : []).forEach(function (c) {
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

    function verHistorialVehiculo(id) {
        var titulo = el('modal-historial-titulo');
        if (titulo) titulo.innerHTML = '<i class="fa fa-history me-2"></i>Historial detallado del vehículo';
        el('historial-contenido').innerHTML = '<div class="text-center text-muted py-4"><div class="spinner-border text-primary" role="status"></div><p class="mt-2 mb-0">Cargando historial detallado del vehículo...</p></div>';
        abrirModal('modal-historial');
        API.get('/api/vehiculos/' + encodeURIComponent(id) + '/historial', { token: true })
            .then(function (h) {
                el('historial-contenido').innerHTML = renderHistorialVehiculo(hvNormalizarVehiculoHistorial(h));
            })
            .catch(function (err) {
                el('historial-contenido').innerHTML = '<div class="alert alert-danger mb-0">' + esc(err.message || 'No se pudo cargar el historial del vehículo.') + '</div>';
            });
    }

    function hvNum(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }
    function hvTexto(v, fb) { if (v == null) return fb == null ? '—' : fb; var s = String(v).trim(); return s ? s : (fb == null ? '—' : fb); }
    function hvIso(v) {
        if (!v) return '';
        var s = String(v), m = s.match(/^(\d{4}-\d{2}-\d{2})/);
        if (m) return m[1];
        var d = new Date(s); if (isNaN(d.getTime())) return '';
        function p(n){ return String(n).padStart(2,'0'); }
        return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());
    }
    function hvFecha(v) { if (!v) return 'Sin fecha'; return (U && U.fechaLegible) ? U.fechaLegible(v) : String(v); }
    function hvHora(v) { if (!v) return 'Sin hora'; return (U && U.aHoraLegible) ? U.aHoraLegible(v) : String(v); }
    function hvDur(v) { if (v == null || v === '') return '—'; return (U && U.duracionLegible) ? U.duracionLegible(v) : String(v); }
    function hvHoras(v) { var n = hvNum(v); if (!n) return 'No registrado'; return (U && U.horasLegible) ? U.horasLegible(v) : (n + ' h'); }
    function hvDT(v) {
        if (!v) return '—';
        var d = new Date(v); if (isNaN(d.getTime())) return hvTexto(v);
        function p(n){ return String(n).padStart(2,'0'); }
        return p(d.getDate())+'/'+p(d.getMonth()+1)+'/'+d.getFullYear()+' '+p(d.getHours())+':'+p(d.getMinutes());
    }
    function hvBadgeConcluida(s) {
        if (s && s.concluido_at) return '<span class="badge bg-success">Concluida</span> <small class="text-muted">(' + esc(hvDT(s.concluido_at)) + ')</small>';
        var mo = hvNum(s && s.mano_obra), tt = hvNum(s && s.tiempo_trabajo);
        if (mo > 0 || tt > 0) return '<span class="badge bg-primary">Atendida / con trabajo registrado</span>';
        return '<span class="badge bg-warning text-dark">Pendiente / sin cierre registrado</span>';
    }
    function hvDetalleRepuesto(c) {
        var partes = [];
        if (c.repuesto_nro_parte) partes.push('Nro. parte: ' + hvTexto(c.repuesto_nro_parte));
        if (c.repuesto_marca) partes.push('Marca repuesto: ' + hvTexto(c.repuesto_marca));
        var car = c.repuesto_modelo_aplica || c.repuesto_tamano;
        if (car) partes.push('Características/modelo aplica: ' + hvTexto(car));
        if (c.repuesto_tamano && c.repuesto_modelo_aplica && c.repuesto_tamano !== c.repuesto_modelo_aplica) partes.push('Tamaño/medida: ' + hvTexto(c.repuesto_tamano));
        if (c.repuesto_unidad_medida) partes.push('Unidad: ' + hvTexto(c.repuesto_unidad_medida));
        if (c.id_repuesto != null) partes.push('ID repuesto: #' + c.id_repuesto);
        return partes.length ? '<div class="small text-muted mt-1">' + esc(partes.join(' · ')) + '</div>' : '';
    }
    function hvBox(label, value) {
        return '<div class="col-md-6 col-lg-4"><div class="border rounded p-2 h-100 bg-white"><div class="text-muted small">' + esc(label) + '</div><div><strong>' + esc(value) + '</strong></div></div></div>';
    }
    function hvTablaInsumos(ins) {
        if (!ins || !ins.length) return '<p class="text-muted small mb-0">No se registraron insumos o repuestos para este servicio.</p>';
        var ti = '<table class="table table-sm align-middle mb-0"><thead class="table-light"><tr>' +
            '<th>#</th><th>Insumo / repuesto (detalle)</th><th>Cantidad</th><th>P. unitario</th><th class="text-end">Subtotal</th></tr></thead><tbody>';
        var totalIns = 0;
        ins.forEach(function (c, i) {
            var cant = hvNum(c.cantidad), pu = hvNum(c.precio_unitario), sub = cant * pu;
            totalIns += sub;
            var nombre = hvTexto(c.repuesto_nombre, '') || ('Insumo #' + hvTexto(c.id_repuesto, '?'));
            ti += '<tr><td class="text-muted">' + (i + 1) + '</td><td><strong>' + esc(nombre) + '</strong>' + hvDetalleRepuesto(c) + '</td>' +
                '<td>' + esc(cant ? String(cant) : '—') + '</td><td>' + monedaBs(pu) + '</td><td class="text-end"><strong>' + monedaBs(sub) + '</strong></td></tr>';
        });
        ti += '<tr class="table-light"><td colspan="4" class="text-end"><strong>Total insumos/repuestos</strong></td><td class="text-end"><strong>' + monedaBs(totalIns) + '</strong></td></tr></tbody></table>';
        return tablaResponsiva(ti);
    }
    function hvServicioCard(s, consumos, citasPorId, vehiculoLabel) {
        var ins = (consumos || []).filter(function (c) { return String(c.id_servicio) === String(s.id); });
        var mo = hvNum(s.mano_obra), totalIns = 0;
        ins.forEach(function (c) { totalIns += hvNum(c.cantidad) * hvNum(c.precio_unitario); });
        var total = mo + totalIns;
        var cita = s.id_cita != null ? citasPorId[String(s.id_cita)] : null;
        var vinc = s.id_cita != null ? ('#' + s.id_cita + (cita ? (' · ' + hvFecha(cita.fecha) + ' ' + hvHora(cita.hora) + ' · ' + hvTexto(cita.estado)) : '')) : 'No vinculada';
        var html = '<article class="border rounded p-3 mb-3 bg-white">' +
            '<div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">' +
            '<div><h6 class="mb-1"><i class="fa fa-wrench text-primary me-2"></i>Servicio / reparación / revisión</h6><div>' + hvBadgeConcluida(s) + '</div></div>' +
            '<div class="text-end"><div class="small text-muted">Costo total del servicio</div><div class="fs-5"><strong>' + monedaBs(total) + '</strong></div></div></div>' +
            '<div class="mb-2"><strong>Descripción del trabajo:</strong><div>' + esc(hvTexto(s.descripcion, 'Sin descripción registrada')) + '</div></div>' +
            '<div class="row g-2 small mb-3">' +
            hvBox('ID servicio', s.id != null ? '#' + s.id : '—') +
            hvBox('Fecha', hvFecha(s.fecha)) +
            (vehiculoLabel ? hvBox('Vehículo', vehiculoLabel) : '') +
            hvBox('Cita vinculada', vinc) +
            hvBox('Tiempo de trabajo', hvHoras(s.tiempo_trabajo)) +
            hvBox('Mano de obra', monedaBs(mo)) +
            hvBox('Costo insumos/repuestos', monedaBs(totalIns)) +
            hvBox('Costo total del servicio', monedaBs(total)) +
            '</div>' +
            '<div class="small fw-semibold mb-1">Repuestos e insumos usados (detalle completo)</div>' + hvTablaInsumos(ins) +
            '</article>';
        return html;
    }
    function hvCitaCard(c, serviciosPorCita, vehiculoLabel) {
        var vinculados = serviciosPorCita[String(c.id)] || [];
        var vinc = vinculados.length ? ('Servicios vinculados: #' + vinculados.map(function (s) { return s.id; }).join(', #')) : 'Sin servicio vinculado registrado';
        return '<article class="border rounded p-3 mb-3 bg-light">' +
            '<div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">' +
            '<div><h6 class="mb-1"><i class="fa fa-calendar-check text-primary me-2"></i>Cita</h6></div>' +
            '<div>' + ((U && U.badgeEstado) ? U.badgeEstado(c.estado) : esc(hvTexto(c.estado))) + '</div></div>' +
            '<div class="row g-2 small">' +
            hvBox('ID cita', c.id != null ? '#' + c.id : '—') +
            hvBox('Fecha', hvFecha(c.fecha)) +
            hvBox('Hora', hvHora(c.hora)) +
            (vehiculoLabel ? hvBox('Vehículo', vehiculoLabel) : '') +
            hvBox('Duración estimada', hvDur(c.duracion_minutos)) +
            hvBox('Vinculación', vinc) +
            '</div>' +
            '<div class="mt-2"><strong>Motivo / descripción:</strong><div>' + esc(hvTexto(c.descripcion, 'Sin descripción registrada')) + '</div></div>' +
            '</article>';
    }
    /**
     * Orden del historial: más reciente primero.
     *
     * Se compara primero la fecha ISO y después la hora, porque dos registros
     * pueden compartir día. Los registros SIN fecha van al final: no se sabe
     * cuándo ocurrieron, así que no pueden encabezar la lista.
     */
    function hvOrdenHistorial(a, b) {
        var fa = hvIso(a && a.fecha), fb = hvIso(b && b.fecha);
        if (fa !== fb) return fa < fb ? 1 : -1;
        var ha = String((a && a.hora) || ''), hb = String((b && b.hora) || '');
        if (ha !== hb) return ha < hb ? 1 : -1;
        return hvNum(b && b.id) - hvNum(a && a.id);
    }

    /**
     * Acordeón del historial: cada bloque ("Citas", "Servicios") se abre y se
     * cierra con su botón.
     *
     * El listener va delegado en document porque el contenido del modal se
     * reemplaza con innerHTML en cada consulta: si se atara al botón, cada
     * render perdería el handler. El identificador lleva un contador para que
     * dos renders seguidos no compartan id.
     */
    var hvSecuenciaHistorial = 0;

    document.addEventListener('click', function (e) {
        var t = e.target;
        var btn = (t && t.closest) ? t.closest('[data-hist-toggle]') : null;
        if (!btn) return;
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
    });

    /** Botón de bloque del historial (con su contador) y panel colapsable. */
    function hvSeccionHistorial(icono, titulo, cantidad, cuerpo, vacio) {
        var id = 'hv-hist-' + (++hvSecuenciaHistorial);
        return '<section class="mb-4">' +
            '<button type="button" class="btn btn-outline-primary w-100 d-flex justify-content-between align-items-center text-start" data-hist-toggle="' + id + '" aria-expanded="false" aria-controls="' + id + '">' +
            '<span><i class="fa ' + icono + ' me-2"></i>' + titulo + '</span>' +
            '<span class="d-flex align-items-center gap-2"><span class="badge bg-secondary">' + cantidad + '</span><i class="fa fa-chevron-down"></i></span>' +
            '</button>' +
            '<div id="' + id + '" class="mt-3" hidden>' + (cantidad ? cuerpo : '<p class="text-muted small mb-0">' + vacio + '</p>') + '</div>' +
            '</section>';
    }

    /**
     * Historial separado por TIPO: un bloque de citas y otro de servicios.
     *
     * ANTES se agrupaba por fecha y dentro de cada fecha se mezclaban citas y
     * servicios, así que responder "¿cuántas citas tuvo este cliente?" exigía
     * contar a ojo entre tarjetas de dos clases distintas. Ahora cada tipo tiene
     * su bloque y su contador, y dentro de cada bloque el orden es del más
     * reciente al más antiguo.
     */
    function hvRenderSecciones(h, opts) {
        var citas = (h.citas || []).slice().sort(hvOrdenHistorial);
        var servicios = (h.servicios || []).slice().sort(hvOrdenHistorial);
        var consumos = h.consumos || [];
        var vehPorId = (opts && opts.vehPorId) || {};
        var citasPorId = {};
        citas.forEach(function (c) { if (c && c.id != null) citasPorId[String(c.id)] = c; });
        var serviciosPorCita = {};
        servicios.forEach(function (s) { if (s && s.id_cita != null) { var k = String(s.id_cita); serviciosPorCita[k] = serviciosPorCita[k] || []; serviciosPorCita[k].push(s); } });

        var htmlCitas = '';
        citas.forEach(function (c) {
            var vv = vehPorId[c.id_vehiculo];
            htmlCitas += hvCitaCard(c, serviciosPorCita, vv ? etiquetaVehiculo(vv) : (c.id_vehiculo != null ? ('Vehículo #' + c.id_vehiculo) : ''));
        });

        var htmlServicios = '';
        servicios.forEach(function (s) {
            var vv = vehPorId[s.id_vehiculo];
            htmlServicios += hvServicioCard(s, consumos, citasPorId, vv ? etiquetaVehiculo(vv) : (s.id_vehiculo != null ? ('Vehículo #' + s.id_vehiculo) : ''));
        });

        return hvSeccionHistorial('fa-calendar-check', 'Citas', citas.length, htmlCitas, 'Sin citas registradas.') +
            hvSeccionHistorial('fa-wrench', 'Servicios', servicios.length, htmlServicios, 'Sin servicios registrados.');
    }

    function renderHistorialVehiculo(h) {
        h = hvNormalizarVehiculoHistorial(h || {});
        var v = h.vehiculo || {};
        var citas = h.citas || [];
        var servicios = h.servicios || [];
        var consumos = h.consumos || [];
        var dueno = clientePorId(v.id_cliente);
        var titulo = etiquetaVehiculo(v);
        var totalAcum = 0;
        servicios.forEach(function (s) {
            var t = hvNum(s.mano_obra);
            consumos.forEach(function (c) { if (String(c.id_servicio) === String(s.id)) t += hvNum(c.cantidad) * hvNum(c.precio_unitario); });
            totalAcum += t;
        });

        var html = '<div class="border rounded p-3 mb-3 bg-light"><div class="d-flex align-items-start gap-3">' +
            (v.foto_url ? '<img src="' + esc(v.foto_url) + '" alt="Foto del vehículo" style="width:72px;height:72px;object-fit:cover;border-radius:8px;">' : '<div class="bg-white border rounded d-flex align-items-center justify-content-center" style="width:72px;height:72px;"><i class="fa fa-car text-muted"></i></div>') +
            '<div><h6 class="mb-1">' + esc(titulo) + '</h6><div class="small text-muted">' +
            'ID: ' + esc(v.id != null ? '#' + v.id : '—') + ' · Placa: ' + esc(hvTexto(v.placa)) + ' · Marca/Modelo: ' + esc(hvTexto([v.marca, v.modelo].filter(Boolean).join(' '))) +
            ' · Año: ' + esc(v.anio != null ? String(v.anio) : '—') + ' · Color: ' + esc(hvTexto(v.color)) +
            ' · Dueño: ' + esc(dueno ? nombreCliente(dueno) : (v.id_cliente != null ? ('Cliente #' + v.id_cliente) : '—')) +
            '</div><div class="small text-muted">Historial detallado, normalizado y separado por citas y servicios.</div></div></div></div>';

        html += '<div class="row g-2 small mb-3">' +
            hvBox('Citas registradas', String(citas.length)) +
            hvBox('Servicios/revisiones', String(servicios.length)) +
            hvBox('Líneas de insumo/repuesto', String(consumos.length)) +
            hvBox('Costo total acumulado', monedaBs(totalAcum)) +
            '</div>';
        html += hvRenderSecciones(h, {});
        return html;
    }

    /* ================= VEHÍCULOS ================= */

    var vehiculosOffset = 0;
    var vehiculosLimite = 10;
    var vehiculosFiltro = "";
    var vehiculosRequestSeq = 0;
    var vehiculosDebounce = null;

    function cargarVehiculos() {
        var seq = ++vehiculosRequestSeq;
        var path = '/api/vehiculos?limit=' + vehiculosLimite + '&offset=' + vehiculosOffset +
            (vehiculosFiltro ? '&buscar=' + encodeURIComponent(vehiculosFiltro) : '');
        API.get(path, { token: true })
            .then(function (payload) {
                // Typing fires one request per keystroke. Responses can arrive out
                // of order, so only the newest request is allowed to touch the DOM.
                if (seq !== vehiculosRequestSeq) return;
                var n = U.normalizarLista(payload);
                renderTablaVehiculos(n.lista);
                paginador(el('paginacion-vehiculos'), n.meta, function (off) {
                    clearTimeout(vehiculosDebounce);
                    vehiculosOffset = off;
                    cargarVehiculos();
                });
            })
            .catch(function (err) {
                if (seq !== vehiculosRequestSeq) return;
                el('tabla-vehiculos').innerHTML = '<p class="text-muted">No se pudieron cargar los vehículos.</p>';
                mostrarError(el('vehiculos-alertas'), err.message || 'Error al cargar vehículos.');
            });
    }

    function renderTablaVehiculos(lista) {
        var datos = lista || [];
        if (!datos || datos.length === 0) {
            el('tabla-vehiculos').innerHTML = '<p class="text-muted">No hay vehículos.</p>';
            return;
        }
        var html = '<table class="table table-hover align-middle mb-0">' +
            '<thead class="table-light"><tr>' +
            '<th scope="col">Placa</th><th scope="col">Marca / Modelo</th>' +
            '<th scope="col">Año</th><th scope="col">Color</th><th scope="col">Dueño</th>' +
            '<th scope="col">Foto</th>' +
            '<th scope="col" class="text-end">Acciones</th>' +
            '</tr></thead><tbody>';
        datos.forEach(function (v) {
            var dueno = clientePorId(v.id_cliente);
            html += '<tr>' +
                '<td><strong>' + esc(v.placa) + '</strong></td>' +
                '<td>' + esc([v.marca, v.modelo].filter(Boolean).join(' ') || '—') + '</td>' +
                '<td>' + esc(v.anio != null ? String(v.anio) : '—') + '</td>' +
                '<td>' + esc(v.color || '—') + '</td>' +
                '<td>' + esc(dueno ? nombreCliente(dueno) : '—') + '</td>' +
                '<td>' + (v.foto_url ? '<img src="' + esc(v.foto_url) + '" alt="Foto" style="max-height:48px;border-radius:4px;">' : '<span class="text-muted">—</span>') + '</td>' +
                '<td class="text-end text-nowrap">' +
                    '<button type="button" class="btn btn-sm btn-outline-info me-1" data-vaccion="historial" data-id="' + v.id + '" title="Historial del vehículo"><i class="fa fa-history"></i></button>' +
                    '<button type="button" class="btn btn-sm btn-warning me-1" data-vaccion="editar" data-id="' + v.id + '" title="Editar"><i class="fa fa-pen"></i></button>' +
                    '<button type="button" class="btn btn-sm btn-outline-danger" data-vaccion="eliminar" data-id="' + v.id + '" title="Eliminar"><i class="fa fa-trash"></i></button>' +
                '</td></tr>';
        });
        html += '</tbody></table>';
        el('tabla-vehiculos').innerHTML = tablaResponsiva(html);
    }

    /**
     * Select de marca + input de escape ("Otra marca").
     * Se conecta una sola vez al cargar la pagina; `prepararFormVehiculo` lo
     * reutiliza para abrir el modal en alta o en edicion.
     */
    var marcaVehiculo = (typeof MarcaVehiculo !== 'undefined')
        ? MarcaVehiculo.conectar('vehiculo-marca', 'vehiculo-marca-otra')
        : null;

    function prepararFormVehiculo(vehiculo) {
        var form = el('form-vehiculo');
        form.reset();
        limpiarAlertasModal('form-vehiculo');
        el('vehiculo-id').value = vehiculo ? vehiculo.id : '';
        popularClientes(el('vehiculo-cliente'), vehiculo ? vehiculo.id_cliente : null);
        el('modal-vehiculo-titulo').textContent = vehiculo ? 'Editar vehículo' : 'Nuevo vehículo';
        if (vehiculo) {
            el('vehiculo-placa').value = vehiculo.placa || '';
            el('vehiculo-modelo').value = vehiculo.modelo || '';
            el('vehiculo-anio').value = vehiculo.anio != null ? String(vehiculo.anio) : '';
            el('vehiculo-color').value = vehiculo.color || '';
            // La marca se resuelve con el helper: si el vehiculo guardado tiene
            // una marca fuera del catalogo, cae en "Otra marca" y conserva el texto.
            if (marcaVehiculo) marcaVehiculo.seleccionar(vehiculo.marca || '');
        } else if (marcaVehiculo) {
            marcaVehiculo.refrescar();
        }
    }

    var inputVehBuscar = el('vehiculos-buscar');
    if (inputVehBuscar) {
        inputVehBuscar.addEventListener('input', function () {
            vehiculosFiltro = this.value || '';
            vehiculosOffset = 0;
            clearTimeout(vehiculosDebounce);
            vehiculosDebounce = setTimeout(cargarVehiculos, 180);
        });
    }


    /* ================= SERVICIOS (órdenes) ================= */

    var serviciosOffset = 0;
    var serviciosLimite = 10;
    var serviciosFiltro = '';
    var serviciosUltimaLista = [];

    function cargarServicios() {
        // El estado se resuelve en el backend: esta pestaña sólo baja
        // `serviciosLimite` filas, así que filtrar acá mentiría apenas hubiera más
        // órdenes que las que entran en pantalla.
        var estado = el('filtro-servicio-estado').value;
        var path = '/api/servicios?limit=' + serviciosLimite + '&offset=' + serviciosOffset +
            (estado ? '&estado=' + encodeURIComponent(estado) : '');
        API.get(path, { token: true })
            .then(function (payload) {
                var n = U.normalizarLista(payload);
                serviciosUltimaLista = n.lista;
                renderTablaServicios(n.lista);
                paginador(el('paginacion-servicios'), n.meta, function (off) {
                    serviciosOffset = off;
                    cargarServicios();
                });
            })
            .catch(function (err) {
                el('tabla-servicios').innerHTML = '<p class="text-muted">No se pudieron cargar las órdenes.</p>';
                mostrarError(el('servicios-alertas'), err.message || 'Error al cargar servicios.');
            });
    }

    function renderTablaServicios(lista) {
        var datos = lista || [];
        var filtro = (serviciosFiltro || '').toLowerCase().trim();
        if (filtro) {
            datos = datos.filter(function (s) {
                var v = vehiculoPorId(s.id_vehiculo);
                var dueno = v ? clientePorId(v.id_cliente) : null;
                var texto = [s.id, v && v.placa, dueno && nombreCliente(dueno), s.descripcion].filter(Boolean).join(' ').toLowerCase();
                return texto.indexOf(filtro) !== -1;
            });
        }
        if (!datos || datos.length === 0) {
            el('tabla-servicios').innerHTML = '<p class="text-muted">No hay órdenes de servicio.</p>';
            return;
        }
        var html = '<table class="table table-hover align-middle mb-0">' +
            '<thead class="table-light"><tr>' +
            '<th scope="col">Fecha</th><th scope="col">Vehículo</th>' +
            '<th scope="col">Descripción</th><th scope="col">Mano de obra</th>' +
            '<th scope="col">Tiempo</th>' +
            '<th scope="col" class="text-end">Acciones</th>' +
            '</tr></thead><tbody>';
        datos.forEach(function (s) {
            var v = vehiculoPorId(s.id_vehiculo);
            var cerrada = s.concluido_at != null;
            html += '<tr>' +
                '<td>' + esc(fechaCorta(s.fecha)) +
                '</td>' +
                '<td>' + esc(etiquetaVehiculo(v)) + '</td>' +
                '<td>' + esc(s.descripcion || '—') + '</td>' +
                '<td>' + monto(s.mano_obra) + '</td>' +
                '<td>' + (s.tiempo_trabajo != null && s.tiempo_trabajo !== '' ? esc(U.horasLegible(s.tiempo_trabajo) || '0 h') : '—') + '</td>' +
                '<td class="text-end text-nowrap">' +
                    '<button type="button" class="btn btn-sm btn-warning me-1" data-saccion="editar" data-id="' + s.id + '" title="Editar orden"><i class="bi bi-pencil"></i></button>' +
                    '<div class="dropdown d-inline-block">' +
                        '<button type="button" class="btn btn-sm btn-outline-secondary dropdown-toggle" data-bs-toggle="dropdown" aria-expanded="false" title="Más acciones"><i class="bi bi-three-dots"></i> Más</button>' +
                        '<ul class="dropdown-menu dropdown-menu-end shadow-sm">' +
                            '<li><h6 class="dropdown-header text-uppercase">Trabajo</h6></li>' +
                            '<li><button type="button" class="dropdown-item" data-saccion="editar" data-id="' + s.id + '"><i class="bi bi-pencil-square me-2 text-warning"></i>Editar orden</button></li>' +
                            (cerrada
                                ? '<li><button type="button" class="dropdown-item" data-saccion="reabrir" data-id="' + s.id + '"><i class="bi bi-arrow-counterclockwise me-2 text-warning"></i>Reabrir orden</button></li>'
                                : '<li><button type="button" class="dropdown-item text-success" data-saccion="concluir" data-id="' + s.id + '"><i class="bi bi-check2-circle me-2"></i>Concluir trabajo</button></li>') +
                            '<li><hr class="dropdown-divider"></li>' +
                            '<li><h6 class="dropdown-header text-uppercase">Repuestos usados</h6></li>' +
                            '<li><button type="button" class="dropdown-item" data-saccion="consumo" data-id="' + s.id + '"><i class="bi bi-cart-plus me-2 text-secondary"></i>Registrar consumo</button></li>' +
                            '<li><button type="button" class="dropdown-item" data-saccion="consumos" data-id="' + s.id + '"><i class="bi bi-list-ul me-2 text-primary"></i>Ver consumos</button></li>' +
                            '<li><hr class="dropdown-divider"></li>' +
                            '<li><h6 class="dropdown-header text-uppercase">Costo y recibo</h6></li>' +
                            '<li><button type="button" class="dropdown-item" data-saccion="costo" data-id="' + s.id + '"><i class="bi bi-calculator me-2 text-info"></i>Ver costo</button></li>' +
                            '<li><button type="button" class="dropdown-item" data-saccion="recibo-imprimir" data-id="' + s.id + '"' + (cerrada ? '' : ' disabled title="Concluí el trabajo para poder generar el recibo"') + '><i class="bi bi-printer me-2 text-success"></i>Ver e imprimir recibo</button></li>' +
                            '<li><button type="button" class="dropdown-item" data-saccion="recibo-descargar" data-id="' + s.id + '"' + (cerrada ? '' : ' disabled title="Concluí el trabajo para poder generar el recibo"') + '><i class="bi bi-download me-2 text-success"></i>Descargar recibo</button></li>' +
                            '<li><hr class="dropdown-divider"></li>' +
                            '<li><button type="button" class="dropdown-item text-danger" data-saccion="eliminar" data-id="' + s.id + '"><i class="bi bi-trash me-2"></i>Eliminar orden</button></li>' +
                        '</ul>' +
                    '</div>' +
                '</td></tr>';
        });
        html += '</tbody></table>';
        el('tabla-servicios').innerHTML = tablaResponsiva(html);
    }

    /** Descarga el recibo (PDF) de una orden de servicio. */
    function descargarRecibo(id) {
        limpiarMensajes(el('servicios-alertas'));
        mostrarInfo(el('servicios-alertas'), 'Generando el recibo…');
        pedirRecibo(id, 0, 'descargar');
    }

    /** Abre el recibo (PDF) en pestaña nueva para verlo e imprimirlo. */
    function abrirRecibo(id) {
        limpiarMensajes(el('servicios-alertas'));
        mostrarInfo(el('servicios-alertas'), 'Generando el recibo…');
        pedirRecibo(id, 0, 'abrir');
    }

    /**
     * Pide el recibo (PDF) con reintento: un corte de red transitorio se
     * reintenta UNA vez antes de mostrar el mensaje final.
     * @param {number|string} id
     * @param {number} intento 0 = primero, 1 = reintento
     * @param {'descargar'|'abrir'} modo qué hacer con el blob
     */
    function pedirRecibo(id, intento, modo) {
        var url = API.base + '/api/servicios/' + encodeURIComponent(id) + '/recibo';
        fetch(url, { headers: { 'Authorization': 'Bearer ' + API.token } })
            .then(function (res) {
                if (!res.ok) {
                    return res.json().then(function (j) {
                        throw new Error((j && j.error && j.error.message) || ('Error ' + res.status));
                    });
                }
                return res.blob();
            })
            .then(function (blob) {
                limpiarMensajes(el('servicios-alertas'));
                if (modo === 'abrir') {
                    var objectUrl = URL.createObjectURL(blob);
                    var ventana = window.open(objectUrl, '_blank');
                    if (!ventana) {
                        URL.revokeObjectURL(objectUrl);
                        mostrarError(el('servicios-alertas'), 'El navegador bloqueó la ventana. Permití ventanas emergentes e intentá de nuevo.');
                    }
                } else {
                    var a = document.createElement('a');
                    a.href = URL.createObjectURL(blob);
                    a.download = 'recibo-servicio-' + id + '.pdf';
                    document.body.appendChild(a);
                    a.click();
                    setTimeout(function () {
                        URL.revokeObjectURL(a.href);
                        a.remove();
                    }, 1000);
                }
            })
            .catch(function (err) {
                // Un TypeError es un fallo de RED (la API nunca respondió):
                // puede ser transitorio, se reintenta una vez.
                if (intento === 0 && err && err.name === 'TypeError') {
                    mostrarInfo(el('servicios-alertas'), 'Se cortó la conexión. Reintentando…');
                    pedirRecibo(id, 1, modo);
                    return;
                }
                limpiarMensajes(el('servicios-alertas'));
                var porDefecto = modo === 'abrir'
                    ? 'No se pudo abrir el recibo. Revisá tu conexión e intentá de nuevo.'
                    : 'No se pudo descargar el recibo. Revisá tu conexión e intentá de nuevo.';
                mostrarError(el('servicios-alertas'), mensajeDeError(err, porDefecto));
            });
    }

    function prepararFormServicio(servicio) {
        var form = el('form-servicio');
        form.reset();
        limpiarAlertasModal('form-servicio');
        el('servicio-id').value = servicio ? servicio.id : '';
        popularVehiculos(el('servicio-vehiculo'), servicio ? servicio.id_vehiculo : null);
        // Visitas del vehículo elegido: al editar, la que ya está vinculada;
        // en una orden nueva, recién queda elegible cuando hay vehículo.
        popularVisitas(
            el('servicio-cita'),
            servicio ? servicio.id_vehiculo : (parseInt(el('servicio-vehiculo').value, 10) || null),
            servicio ? servicio.id_cita : null
        );
        el('modal-servicio-titulo').textContent = servicio ? 'Editar orden de servicio' : 'Nueva orden de servicio';
        if (servicio) {
            el('servicio-descripcion').value = servicio.descripcion || '';
            el('servicio-mano-obra').value = servicio.mano_obra != null ? String(servicio.mano_obra) : '';
            el('servicio-tiempo').value = servicio.tiempo_trabajo != null ? String(servicio.tiempo_trabajo) : '';
            el('servicio-fecha').value = servicio.fecha ? String(servicio.fecha).slice(0, 10) : '';
            var cerrado = servicio.concluido_at != null;
            var campos = form.querySelectorAll('input, select, textarea, button[type="submit"]');
            for (var i = 0; i < campos.length; i++) {
                if (campos[i].id === 'servicio-id') continue;
                campos[i].disabled = cerrado;
            }
            var notas = form.querySelectorAll('.concluida-nota');
            for (var j = 0; j < notas.length; j++) {
                notas[j].remove();
            }
            if (cerrado) {
                var nota = document.createElement('div');
                nota.className = 'alert alert-warning concluida-nota mt-3 mb-0';
                nota.setAttribute('role', 'alert');
                nota.innerHTML = '<i class="bi bi-lock-fill me-2"></i>Esta orden está concluida. Para editarla, reabrila desde el menú "Más".';
                form.querySelector('.modal-body').appendChild(nota);
            }
        } else {
            el('servicio-fecha').value = hoyISO();
        }
    }

    function verCosto(id) {
        API.get('/api/servicios/' + encodeURIComponent(id) + '/costo', { token: true })
            .then(function (costo) {
                el('costo-contenido').innerHTML =
                    '<div class="d-flex justify-content-between align-items-center mb-2">' +
                        '<span class="text-muted">Mano de obra</span><strong>' + monto(costo.mano_obra) + '</strong>' +
                    '</div>' +
                    '<div class="d-flex justify-content-between align-items-center mb-2">' +
                        '<span class="text-muted">Materiales (consumos)</span><strong>' + monto(costo.total_materiales) + '</strong>' +
                    '</div>' +
                    '<hr class="my-2">' +
                    '<div class="d-flex justify-content-between align-items-center mb-2">' +
                        '<span class="text-muted">Precio unitario promedio</span><strong>' + monto(costo.precio_unitario_promedio) + '</strong>' +
                    '</div>' +
                    '<div class="d-flex justify-content-between align-items-center">' +
                        '<span class="text-primary"><strong>Total de la orden</strong></span>' +
                        '<h4 class="text-primary mb-0">' + monto(costo.total_servicio) + '</h4>' +
                    '</div>';
                abrirModal('modal-costo');
            })
            .catch(function (err) {
                mostrarError(el('servicios-alertas'), err.message || 'No se pudo calcular el costo.');
            });
    }

    function verConsumosServicio(servicioId) {
        el('consumos-servicio-id').value = servicioId;

        // Limpia el resumen anterior para no mostrar cifras de otra orden
        // mientras llega la respuesta.
        var campoManoObra = el('consumos-servicio-mano-obra');
        var caja = el('consumos-servicio-resumen');
        if (campoManoObra) campoManoObra.value = '';
        if (caja) caja.innerHTML = '';

        el('modal-consumos-servicio-titulo').innerHTML =
            '<i class="fa fa-list me-2"></i>Consumos de la orden';
        limpiarAlertasModal('modal-consumos-servicio');
        el('consumos-servicio-contenido').innerHTML = '<p class="text-muted">Cargando consumos...</p>';
        abrirModal('modal-consumos-servicio');
        cargarConsumosServicio(servicioId);
    }

    function cargarConsumosServicio(servicioId) {
        var base = '/api/servicios/' + encodeURIComponent(servicioId);

        // Líneas y costo son dos lecturas independientes: van en paralelo y
        // cada una cae por su cuenta, así un fallo en el costo no esconde la
        // tabla de consumos.
        Promise.all([
            API.get(base + '/consumos', { token: true }).catch(function () { return null; }),
            API.get(base + '/costo', { token: true }).catch(function () { return null; })
        ]).then(function (r) {
            var consumos = r[0];
            var costo = r[1];

            // La mano de obra vive en la orden, no en los consumos. Se guarda
            // aparte para poder recalcular el total mientras se editan
            // cantidades, antes de guardar.
            var campoManoObra = el('consumos-servicio-mano-obra');
            if (campoManoObra) {
                campoManoObra.value = costo ? String(num(costo.mano_obra)) : '';
            }

            renderConsumosServicio(consumos ? U.normalizarLista(consumos).lista : null, costo);

            if (!consumos) {
                mostrarError(alertasConsumos(), 'No se pudieron cargar los consumos.');
            }
        });
    }

    /**
     * Redondeo a dos decimales, igual que `redondearMoneda` del backend.
     * Sumar `cantidad * precio` en coma flotante deja restos como
     * 103.99999999999999, y el resumen mostraría centavos fantasma.
     */
    function redondear2(valor) {
        if (!isFinite(valor)) return 0;
        return Math.round((valor + Number.EPSILON) * 100) / 100;
    }

    /**
     * Resumen de costos de la orden. La mano de obra es fija; los materiales
     * salen de los consumos, así que el total se mueve cuando cambia una
     * cantidad.
     */
    function resumenConsumosHtml(manoObra, totalMateriales) {
        return '<div class="consumos-resumen">' +
                '<div class="d-flex justify-content-between align-items-center mb-1">' +
                    '<span class="text-muted">Mano de obra</span>' +
                    '<strong>' + monedaBs(manoObra) + '</strong>' +
                '</div>' +
                '<div class="d-flex justify-content-between align-items-center mb-1">' +
                    '<span class="text-muted">Materiales (consumos)</span>' +
                    '<strong>' + monedaBs(totalMateriales) + '</strong>' +
                '</div>' +
                '<hr class="my-2">' +
                '<div class="d-flex justify-content-between align-items-center">' +
                    '<span class="text-primary"><strong>Total de la orden</strong></span>' +
                    '<h5 class="text-primary mb-0">' + monedaBs(redondear2(manoObra + totalMateriales)) + '</h5>' +
                '</div>' +
                '<p class="text-muted small mb-0 mt-2">La mano de obra es fija. Los materiales se recalculan al cambiar una cantidad y quedan confirmados al guardar.</p>' +
            '</div>';
    }

    /** Suma las cantidades que hay ahora en la tabla y repinta el resumen. */
    function actualizarResumenConsumos() {
        var caja = el('consumos-servicio-resumen');
        var campoManoObra = el('consumos-servicio-mano-obra');

        // Si falta cualquiera de los dos nodos, el HTML servido no es el de
        // este script (caché vieja): no hay resumen que pintar, pero la tabla
        // de consumos tiene que seguir funcionando.
        if (!caja || !campoManoObra) return;

        // Sin la mano de obra del backend no hay total honesto: mostrar solo
        // los materiales haría parecer más barata la orden.
        if (campoManoObra.value === '') return;

        var totalMateriales = 0;
        var inputs = document.querySelectorAll('#consumos-servicio-contenido [data-consumo-cant]');

        for (var i = 0; i < inputs.length; i++) {
            var cantidad = parseInt(inputs[i].value, 10);
            // Una cantidad inválida todavía no se puede guardar; se cuenta como
            // 0 para que el total coincida con el subtotal que muestra la fila.
            if (!isFinite(cantidad) || cantidad < 1) continue;
            totalMateriales += cantidad * num(inputs[i].getAttribute('data-precio'));
        }

        caja.innerHTML = resumenConsumosHtml(num(campoManoObra.value), redondear2(totalMateriales));
    }

    function renderConsumosServicio(lista, costo) {
        var cont = el('consumos-servicio-contenido');
        var caja = el('consumos-servicio-resumen');

        if (!costo && caja) {
            caja.innerHTML =
                '<p class="text-muted mb-0"><i class="fa fa-exclamation-triangle me-1"></i>' +
                'No se pudo calcular el total de la orden.</p>';
        }

        if (lista === null) {
            cont.innerHTML = '<p class="text-muted mb-0">No se pudieron cargar los consumos.</p>';
        } else if (lista.length === 0) {
            cont.innerHTML = '<p class="text-muted mb-0">Esta orden todavía no tiene consumos registrados.</p>';
        } else {
            var html =
                '<table class="table table-sm align-middle mb-0">' +
                    '<thead class="table-light"><tr>' +
                        '<th scope="col">Repuesto / insumo</th>' +
                        '<th scope="col" style="width:110px;">Cantidad</th>' +
                        '<th scope="col">Precio unitario</th>' +
                        '<th scope="col">Subtotal</th>' +
                        '<th scope="col" class="text-end">Acciones</th>' +
                    '</tr></thead><tbody>';

            lista.forEach(function (c) {
                var repuesto = repuestoPorId(c.id_repuesto);
                var nombre = repuesto ? etiquetaRepuesto(repuesto) : 'Repuesto #' + c.id_repuesto;
                var cantidad = num(c.cantidad);
                var precio = num(c.precio_unitario);

                html +=
                    '<tr>' +
                        '<td>' + esc(nombre) + '</td>' +
                        '<td>' +
                            '<input type="number" class="form-control form-control-sm" min="1" step="1" ' +
                                'value="' + cantidad + '" ' +
                                'data-consumo-cant="' + c.id + '" ' +
                                'data-orig="' + cantidad + '" ' +
                                'data-precio="' + precio + '" ' +
                                'aria-label="Cantidad del consumo ' + c.id + '">' +
                        '</td>' +
                        '<td>' + monedaBs(precio) + '</td>' +
                        '<td data-consumo-subtotal="' + c.id + '">' + monedaBs(cantidad * precio) + '</td>' +
                        '<td class="text-end text-nowrap">' +
                            '<button type="button" class="btn btn-sm btn-primary me-1" data-consumo-accion="guardar" data-id="' + c.id + '" disabled title="Guardar cantidad"><i class="fa fa-save"></i></button>' +
                            '<button type="button" class="btn btn-sm btn-outline-danger" data-consumo-accion="quitar" data-id="' + c.id + '" title="Quitar"><i class="fa fa-trash"></i></button>' +
                        '</td>' +
                    '</tr>';
            });

            html += '</tbody></table>';
            cont.innerHTML = tablaResponsiva(html);
        }

        // Se pinta al final: el cálculo lee los inputs, que ya están en el DOM.
        actualizarResumenConsumos();
    }

    /** Refresca el subtotal de una fila y habilita "Guardar" solo si la cantidad cambió. */
    function actualizarFilaConsumo(input) {
        var id = input.getAttribute('data-consumo-cant');
        var original = num(input.getAttribute('data-orig'));
        var precio = num(input.getAttribute('data-precio'));
        var valor = parseInt(input.value, 10);
        var valido = isFinite(valor) && valor >= 1;
        var guardar = document.querySelector('[data-consumo-accion="guardar"][data-id="' + id + '"]');

        if (guardar) {
            guardar.disabled = !valido || valor === original;
        }

        var celda = document.querySelector('[data-consumo-subtotal="' + id + '"]');
        if (celda) {
            celda.textContent = monedaBs((valido ? valor : 0) * precio);
        }

        // El total de la orden depende de esta cantidad, así que se repinta
        // antes de guardar, no después.
        actualizarResumenConsumos();
    }

    function guardarConsumo(id) {
        var input = document.querySelector('[data-consumo-cant="' + id + '"]');
        if (!input) return;

        var cantidad = parseInt(input.value, 10);
        if (!isFinite(cantidad) || cantidad < 1) return;

        limpiarAlertasModal('modal-consumos-servicio');
        var btn = document.querySelector('[data-consumo-accion="guardar"][data-id="' + id + '"]');
        var restaurar = btn ? botonCargando(btn, 'Guardando...') : function () {};

        API.patch('/api/consumos/' + encodeURIComponent(id), { cantidad: cantidad }, { token: true })
            .then(function () {
                restaurar();
                mostrarExito(el('servicios-alertas'), 'Consumo actualizado.');
                refrescarConsumosServicio();
            })
            .catch(function (err) {
                restaurar();
                mostrarError(alertasConsumos(), err.message || 'No se pudo actualizar el consumo.');
                refrescarConsumosServicio();
            });
    }

    function quitarConsumo(id) {
        if (!confirm('¿Quitar este consumo? El stock del repuesto se devolverá automáticamente.')) return;

        limpiarAlertasModal('modal-consumos-servicio');
        var btn = document.querySelector('[data-consumo-accion="quitar"][data-id="' + id + '"]');
        if (btn) btn.disabled = true;

        API.del('/api/consumos/' + encodeURIComponent(id), { token: true })
            .then(function () {
                mostrarExito(el('servicios-alertas'), 'Consumo quitado y stock devuelto.');
                refrescarConsumosServicio();
            })
            .catch(function (err) {
                if (btn) btn.disabled = false;
                mostrarError(alertasConsumos(), err.message || 'No se pudo quitar el consumo.');
                refrescarConsumosServicio();
            });
    }

    function alertasConsumos() {
        return el('modal-consumos-servicio').querySelector('.modal-alertas');
    }

    function refrescarConsumosServicio() {
        var servicioId = el('consumos-servicio-id').value;
        if (servicioId) cargarConsumosServicio(servicioId);
        refrescarTablasStock();
    }

    function prepararFormConsumo(servicioId) {
        var form = el('form-consumo');
        form.reset();
        limpiarAlertasModal('form-consumo');
        el('consumo-servicio-id').value = servicioId;
        el('consumo-cantidad').value = '1';
        var buscador = el('consumo-buscar');
        if (buscador) buscador.value = '';
        filtrarRepuestosConsumo();
        actualizarInfoStockConsumo();
        var btnAgregar = form.querySelector('button[type="submit"]');
        if (btnAgregar) {
            var s = serviciosUltimaLista && serviciosUltimaLista.find(function (x) { return String(x.id) === String(servicioId); });
            if (s && s.concluido_at != null) {
                btnAgregar.disabled = true;
                var nota = document.createElement('div');
                nota.className = 'alert alert-warning concluida-nota mt-2 mb-0';
                nota.setAttribute('role', 'alert');
                nota.innerHTML = 'Esta orden está concluida: no se pueden agregar insumos.';
                var body = form.querySelector('.modal-body');
                var notas = body.querySelectorAll('.concluida-nota');
                for (var k = 0; k < notas.length; k++) notas[k].remove();
                body.appendChild(nota);
            } else {
                btnAgregar.disabled = false;
                var body2 = form.querySelector('.modal-body');
                if (body2) {
                    var notas2 = body2.querySelectorAll('.concluida-nota');
                    for (var m = 0; m < notas2.length; m++) notas2[m].remove();
                }
            }
        }
        abrirModal('modal-consumo');
    }

    /**
     * Actualiza el hint del modal de consumo: tope por orden del insumo, stock
     * disponible, precio unitario, subtotal y advertencia si la cantidad supera
     * el stock o el tope. También fija el `max` del input de cantidad al tope
     * (y lo quita cuando el insumo no tiene tope).
     *
     * El tope es solo UX: el backend (409) es la autoridad final. No conocemos
     * acá cuánto se consumió antes en ESTA orden, así que mostramos el tope
     * completo del insumo, no el remanente.
     */
    function actualizarInfoStockConsumo() {
        var info = el('consumo-stock-info');
        if (!info) return;
        var input = el('consumo-cantidad');
        var id = parseInt(el('consumo-repuesto').value, 10);
        var cantidad = parseInt(el('consumo-cantidad').value, 10) || 0;

        var repuesto = repuestoPorId(id);
        var tope = (repuesto && repuesto.cantidad_maxima != null) ? num(repuesto.cantidad_maxima) : null;

        if (input) {
            if (tope != null) input.setAttribute('max', String(tope));
            else input.removeAttribute('max');
        }

        var s = stockPorRepuesto.get(id);
        var peligro = false;
        var partes = [];

        if (tope != null) {
            partes.push('Tope por orden: ' + tope);
            if (cantidad > tope) {
                peligro = true;
                partes.push('supera el tope por orden (' + tope + ')');
            }
        }

        if (s && s.stock_actual != null) {
            var stock = num(s.stock_actual);
            var precio = num(s.precio_venta);
            partes.push('Stock disponible: ' + stock);
            partes.push('Precio unitario: ' + monedaBs(precio));
            partes.push('Subtotal: ' + monedaBs(cantidad * precio));
            if (cantidad > stock) {
                peligro = true;
                partes.push('no hay stock suficiente: solo hay ' + stock + ' disponibles');
            }
        }

        if (!partes.length) {
            info.className = 'form-text';
            info.innerHTML = '';
            return;
        }

        info.className = peligro ? 'form-text text-danger' : 'form-text';
        info.innerHTML = partes.join(' · ') + (peligro ? ' — <strong>⚠ Revisá la cantidad.</strong>' : '');
    }

    /* ================= REPUESTOS ================= */

    var repuestosOffset = 0;
    var repuestosLimite = 10;
    var repuestosFiltro = '';
    var repuestosUltimaLista = [];

    function cargarRepuestos() {
        var tipo = el('filtro-repuesto-tipo').value;
        var path = '/api/repuestos?limit=' + repuestosLimite + '&offset=' + repuestosOffset +
            (tipo ? '&tipo=' + encodeURIComponent(tipo) : '');
        API.get(path, { token: true })
            .then(function (payload) {
                var n = U.normalizarLista(payload);
                repuestosUltimaLista = n.lista;
                renderTablaRepuestos(n.lista);
                paginador(el('paginacion-repuestos'), n.meta, function (off) {
                    repuestosOffset = off;
                    cargarRepuestos();
                });
            })
            .catch(function (err) {
                el('tabla-repuestos').innerHTML = '<p class="text-muted">No se pudieron cargar los repuestos.</p>';
                mostrarError(el('repuestos-alertas'), err.message || 'Error al cargar repuestos.');
            });
    }

    /** Tokens de categoría validados por el backend (GET /api/repuestos?tipo=). */
    var TIPO_REPUESTO_LEGIBLE = {
        FRENOS: 'Frenos',
        MOTOR: 'Motor',
        SUSPENSION_DIRECCION: 'Suspensión y Dirección',
        TRANSMISION: 'Transmisión',
        ELECTRICO_ILUMINACION: 'Eléctrico e Iluminación',
        FILTROS: 'Filtros',
        ACEITES_LUBRICANTES: 'Aceites y Lubricantes',
        REFRIGERACION: 'Refrigeración',
        CARROCERIA: 'Carrocería',
        INSUMOS: 'Insumos y Consumibles',
        OTROS: 'Otros'
    };

    /**
     * Badge de stock con semáforo (mismo criterio en repuestos e inventario):
     *  >5 verde, 2..5 amarillo, <=1 rojo, desconocido gris.
     */
    function badgeStock(id) {
        var s = stockPorRepuesto.get(id);
        if (!s || s.stock_actual == null) return '<span class="text-muted">—</span>';
        var stock = num(s.stock_actual);
        var clase = 'bg-success';
        if (stock > 5) clase = 'bg-success';
        else if (stock >= 2) clase = 'bg-warning text-dark';
        else clase = 'bg-danger';
        return '<span class="badge ' + clase + '">' + stock + '</span>';
    }

    function renderTablaRepuestos(lista) {
        var datos = lista || [];
        var filtro = (repuestosFiltro || '').toLowerCase().trim();
        if (filtro) {
            datos = datos.filter(function (r) {
                var texto = [r.nombre, r.marca]
                    .filter(Boolean).join(' ').toLowerCase();
                return texto.indexOf(filtro) !== -1;
            });
        }
        if (!datos || datos.length === 0) {
            el('tabla-repuestos').innerHTML = '<p class="text-muted">No hay repuestos en el catálogo.</p>';
            return;
        }
        var html = '<table class="table table-hover align-middle mb-0">' +
            '<thead class="table-light"><tr>' +
            '<th scope="col">Nombre</th><th scope="col">Tipo</th>' +
            '<th scope="col">Marca</th>' +
            '<th scope="col">Stock</th>' +
            '<th scope="col">P. compra</th>' +
            '<th scope="col">P. venta</th>' +
            '<th scope="col" class="text-end">Acciones</th>' +
            '</tr></thead><tbody>';
        datos.forEach(function (r) {
            html += '<tr>' +
                '<td><strong>' + esc(r.nombre) + '</strong></td>' +
                '<td>' + esc(TIPO_REPUESTO_LEGIBLE[r.tipo] || r.tipo) + '</td>' +
                '<td>' + detalleRepuesto(r) + '</td>' +
                '<td>' + badgeStock(r.id) + '</td>' +
                '<td>' + monto(r.precio_compra) + '</td>' +
                '<td>' + monto(r.precio_venta) + '</td>' +
                '<td class="text-end text-nowrap">' +
                    '<button type="button" class="btn btn-sm btn-warning me-1" data-raccion="editar" data-id="' + r.id + '" title="Editar"><i class="fa fa-pen"></i></button>' +
                    '<button type="button" class="btn btn-sm btn-outline-danger" data-raccion="eliminar" data-id="' + r.id + '" title="Eliminar"><i class="fa fa-trash"></i></button>' +
                '</td></tr>';
        });
        html += '</tbody></table>';
        el('tabla-repuestos').innerHTML = tablaResponsiva(html);
    }

    /** Marca del repuesto (catálogo). */
    function detalleRepuesto(r) {
        return r && r.marca ? esc(r.marca) : '—';
    }

    function prepararFormRepuesto(repuesto) {
        var form = el('form-repuesto');
        form.reset();
        limpiarAlertasModal('form-repuesto');
        // `form.reset()` no limpia los mensajes de `setCustomValidity`, y un
        // mensaje viejo marcaria el campo como invalido en la proxima apertura.
        el('repuesto-precio-compra').setCustomValidity('');
        el('repuesto-precio-venta').setCustomValidity('');
        el('repuesto-id').value = repuesto ? repuesto.id : '';
        el('modal-repuesto-titulo').textContent = repuesto ? 'Editar repuesto / insumo' : 'Nuevo repuesto / insumo';
        if (repuesto) {
            el('repuesto-nombre').value = repuesto.nombre || '';
            el('repuesto-tipo').value = repuesto.tipo || 'OTROS';
            el('repuesto-marca').value = repuesto.marca || '';
            el('repuesto-nro-parte').value = repuesto.nro_parte || '';
            el('repuesto-modelo-aplica').value = repuesto.modelo_aplica || '';
            el('repuesto-stock-minimo').value = repuesto.stock_minimo != null ? String(repuesto.stock_minimo) : '';
            el('repuesto-precio-compra').value = repuesto.precio_compra != null ? String(repuesto.precio_compra) : '';
            el('repuesto-precio-venta').value = repuesto.precio_venta != null ? String(repuesto.precio_venta) : '';
        }
    }

    /* ================= INVENTARIO ================= */

    var movimientosOffset = 0;
    var movimientosLimite = 10;
    var inventarioFiltro = '';
    var inventarioTipoFiltro = '';
    var inventarioStockFiltro = '';
    var inventarioUltimaLista = [];

    function cargarInventario() {
        // Catálogo con stock derivado (array plano, sin paginar). De paso
        // alimenta stockPorRepuesto con stock y precios frescos.
        API.get('/api/inventario', { token: true })
            .then(function (catalogo) {
                var items = plana(catalogo);
                actualizarStockPorRepuesto(items);
                inventarioUltimaLista = items;
                renderTablaInventario(items);
            })
            .catch(function (err) {
                el('tabla-inventario').innerHTML = '<p class="text-muted">No se pudo cargar el stock.</p>';
                mostrarError(el('inventario-alertas'), err.message || 'Error al cargar el inventario.');
            });
        cargarMovimientos();
    }

    function renderTablaInventario(lista) {
        var datos = lista || [];
        var filtro = (inventarioFiltro || '').toLowerCase().trim();
        if (inventarioTipoFiltro) {
            datos = datos.filter(function (r) { return r.tipo === inventarioTipoFiltro; });
        }
        if (inventarioStockFiltro) {
            datos = datos.filter(function (r) {
                var repId = r.id_repuesto != null ? r.id_repuesto : r.id;
                var sInfo = stockPorRepuesto.get(repId);
                var stockNum = (r.stock_actual != null) ? num(r.stock_actual) : ((sInfo && sInfo.stock_actual != null) ? num(sInfo.stock_actual) : null);
                if (stockNum == null) return inventarioStockFiltro === 'CRITICO' ? !!r.stock_bajo : !r.stock_bajo && inventarioStockFiltro === 'OK';
                if (stockNum > 5) return inventarioStockFiltro === 'OK';
                if (stockNum >= 2) return inventarioStockFiltro === 'BAJO';
                return inventarioStockFiltro === 'CRITICO';
            });
        }
        if (filtro) {
            datos = datos.filter(function (r) {
                var texto = [r.nombre, r.marca, r.nro_parte].filter(Boolean).join(' ').toLowerCase();
                return texto.indexOf(filtro) !== -1;
            });
        }
        if (!datos || datos.length === 0) {
            el('tabla-inventario').innerHTML = '<p class="text-muted">El inventario está vacío.</p>';
            return;
        }
        var html = '<table class="table table-hover align-middle mb-0">' +
            '<thead class="table-light"><tr>' +
            '<th scope="col">Repuesto / insumo</th><th scope="col">Tipo</th>' +
            '<th scope="col">Stock actual</th><th scope="col">Estado</th>' +
            '<th scope="col">P. compra</th><th scope="col">P. venta</th>' +
            '</tr></thead><tbody>';
        datos.forEach(function (r) {
            var repId = r.id_repuesto != null ? r.id_repuesto : r.id;
            var sInfo = stockPorRepuesto.get(repId);
            var stockNum = (r.stock_actual != null) ? num(r.stock_actual) : ((sInfo && sInfo.stock_actual != null) ? num(sInfo.stock_actual) : null);
            if (stockNum == null) {
                var s2 = stockPorRepuesto.get(repId);
                stockNum = (s2 && s2.stock_actual != null) ? num(s2.stock_actual) : null;
            }
            var estadoHtml;
            if (stockNum != null) {
                if (stockNum > 5) {
                    estadoHtml = '<span class="badge bg-success">OK</span>';
                } else if (stockNum >= 2) {
                    estadoHtml = '<span class="badge bg-warning text-dark">Bajo</span>';
                } else {
                    estadoHtml = '<span class="badge bg-danger">Stock bajo</span>';
                }
            } else {
                var bajo = (r.stock_bajo != null) ? !!r.stock_bajo : false;
                estadoHtml = bajo ? '<span class="badge bg-danger">Stock bajo</span>' : '<span class="badge bg-success">OK</span>';
            }
            html += '<tr>' +
                '<td><strong>' + esc(r.nombre) + '</strong></td>' +
                '<td>' + esc(TIPO_REPUESTO_LEGIBLE[r.tipo] || r.tipo) + '</td>' +
                '<td>' + badgeStock(repId) + '</td>' +
                '<td>' + estadoHtml + '</td>' +
                '<td>' + monto(r.precio_compra) + '</td>' +
                '<td>' + monto(r.precio_venta) + '</td>' +
                '</tr>';
        });
        html += '</tbody></table>';
        el('tabla-inventario').innerHTML = tablaResponsiva(html);
    }

    function cargarMovimientos() {
        API.get('/api/inventario/movimientos?limit=' + movimientosLimite + '&offset=' + movimientosOffset, { token: true })
            .then(function (payload) {
                var n = U.normalizarLista(payload);
                renderTablaMovimientos(n.lista);
                paginador(el('paginacion-movimientos'), n.meta, function (off) {
                    movimientosOffset = off;
                    cargarMovimientos();
                });
            })
            .catch(function (err) {
                el('tabla-movimientos').innerHTML = '<p class="text-muted">No se pudieron cargar los movimientos.</p>';
            });
    }

    function renderTablaMovimientos(lista) {
        if (!lista || lista.length === 0) {
            el('tabla-movimientos').innerHTML = '<p class="text-muted">Sin movimientos todavía.</p>';
            return;
        }
        var html = '<table class="table table-hover align-middle mb-0">' +
            '<thead class="table-light"><tr>' +
            '<th scope="col">Fecha</th><th scope="col">Repuesto</th>' +
            '<th scope="col">Tipo</th><th scope="col">Cantidad</th>' +
            '</tr></thead><tbody>';
        lista.forEach(function (m) {
            var esEntrada = m.tipo === 'ENTRADA';
            html += '<tr>' +
                '<td>' + esc(fechaHoraCorta(m.fecha)) + '</td>' +
                '<td>' + esc(etiquetaRepuesto(repuestoPorId(m.id_repuesto))) + '</td>' +
                '<td><span class="badge ' + (esEntrada ? 'bg-success' : 'bg-danger') + '">' + esc(m.tipo) + '</span></td>' +
                '<td>' + esc(String(m.cantidad)) + '</td>' +
                '</tr>';
        });
        html += '</tbody></table>';
        el('tabla-movimientos').innerHTML = tablaResponsiva(html);
    }

    function prepararFormMovimiento() {
        var form = el('form-movimiento');
        form.reset();
        limpiarAlertasModal('form-movimiento');
        popularRepuestos(el('movimiento-repuesto'), null);
        el('movimiento-entrada').checked = true;
        el('movimiento-cantidad').value = '1';
    }

    /* ================= COMENTARIOS ================= */

    var comentariosOffset = 0;
    var comentariosLimite = 10;

    function cargarComentarios() {
        API.get('/api/comentarios?limit=' + comentariosLimite + '&offset=' + comentariosOffset, { token: true })
            .then(function (payload) {
                var n = U.normalizarLista(payload);
                renderComentarios(n.lista, el('lista-comentarios'));
                paginador(el('paginacion-comentarios'), n.meta, function (off) {
                    comentariosOffset = off;
                    cargarComentarios();
                });
            })
            .catch(function (err) {
                el('lista-comentarios').innerHTML = '<p class="text-muted">No se pudieron cargar los comentarios.</p>';
                mostrarError(el('comentarios-alertas'), err.message || 'Error al cargar comentarios.');
            });
    }

    /** Renderiza tarjetas de comentario (compartido: dashboard + tab). */
    function renderComentarios(lista, contenedor) {
        if (!contenedor) return;
        if (!lista || lista.length === 0) {
            contenedor.innerHTML = '<p class="text-muted">No hay comentarios todavía.</p>';
            return;
        }
        var html = '<div class="row g-4">';
        lista.forEach(function (c) {
            var inicial = (c.nombre_cliente || '?').trim().charAt(0).toUpperCase();
            html += '<div class="col-lg-6">' +
                '<div class="comment-item h-100">' +
                    '<div class="comment-head">' +
                        '<div class="comment-avatar">' + esc(inicial) + '</div>' +
                        '<div class="comment-meta">' +
                            '<h5>' + esc(c.nombre_cliente || 'Cliente') + '</h5>' +
                            '<div class="comment-stars">' + estrellas(c.calificacion) + '</div>' +
                        '</div>' +
                        '<div class="ms-auto text-end">' +
                            '<button type="button" class="btn btn-sm btn-outline-danger" data-comaccion="eliminar" data-id="' + c.id + '" title="Eliminar comentario"><i class="fa fa-trash"></i></button>' +
                        '</div>' +
                    '</div>' +
                    '<div class="comment-body">' + esc(c.comentario) + '</div>' +
                    '<span class="comment-date">' + esc(fechaCorta(c.created_at)) + '</span>' +
                '</div>' +
            '</div>';
        });
        html += '</div>';
        contenedor.innerHTML = html;
    }

    /* ================= ARRANQUE: bindings ================= */

    // Tabs
    var botonesTab = document.querySelectorAll('#admin-tabs [data-tab]');
    Array.prototype.forEach.call(botonesTab, function (b) {
        b.addEventListener('click', function () { activarTab(b.getAttribute('data-tab')); });
    });

    // Filtro de estado de citas
    el('filtro-citas-estado').addEventListener('change', reiniciarYCargarCitas);

    // Filtro de categoría de repuestos (vuelve a la primera página)
    el('filtro-repuesto-tipo').addEventListener('change', function () {
        repuestosOffset = 0;
        cargarRepuestos();
    });

    // Modal de consumo: stock, precio y subtotal en vivo
    el('consumo-repuesto').addEventListener('change', actualizarInfoStockConsumo);
    el('consumo-cantidad').addEventListener('input', actualizarInfoStockConsumo);
    // Buscador del modal de consumo: filtra el select por nombre/marca/categoría
    el('consumo-buscar').addEventListener('input', filtrarRepuestosConsumo);

    // Buscadores y filtros de listado (punto 3): servicios, repuestos e inventario.
    el('servicios-buscar').addEventListener('input', function () {
        serviciosFiltro = this.value || '';
        renderTablaServicios(serviciosUltimaLista);
    });
    el('filtro-servicio-estado').addEventListener('change', function () {
        serviciosOffset = 0;
        cargarServicios();
    });
    el('repuestos-buscar').addEventListener('input', function () {
        repuestosFiltro = this.value || '';
        renderTablaRepuestos(repuestosUltimaLista);
    });
    el('inventario-buscar').addEventListener('input', function () {
        inventarioFiltro = this.value || '';
        renderTablaInventario(inventarioUltimaLista);
    });
    el('filtro-inventario-tipo').addEventListener('change', function () {
        inventarioTipoFiltro = this.value || '';
        renderTablaInventario(inventarioUltimaLista);
    });
    var filtroInventarioStock = el('filtro-inventario-stock');
    if (filtroInventarioStock) {
        function colorFiltroStock(sel) {
            sel.classList.remove('border-success','text-success','border-warning','text-warning','border-danger','text-danger');
            if (sel.value === 'OK') sel.classList.add('border-success','text-success');
            else if (sel.value === 'BAJO') sel.classList.add('border-warning','text-warning');
            else if (sel.value === 'CRITICO') sel.classList.add('border-danger','text-danger');
        }
        filtroInventarioStock.addEventListener('change', function () {
            inventarioStockFiltro = this.value || '';
            colorFiltroStock(this);
            renderTablaInventario(inventarioUltimaLista);
        });
        colorFiltroStock(filtroInventarioStock);
    }

    // Buscadores de clientes y citas: a diferencia de los de arriba, filtran en
    // el SERVIDOR (no en memoria sobre la pagina cargada), asi que no pueden
    // disparar un fetch por cada tecla. El debounce agrupa el tipeo rapido en
    // una sola consulta.
    function conDebounce(fn, ms) {
        var timer = null;
        return function () {
            var self = this;
            var args = arguments;
            clearTimeout(timer);
            timer = setTimeout(function () { fn.apply(self, args); }, ms);
        };
    }

    var buscarClientesDebounce = conDebounce(reiniciarYCargarClientes, 300);
    var buscarCitasDebounce = conDebounce(reiniciarYCargarCitas, 300);

    el('clientes-buscar').addEventListener('input', buscarClientesDebounce);
    // Enter fuerza la busqueda sin esperar el debounce.
    el('clientes-buscar').addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') { ev.preventDefault(); reiniciarYCargarClientes(); }
    });

    el('citas-buscar').addEventListener('input', buscarCitasDebounce);
    el('citas-buscar').addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') { ev.preventDefault(); reiniciarYCargarCitas(); }
    });
    // La fecha es un picker: cambia de golpe, sin debounce; y "Limpiar" vacia
    // los tres filtros de una vez para no dejar al operador atrapado en un
    // subconjunto sin recordar cual estaba activo.
    el('citas-fecha').addEventListener('change', reiniciarYCargarCitas);
    el('btn-limpiar-filtros-citas').addEventListener('click', function () {
        el('citas-buscar').value = '';
        el('citas-fecha').value = '';
        el('filtro-citas-estado').value = '';
        reiniciarYCargarCitas();
    });

    // Botones "nuevo"
    el('btn-nueva-cita').addEventListener('click', function () { prepararFormCita(null); abrirModal('modal-cita'); });
    el('btn-nuevo-bloqueo').addEventListener('click', function () { prepararFormBloqueo(null); abrirModal('modal-bloqueo'); });
    el('btn-nuevo-cliente').addEventListener('click', function () { prepararFormCliente(null); abrirModal('modal-cliente'); });
    el('btn-nuevo-vehiculo').addEventListener('click', function () { prepararFormVehiculo(null); abrirModal('modal-vehiculo'); });
    el('btn-nuevo-servicio').addEventListener('click', function () { prepararFormServicio(null); abrirModal('modal-servicio'); });
    el('btn-nuevo-repuesto').addEventListener('click', function () { prepararFormRepuesto(null); abrirModal('modal-repuesto'); });
    el('btn-nuevo-movimiento').addEventListener('click', function () { prepararFormMovimiento(); abrirModal('modal-movimiento'); });

    // Delegación de acciones por tabla
    el('tabla-citas').addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('[data-accion]') : null;
        if (!btn) return;
        var accion = btn.getAttribute('data-accion');
        var id = btn.getAttribute('data-id');
        if (accion === 'pdf') {
            U.descargarPdf(id).catch(function (err) {
                mostrarError(el('citas-alertas'), err.message || 'No se pudo generar el PDF.');
            });
        } else if (accion === 'atender') {
            transitarEstado(id, 'ATENDIDA', '¿Marcar esta cita como atendida?');
        } else if (accion === 'cancelar') {
            transitarEstado(id, 'CANCELADA', '¿Cancelar esta cita? El cliente deberá reprogramar.');
        } else if (accion === 'reactivar') {
            transitarEstado(id, 'PROGRAMADA', '¿Reactivar esta cita cancelada?');
        } else if (accion === 'editar') {
            cargarCitaParaEdicion(id);
        } else if (accion === 'eliminar') {
            if (confirm('¿Eliminar la cita #' + id + ' definitivamente?')) {
                API.del('/api/citas/' + encodeURIComponent(id), { token: true })
                    .then(function () {
                        mostrarExito(el('citas-alertas'), 'Cita eliminada.');
                        cargarCitas();
                    })
                    .catch(function (err) {
                        mostrarError(el('citas-alertas'), err.message || 'No se pudo eliminar la cita.');
                    });
            }
        }
    });

    el('tabla-horarios').addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('[data-haccion]') : null;
        if (!btn) return;
        var accion = btn.getAttribute('data-haccion');
        var id = btn.getAttribute('data-id');
        if (accion === 'editar') {
            API.get('/api/horarios-bloqueados/' + encodeURIComponent(id), { token: true })
                .then(function (bloqueo) { prepararFormBloqueo(bloqueo); abrirModal('modal-bloqueo'); })
                .catch(function (err) { mostrarError(el('horarios-alertas'), err.message || 'No se pudo cargar el bloqueo.'); });
        } else if (accion === 'eliminar') {
            if (confirm('¿Eliminar este horario bloqueado? Las franjas volverán a estar disponibles.')) {
                API.del('/api/horarios-bloqueados/' + encodeURIComponent(id), { token: true })
                    .then(function () {
                        mostrarExito(el('horarios-alertas'), 'Horario bloqueado eliminado.');
                        cargarHorarios();
                        cargarRecordatorioAbastecimiento();
                    })
                    .catch(function (err) { mostrarError(el('horarios-alertas'), err.message || 'No se pudo eliminar.'); });
            }
        }
    });

    el('tabla-clientes').addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('[data-caccion]') : null;
        if (!btn) return;
        var accion = btn.getAttribute('data-caccion');
        var id = btn.getAttribute('data-id');
        if (accion === 'historial') {
            verHistorial(id);
        } else if (accion === 'editar') {
            API.get('/api/clientes/' + encodeURIComponent(id), { token: true })
                .then(function (cliente) { prepararFormCliente(cliente); abrirModal('modal-cliente'); })
                .catch(function (err) { mostrarError(el('clientes-alertas'), err.message || 'No se pudo cargar el cliente.'); });
        } else if (accion === 'eliminar') {
            if (confirm('¿Eliminar al cliente #' + id + '? Si tiene vehículos o citas asociadas, el backend rechazará el borrado.')) {
                API.del('/api/clientes/' + encodeURIComponent(id), { token: true })
                    .then(function () {
                        mostrarExito(el('clientes-alertas'), 'Cliente eliminado.');
                        cargarMapas().then(cargarClientes);
                    })
                    .catch(function (err) { mostrarError(el('clientes-alertas'), err.message || 'No se pudo eliminar el cliente.'); });
            }
        }
    });

    el('tabla-vehiculos').addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('[data-vaccion]') : null;
        if (!btn) return;
        var accion = btn.getAttribute('data-vaccion');
        var id = btn.getAttribute('data-id');
        if (accion === 'historial') {
            verHistorialVehiculo(id);
        } else if (accion === 'editar') {
            API.get('/api/vehiculos/' + encodeURIComponent(id), { token: true })
                .then(function (v) { prepararFormVehiculo(v); abrirModal('modal-vehiculo'); })
                .catch(function (err) { mostrarError(el('vehiculos-alertas'), err.message || 'No se pudo cargar el vehículo.'); });
        } else if (accion === 'eliminar') {
            if (confirm('¿Eliminar el vehículo #' + id + '? Si tiene citas o servicios asociados, el backend rechazará el borrado.')) {
                API.del('/api/vehiculos/' + encodeURIComponent(id), { token: true })
                    .then(function () {
                        mostrarExito(el('vehiculos-alertas'), 'Vehículo eliminado.');
                        cargarMapas().then(cargarVehiculos);
                    })
                    .catch(function (err) { mostrarError(el('vehiculos-alertas'), err.message || 'No se pudo eliminar el vehículo.'); });
            }
        }
    });

    el('tabla-servicios').addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('[data-saccion]') : null;
        if (!btn) return;
        var accion = btn.getAttribute('data-saccion');
        var id = btn.getAttribute('data-id');
        if (accion === 'recibo-descargar') {
            descargarRecibo(id);
        } else if (accion === 'recibo-imprimir') {
            abrirRecibo(id);
        } else if (accion === 'costo') {
            verCosto(id);
        } else if (accion === 'consumos') {
            verConsumosServicio(id);
        } else if (accion === 'consumo') {
            prepararFormConsumo(id);
        } else if (accion === 'editar') {
            API.get('/api/servicios/' + encodeURIComponent(id), { token: true })
                .then(function (s) { prepararFormServicio(s); abrirModal('modal-servicio'); })
                .catch(function (err) { mostrarError(el('servicios-alertas'), err.message || 'No se pudo cargar la orden.'); });
        } else if (accion === 'concluir') {
            if (confirm('¿Concluir este trabajo? La orden quedará congelada y se habilitará la generación del recibo.')) {
                API.post('/api/servicios/' + encodeURIComponent(id) + '/concluir', {}, { token: true })
                    .then(function () {
                        mostrarExito(el('servicios-alertas'), 'Trabajo concluido.');
                        cargarServicios();
                    })
                    .catch(function (err) {
                        mostrarError(el('servicios-alertas'), err.message || 'No se pudo concluir el trabajo.');
                    });
            }
        } else if (accion === 'reabrir') {
            if (confirm('¿Reabrir esta orden? Podrás volver a editarla y modificar consumos.')) {
                API.post('/api/servicios/' + encodeURIComponent(id) + '/reabrir', {}, { token: true })
                    .then(function () {
                        mostrarExito(el('servicios-alertas'), 'Trabajo reabierto.');
                        cargarServicios();
                    })
                    .catch(function (err) {
                        mostrarError(el('servicios-alertas'), err.message || 'No se pudo reabrir la orden.');
                    });
            }
        } else if (accion === 'eliminar') {
            if (confirm('¿Eliminar la orden de servicio #' + id + '?' )) {
                API.del('/api/servicios/' + encodeURIComponent(id), { token: true })
                    .then(function () {
                        mostrarExito(el('servicios-alertas'), 'Orden de servicio eliminada.');
                        cargarServicios();
                    })
                    .catch(function (err) { mostrarError(el('servicios-alertas'), err.message || 'No se pudo eliminar la orden.'); });
            }
        }
    });

    var contenedorConsumos = el('consumos-servicio-contenido');
    contenedorConsumos.addEventListener('input', function (e) {
        var input = e.target.closest ? e.target.closest('[data-consumo-cant]') : null;
        if (input) actualizarFilaConsumo(input);
    });
    contenedorConsumos.addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('[data-consumo-accion]') : null;
        if (!btn) return;
        var accion = btn.getAttribute('data-consumo-accion');
        var id = btn.getAttribute('data-id');
        if (accion === 'guardar') {
            guardarConsumo(id);
        } else if (accion === 'quitar') {
            quitarConsumo(id);
        }
    });

    el('tabla-repuestos').addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('[data-raccion]') : null;
        if (!btn) return;
        var accion = btn.getAttribute('data-raccion');
        var id = btn.getAttribute('data-id');
        if (accion === 'editar') {
            API.get('/api/repuestos/' + encodeURIComponent(id), { token: true })
                .then(function (r) { prepararFormRepuesto(r); abrirModal('modal-repuesto'); })
                .catch(function (err) { mostrarError(el('repuestos-alertas'), err.message || 'No se pudo cargar el repuesto.'); });
        } else if (accion === 'eliminar') {
            if (confirm('¿Eliminar el repuesto #' + id + '? Si tiene consumos o movimientos asociados, el backend rechazará el borrado.')) {
                API.del('/api/repuestos/' + encodeURIComponent(id), { token: true })
                    .then(function () {
                        mostrarExito(el('repuestos-alertas'), 'Repuesto eliminado.');
                        cargarMapas();
                        refrescarTablasStock();
                    })
                    .catch(function (err) { mostrarError(el('repuestos-alertas'), err.message || 'No se pudo eliminar el repuesto.'); });
            }
        }
    });

    // Moderación de comentarios (delegación: dashboard + tab comparten data-comaccion)
    document.addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('[data-comaccion="eliminar"]') : null;
        if (!btn) return;
        var id = btn.getAttribute('data-id');
        if (!confirm('¿Eliminar este comentario? Se quitará de la sección pública de testimonios.')) return;
        API.del('/api/comentarios/' + encodeURIComponent(id), { token: true })
            .then(function () {
                mostrarExito(el('comentarios-alertas'), 'Comentario eliminado.');
                cargarComentarios();
                if (CARGADO.dashboard) cargarDashboard();
            })
            .catch(function (err) {
                mostrarError(el('comentarios-alertas'), err.message || 'No se pudo eliminar el comentario.');
            });
    });

    /* ---------------- forms ---------------- */

    el('form-cita').addEventListener('submit', function (e) {
        e.preventDefault();
        var form = e.target;
        if (!form.checkValidity()) { form.classList.add('was-validated'); return; }
        var id = el('cita-id').value;
        var body = {
            id_vehiculo: parseInt(el('cita-vehiculo').value, 10),
            fecha: el('cita-fecha').value,
            hora: el('cita-hora').value,
            duracion_minutos: parseInt(el('cita-duracion').value, 10) || 60,
            descripcion: el('cita-descripcion').value.trim() || null
        };
        if (!body.id_vehiculo) {
            limpiarAlertasModal('form-cita');
            mostrarError(form.querySelector('.modal-alertas'), 'Elija un vehículo.');
            return;
        }
        var req = id
            ? API.patch('/api/citas/' + encodeURIComponent(id), body, { token: true })
            : API.post('/api/citas', body, { token: true });
        var restore = botonCargando(form.querySelector('button[type="submit"]'), 'Guardando...');
        req.then(function () {
            restore();
            cerrarModal('modal-cita');
            mostrarExito(el('citas-alertas'), id ? 'Cita actualizada.' : 'Cita creada.');
            cargarCitas();
        }).catch(function (err) {
            restore();
            mostrarError(form.querySelector('.modal-alertas'), err.message || 'No se pudo guardar la cita.');
        });
    });

    el('form-bloqueo').addEventListener('submit', function (e) {
        e.preventDefault();
        var form = e.target;
        if (!form.checkValidity()) { form.classList.add('was-validated'); return; }
        var id = el('bloqueo-id').value;
        var tipo = el('bloqueo-tipo').value === 'ABASTECIMIENTO' ? 'ABASTECIMIENTO' : 'GENERAL';
        var recordatorio = parseInt(el('bloqueo-recordatorio').value, 10);
        if (tipo === 'ABASTECIMIENTO' && (isNaN(recordatorio) || recordatorio < 5 || recordatorio > 120)) {
            limpiarAlertasModal('form-bloqueo');
            mostrarError(form.querySelector('.modal-alertas'), 'El aviso previo debe ser entre 5 y 120 minutos.');
            return;
        }
        var body = {
            fecha: el('bloqueo-fecha').value,
            hora_inicio: el('bloqueo-inicio').value,
            hora_fin: el('bloqueo-fin').value,
            motivo: el('bloqueo-motivo').value.trim() || null,
            tipo: tipo,
            recordatorio_minutos: isNaN(recordatorio) ? 15 : recordatorio
        };
        // Editar solo el motivo de un bloqueo que ya avisó no debe volver a
        // preguntar: el rango no cambió, las citas son las mismas.
        var rangoSinCambios = id && mismoRangoBloqueo(bloqueoRangoOriginal, body);
        var conflictos = rangoSinCambios ? Promise.resolve([]) : consultarConflictosBloqueo(body);

        conflictos
            .then(function (lista) {
                if (!lista || lista.length === 0) return true;
                return confirmarBloqueoConCitas(lista);
            })
            .then(function (continuar) {
                if (!continuar) return;

                // El estado de "guardando" arranca recien cuando hay algo que
                // guardar: mientras se muestra el aviso, el boton sigue vivo.
                var restore = botonCargando(form.querySelector('button[type="submit"]'), 'Guardando...');
                var req = id
                    ? API.patch('/api/horarios-bloqueados/' + encodeURIComponent(id), body, { token: true })
                    : API.post('/api/horarios-bloqueados', body, { token: true });

                return req.then(function () {
                    restore();
                    cerrarModal('modal-bloqueo');
                    mostrarExito(el('horarios-alertas'), id ? 'Bloqueo actualizado.' : 'Horario bloqueado.');
                    cargarHorarios();
                    cargarRecordatorioAbastecimiento();
                }).catch(function (err) {
                    restore();
                    mostrarError(form.querySelector('.modal-alertas'), err.message || 'No se pudo guardar el bloqueo.');
                });
            });
    });

    el('form-cliente').addEventListener('submit', function (e) {
        e.preventDefault();
        guardarCliente(false);
    });

    /**
     * Guarda el cliente del modal.
     *
     * `forzar` es la salida del aviso de duplicados: el administrador revisó
     * la lista de candidatos y confirmó que es otra persona, así que se
     * reenvía el alta con `forzar: true`. El backend lo acepta sólo al CREAR
     * — en una edición el cliente ya existe y no hay alta que forzar.
     */
    function guardarCliente(forzar) {
        var form = el('form-cliente');
        if (!form.checkValidity()) { form.classList.add('was-validated'); return; }
        var tel = el('cliente-telefono').value.trim();
        var mail = el('cliente-email').value.trim();
        var nombres = (el('cliente-nombres') ? el('cliente-nombres').value : '').trim().replace(/\s+/g, ' ');
        var apellidos = (el('cliente-apellidos') ? el('cliente-apellidos').value : '').trim().replace(/\s+/g, ' ');
        var nombre = (el('cliente-nombre') ? el('cliente-nombre').value : '').trim();
        var NOMBRES_RE = (typeof ReglasTaller !== 'undefined' && ReglasTaller.NOMBRES_REGEX) ? ReglasTaller.NOMBRES_REGEX : /^(?:(?:[Dd][Ee][Ll]|[Dd][Ee]|[Ll][Aa][Ss]|[Ll][Oo][Ss]|[Ee][Ll]|[Aa][Ll]|[Ll][Aa]|[Ll][Oo]|[Yy]|[Ee]|[Oo]|[Uu]|[Aa]) +)*[A-Za-z\u00c0-\u00ff\u00d1\u00f1]{3,12}(?: +(?:(?:[Dd][Ee][Ll]|[Dd][Ee]|[Ll][Aa][Ss]|[Ll][Oo][Ss]|[Ee][Ll]|[Aa][Ll]|[Ll][Aa]|[Ll][Oo]|[Yy]|[Ee]|[Oo]|[Uu]|[Aa]) +)*[A-Za-z\u00c0-\u00ff\u00d1\u00f1]{3,12}){0,2}$/;
        var APELLIDOS_RE = (typeof ReglasTaller !== 'undefined' && ReglasTaller.APELLIDOS_REGEX) ? ReglasTaller.APELLIDOS_REGEX : /^(?:(?:[Dd][Ee][Ll]|[Dd][Ee]|[Ll][Aa][Ss]|[Ll][Oo][Ss]|[Ee][Ll]|[Aa][Ll]|[Ll][Aa]|[Ll][Oo]|[Yy]|[Ee]|[Oo]|[Uu]|[Aa]) +)*[A-Za-z\u00c0-\u00ff\u00d1\u00f1]{3,12}(?: +(?:(?:[Dd][Ee][Ll]|[Dd][Ee]|[Ll][Aa][Ss]|[Ll][Oo][Ss]|[Ee][Ll]|[Aa][Ll]|[Ll][Aa]|[Ll][Oo]|[Yy]|[Ee]|[Oo]|[Uu]|[Aa]) +)*[A-Za-z\u00c0-\u00ff\u00d1\u00f1]{3,12}){0,1}$/;
        if (!NOMBRES_RE.test(nombres)) { mostrarError(form.querySelector('.modal-alertas'), (typeof ReglasTaller !== 'undefined' && ReglasTaller.NOMBRES_MENSAJE) || 'Ingrese de 1 a 3 nombres (solo letras).'); return; }
        if (!APELLIDOS_RE.test(apellidos)) { mostrarError(form.querySelector('.modal-alertas'), (typeof ReglasTaller !== 'undefined' && ReglasTaller.APELLIDOS_MENSAJE) || 'Ingrese 1 o 2 apellidos (solo letras).'); return; }
        nombre = (typeof ReglasTaller !== 'undefined' && ReglasTaller.nombreCompleto) ? ReglasTaller.nombreCompleto(nombres, apellidos) : (nombres + ' ' + apellidos);
        if (tel && !TELEFONO_RE.test(tel)) {
            mostrarError(form.querySelector('.modal-alertas'), (typeof ReglasTaller !== 'undefined' && ReglasTaller.TELEFONO_MENSAJE) ? ReglasTaller.TELEFONO_MENSAJE : 'El teléfono debe tener 8 dígitos y empezar con 5, 6 o 7.');
            return;
            return;
            mostrarError(form.querySelector('.modal-alertas'), (typeof ReglasTaller !== 'undefined' && ReglasTaller.TELEFONO_MENSAJE) ? ReglasTaller.TELEFONO_MENSAJE : 'El teléfono debe tener 8 dígitos y empezar con 5, 6 o 7.');
            return;
            return;
            mostrarError(form.querySelector('.modal-alertas'), 'El teléfono debe tener 8 dígitos y empezar con 5, 6 o 7.');
            return;
        }
        if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
            mostrarError(form.querySelector('.modal-alertas'), 'El correo electrónico no tiene un formato válido.');
            return;
        }
        var id = el('cliente-id').value;
        var body = {
            nombres: nombres,
            apellidos: apellidos,
            nombre: nombre,
            telefono: tel || null,
            email: mail || null,
            direccion: el('cliente-direccion').value.trim() || null,
            rango: (el('cliente-rango') && el('cliente-rango').value) ? el('cliente-rango').value : null
        };
        var req;
        if (id) {
            req = API.patch('/api/clientes/' + encodeURIComponent(id), body, { token: true });
        } else {
            if (forzar) body.forzar = true;
            req = API.post('/api/clientes', body, { token: true });
        }
        var restore = botonCargando(form.querySelector('button[type="submit"]'), 'Guardando...');
        req.then(function () {
            restore();
            cerrarModal('modal-cliente');
            mostrarExito(el('clientes-alertas'), id ? 'Cliente actualizado.' : 'Cliente creado.');
            cargarMapas().then(cargarClientes);
        }).catch(function (err) {
            restore();
            // 409 POSIBLE_DUPLICADO: es un aviso con lista de candidatos, no un
            // error de validación, así que tiene su propio bloque.
            if (mostrarPosiblesDuplicados(err)) return;
            // Un 400 de validación llega con el motivo real en `details`
            // (ej. "nombre: El nombre debe tener al menos dos palabras"), así
            // que se muestra junto al mensaje: sin eso, el administrador solo
            // vería "No se pudo guardar el cliente".
            var mensaje = (err && err.message) || 'No se pudo guardar el cliente.';
            if (err && Array.isArray(err.details) && err.details.length) {
                mensaje = mensaje + ' ' + err.details.join(' ');
            }
            mostrarError(form.querySelector('.modal-alertas'), mensaje);
        });
    }

    el('form-vehiculo').addEventListener('submit', function (e) {
        e.preventDefault();
        var form = e.target;
        if (!form.checkValidity()) { form.classList.add('was-validated'); return; }
        var placaVal = el('vehiculo-placa').value.trim().toUpperCase();
        if (!PLACA_RE.test(placaVal)) {
            mostrarError(form.querySelector('.modal-alertas'), "La placa debe tener hasta 4 números y 3 letras (Ej.: 1234ABC).");
            return;
        }
        var id = el('vehiculo-id').value;
        var anio = el('vehiculo-anio').value;
        // Marca: la del desplegable, o el texto escrito cuando eligio "Otra marca".
        var marcaVal = marcaVehiculo ? marcaVehiculo.resolver() : el('vehiculo-marca').value.trim();
        if (!marcaVal) {
            mostrarError(form.querySelector('.modal-alertas'), 'Elija una marca o escribí la marca del vehículo.');
            return;
        }
        var modeloVal = el('vehiculo-modelo').value.trim();
        if (modeloVal && !MODELO_VEHICULO_RE.test(modeloVal)) {
            mostrarError(form.querySelector('.modal-alertas'), (typeof ReglasTaller !== 'undefined' && ReglasTaller.MODELO_VEHICULO_MENSAJE) ? ReglasTaller.MODELO_VEHICULO_MENSAJE : 'El modelo debe tener 1 o 2 palabras (máximo 2) y puede incluir letras, números o guion (ej.: Montero, Rav-4)');
            return;
        }
        var body = {
            id_cliente: parseInt(el('vehiculo-cliente').value, 10),
            placa: placaVal,
            marca: marcaVal,
            modelo: el('vehiculo-modelo').value.trim() || null,
            color: el('vehiculo-color').value.trim()
        };
        if (anio !== '') body.anio = parseInt(anio, 10);
        var req = id
            ? API.patch('/api/vehiculos/' + encodeURIComponent(id), body, { token: true })
            : API.post('/api/vehiculos', body, { token: true });
        var restore = botonCargando(form.querySelector('button[type="submit"]'), 'Guardando...');
        req.then(function () {
            restore();
            cerrarModal('modal-vehiculo');
            mostrarExito(el('vehiculos-alertas'), id ? 'Vehículo actualizado.' : 'Vehículo creado.');
            cargarMapas().then(cargarVehiculos);
        }).catch(function (err) {
            restore();
            mostrarError(form.querySelector('.modal-alertas'), err.message || 'No se pudo guardar el vehículo.');
        });
    });

    // Cambiás el vehículo y cambian las visitas disponibles: se deja la
    // selección vacía para no vincular una visita de otro auto. El listener
    // se registra una sola vez acá, no en prepararFormServicio.
    el('servicio-vehiculo').addEventListener('change', function () {
        var idVehiculo = parseInt(el('servicio-vehiculo').value, 10) || null;
        popularVisitas(el('servicio-cita'), idVehiculo, null);
    });

    el('form-servicio').addEventListener('submit', function (e) {
        e.preventDefault();
        var form = e.target;
        if (!form.checkValidity()) { form.classList.add('was-validated'); return; }
        var id = el('servicio-id').value;
        var body = {
            id_vehiculo: parseInt(el('servicio-vehiculo').value, 10),
            descripcion: el('servicio-descripcion').value.trim() || null
        };
        var manoObra = el('servicio-mano-obra').value;
        var tiempo = el('servicio-tiempo').value;
        var fecha = el('servicio-fecha').value;
        var idCita = el('servicio-cita').value;
        if (idCita !== '') body.id_cita = parseInt(idCita, 10);
        if (manoObra !== '') body.mano_obra = parseFloat(manoObra);
        if (tiempo !== '') body.tiempo_trabajo = parseFloat(tiempo);
        if (fecha) body.fecha = fecha;
        var req = id
            ? API.patch('/api/servicios/' + encodeURIComponent(id), body, { token: true })
            : API.post('/api/servicios', body, { token: true });
        var restore = botonCargando(form.querySelector('button[type="submit"]'), 'Guardando...');
        req.then(function () {
            restore();
            cerrarModal('modal-servicio');
            mostrarExito(el('servicios-alertas'), id ? 'Orden actualizada.' : 'Orden de servicio creada.');
            cargarServicios();
        }).catch(function (err) {
            restore();
            mostrarError(form.querySelector('.modal-alertas'), err.message || 'No se pudo guardar la orden.');
        });
    });

    el('form-consumo').addEventListener('submit', function (e) {
        e.preventDefault();
        var form = e.target;
        if (!form.checkValidity()) { form.classList.add('was-validated'); return; }
        var servicioId = el('consumo-servicio-id').value;
        var body = {
            id_repuesto: parseInt(el('consumo-repuesto').value, 10),
            cantidad: parseInt(el('consumo-cantidad').value, 10)
        };
        if (!body.id_repuesto || !body.cantidad || body.cantidad < 1) {
            limpiarAlertasModal('form-consumo');
            mostrarError(form.querySelector('.modal-alertas'), 'Elija un repuesto y una cantidad válida.');
            return;
        }
        // Cortesía: si el stock de referencia es insuficiente, no enviamos.
        // El backend (409) sigue siendo la autoridad final.
        var stockSel = stockPorRepuesto.get(body.id_repuesto);
        if (stockSel && stockSel.stock_actual != null && body.cantidad > num(stockSel.stock_actual)) {
            limpiarAlertasModal('form-consumo');
            mostrarError(form.querySelector('.modal-alertas'),
                'No hay stock suficiente: solo hay ' + num(stockSel.stock_actual) + ' disponibles.');
            actualizarInfoStockConsumo();
            return;
        }
        // Cortesía: aviso del tope por orden del insumo elegido. No conocemos
        // acá lo ya consumido en ESTA orden; el backend suma el total y rechaza.
        var repuestoSel = repuestoPorId(body.id_repuesto);
        if (repuestoSel && repuestoSel.cantidad_maxima != null &&
                body.cantidad > num(repuestoSel.cantidad_maxima)) {
            limpiarAlertasModal('form-consumo');
            mostrarError(form.querySelector('.modal-alertas'),
                'Este insumo admite como máximo ' + num(repuestoSel.cantidad_maxima) + ' por orden.');
            actualizarInfoStockConsumo();
            return;
        }
        var restore = botonCargando(form.querySelector('button[type="submit"]'), 'Registrando...');
        API.post('/api/servicios/' + encodeURIComponent(servicioId) + '/consumos', body, { token: true })
            .then(function () {
                restore();
                cerrarModal('modal-consumo');
                mostrarExito(el('servicios-alertas'), 'Consumo registrado (stock descontado).');
                cargarServicios();
                refrescarTablasStock();
            })
            .catch(function (err) {
                restore();
                mostrarError(form.querySelector('.modal-alertas'), err.message || 'No se pudo registrar el consumo.');
            });
    });

    // Los campos numericos son `type="number"`, y ahi el navegador tambien
    // acepta notacion exponencial ("1e3"). `parseInt("1e3")` devuelve 1: un
    // stock de 1000 se guardaba como 1 y nadie se enteraba. `Number()` lee el
    // valor completo y `isFinite` descarta lo que no sea un numero real.
    // `null` significa "vacio": el campo no viaja y el servidor aplica su
    // valor por defecto (0), que es distinto de mandar 0 a proposito.
    function campoEntero(id) {
        var texto = el(id).value.trim();
        if (texto === '') return null;
        var numero = Number(texto);
        return isFinite(numero) ? Math.trunc(numero) : NaN;
    }

    function campoMonto(id) {
        var texto = el(id).value.trim();
        if (texto === '') return null;
        var numero = Number(texto);
        return isFinite(numero) ? numero : NaN;
    }

    // Feedback en vivo: en cuanto el par de precios queda mal, el navegador
    // marca el campo de venta como invalido y `form.checkValidity()` bloquea el
    // submit. Sin esto, el usuario escribia compra 80 / venta 50 y el formulario
    // se veia "normal" hasta apretar Guardar. La regla es la misma que aplica el
    // servidor: VENTA siempre mayor que COMPRA, y ninguno menor a 1.
    function validarPreciosEnVivo() {
        var compraInput = el('repuesto-precio-compra');
        var ventaInput = el('repuesto-precio-venta');
        compraInput.setCustomValidity('');
        ventaInput.setCustomValidity('');

        var compra = campoMonto('repuesto-precio-compra');
        var venta = campoMonto('repuesto-precio-venta');

        if (compra !== null && !isNaN(compra) && compra < 1) {
            compraInput.setCustomValidity('El precio de compra debe ser mayor o igual a 1.');
        }
        if (venta !== null && !isNaN(venta) && venta < 1) {
            ventaInput.setCustomValidity('El precio de venta debe ser mayor o igual a 1.');
        }
        if (compra !== null && venta !== null && !isNaN(compra) && !isNaN(venta) && compra >= venta) {
            ventaInput.setCustomValidity('El precio de venta siempre debe ser mayor que el precio de compra.');
        }
    }

    el('repuesto-precio-compra').addEventListener('input', validarPreciosEnVivo);
    el('repuesto-precio-venta').addEventListener('input', validarPreciosEnVivo);

    el('form-repuesto').addEventListener('submit', function (e) {
        e.preventDefault();
        var form = e.target;
        // El `pattern` del HTML se aplica al texto tal cual llega: un espacio de
        // mas al pegar (" Filtro") lo haria fallar aunque el nombre sea
        // correcto. El servidor tambien recorta, asi que recortamos antes de
        // validar y las dos partes juzgan el mismo texto.
        var campoNombre = el('repuesto-nombre');
        campoNombre.value = campoNombre.value.trim();
        if (!form.checkValidity()) { form.classList.add('was-validated'); return; }
        var id = el('repuesto-id').value;
        var body = {
            nombre: campoNombre.value,
            tipo: el('repuesto-tipo').value,
            marca: el('repuesto-marca').value.trim() || null,
            nro_parte: el('repuesto-nro-parte').value.trim() || null,
            modelo_aplica: el('repuesto-modelo-aplica').value.trim() || null
        };
        var stockMin = campoEntero('repuesto-stock-minimo');
        var compra = campoMonto('repuesto-precio-compra');
        var venta = campoMonto('repuesto-precio-venta');
        if (stockMin === null || compra === null || venta === null
            || isNaN(stockMin) || isNaN(compra) || isNaN(venta)
            || stockMin < 1 || stockMin > 15
            || compra < 1 || compra > 100000
            || venta < 1 || venta > 100000) {
            limpiarAlertasModal('form-repuesto');
            mostrarError(form.querySelector('.modal-alertas'), 'Revisá los números: el stock mínimo debe ser entre 1 y 15; el precio de compra y el de venta deben ser mayores o iguales a 1, sin superar 100000.');
            return;
        }
        // El precio de venta tiene que quedar POR ENCIMA del de compra: si se
        // igualan no hay margen, y en la practica eso siempre es un error de
        // tipeo. El servidor aplica la misma regla; esto es la respuesta rapida.
        if (compra >= venta) {
            limpiarAlertasModal('form-repuesto');
            mostrarError(form.querySelector('.modal-alertas'), 'El precio de venta siempre debe ser mayor que el precio de compra.');
            return;
        }
        body.stock_minimo = stockMin;
        body.precio_compra = compra;
        body.precio_venta = venta;
        var req = id
            ? API.patch('/api/repuestos/' + encodeURIComponent(id), body, { token: true })
            : API.post('/api/repuestos', body, { token: true });
        var restore = botonCargando(form.querySelector('button[type="submit"]'), 'Guardando...');
        req.then(function () {
            restore();
            cerrarModal('modal-repuesto');
            mostrarExito(el('repuestos-alertas'), id ? 'Repuesto actualizado.' : 'Repuesto creado.');
            // Si el alta se hizo desde el aviso de abastecimiento, registrar el
            // repuesto ES haberlo registrado: se sella el recordatorio.
            if (!id && abastecimientoAckPendiente.length > 0) {
                atenderRecordatoriosAbastecimiento(abastecimientoAckPendiente);
            }
            cargarMapas();
            refrescarTablasStock();
        }).catch(function (err) {
            restore();
            mostrarError(form.querySelector('.modal-alertas'), err.message || 'No se pudo guardar el repuesto.');
        });
    });

    el('form-movimiento').addEventListener('submit', function (e) {
        e.preventDefault();
        var form = e.target;
        if (!form.checkValidity()) { form.classList.add('was-validated'); return; }
        var tipo = (form.querySelector('input[name="movimiento-tipo"]:checked') || {}).value || 'ENTRADA';
        var body = {
            id_repuesto: parseInt(el('movimiento-repuesto').value, 10),
            cantidad: parseInt(el('movimiento-cantidad').value, 10)
        };
        if (!body.id_repuesto || !body.cantidad || body.cantidad < 1) {
            limpiarAlertasModal('form-movimiento');
            mostrarError(form.querySelector('.modal-alertas'), 'Elija un repuesto y una cantidad válida.');
            return;
        }
        var path = tipo === 'SALIDA' ? '/api/inventario/salidas' : '/api/inventario/entradas';
        var verbo = tipo === 'SALIDA' ? 'Salida registrada.' : 'Entrada registrada.';
        var restore = botonCargando(form.querySelector('button[type="submit"]'), 'Registrando...');
        API.post(path, body, { token: true })
            .then(function () {
                restore();
                cerrarModal('modal-movimiento');
                mostrarExito(el('inventario-alertas'), verbo);
                cargarInventario();
                if (CARGADO.repuestos) cargarRepuestos();
            })
            .catch(function (err) {
                restore();
                mostrarError(form.querySelector('.modal-alertas'), err.message || 'No se pudo registrar el movimiento.');
            });
    });

    /* ---------------- arranque ---------------- */

    // Verificación adicional del rol contra el servidor (defensa en
    // profundidad: el localStorage puede mentir, el servidor no).
    API.get('/api/auth/me', { token: true })
        .then(function (me) {
            if (me && me.role && me.role !== 'ADMIN') {
                window.location.replace(me.role === 'CLIENTE' ? 'mis-citas.html' : 'index.html');
                return false;
            }
            return true;
        })
        .catch(function () {
            // 401 ya redirige al login vía api.js
            return false;
        })
        .then(function (ok) {
            if (ok === false) return;
            // Mapas de referencia, stock/precios del catálogo y primera sección
            Promise.all([cargarMapas(), cargarStockRepuestos()]).then(function () {
                cargarTab('dashboard');
                CARGADO.dashboard = true;
                iniciarAlertasCitas();
                iniciarRecordatorioAbastecimiento();
            });
        });

})();
