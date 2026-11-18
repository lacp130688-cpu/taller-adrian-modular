/**
 * js/citas-utils.js — Utilidades compartidas por citas.html y mis-citas.html.
 *
 * Requiere js/api.js cargado ANTES (usa API.get / API.base / API.token).
 * Sin build system: se expone como global `CitasUtils` (mismo patrón que API).
 *
 * Contenido:
 *  - formato de fechas/horas según el contrato del backend
 *      fecha  -> 'YYYY-MM-DD'   (input date y POST /api/mis-citas)
 *      hora   -> 'HH:MM' 24h    (franjas y POST /api/mis-citas)
 *  - mapeo estado de cita -> badge de Bootstrap
 *  - render de la grilla de franjas horarias
 *  - helpers de listado (vehículos / citas / disponibilidad)
 *  - descarga del comprobante PDF (blob + token)
 */
(function (global) {
    'use strict';

    // Pure, DOM-free helpers now live in js/core/format.js. Every page must
    // load <script src="js/core/format.js"></script> BEFORE this file. The
    // seven pure keys below delegate to it; only escapar stays DOM-based here
    // (byte-identical for renderFranjas).
    var F = global.App.Format;

    /** Escapa texto del servidor antes de inyectarlo en innerHTML. */
    function escapar(texto) {
        var div = document.createElement('div');
        div.appendChild(document.createTextNode(texto == null ? '' : String(texto)));
        return div.innerHTML;
    }

    function pad2(n) {
        return String(n).padStart(2, '0');
    }

    /** America/La_Paz, sin horario de verano; debe coincidir con el backend. */
    var OFFSET_TALLER_MINUTOS = -240;

    /** Ahora en la hora del taller, como instante desplazado respecto de UTC. */
    function ahoraEnTaller() {
        return new Date(Date.now() + OFFSET_TALLER_MINUTOS * 60000);
    }

    /** Hoy en formato ISO LOCAL 'YYYY-MM-DD' (para input[type=date] y la API). */
    function hoyISO() {
        var f = new Date();
        return f.getFullYear() + '-' + pad2(f.getMonth() + 1) + '-' + pad2(f.getDate());
    }

    /**
     * Suma N días a una fecha ISO 'YYYY-MM-DD' (por defecto a hoy).
     * Trabaja con componentes locales para evitar corrimientos por UTC.
     */
    function sumarDias(iso, dias) {
        var partes = String(iso || hoyISO()).split('-');
        var f = new Date(Number(partes[0]), Number(partes[1]) - 1, Number(partes[2]));
        f.setDate(f.getDate() + (dias || 0));
        return f.getFullYear() + '-' + pad2(f.getMonth() + 1) + '-' + pad2(f.getDate());
    }

    // fechaLegible / aHoraLegible / duracionLegible / horasLegible now live in
    // js/core/format.js and are delegated below (see global.CitasUtils).

    /**
     * Etiqueta de un vehículo para mostrar en cards/listados.
     * Ej.: "Ford Focus 2021 – ABC123"
     */
    function etiquetaVehiculo(v) {
        if (!v) return 'Vehículo';
        var base = [v.marca, v.modelo, v.anio].filter(Boolean).join(' ').trim();
        if (base && v.placa) return base + ' – ' + v.placa;
        if (base) return base;
        if (v.placa) return v.placa;
        return 'Vehículo #' + (v.id != null ? v.id : '?');
    }

    // badgeEstado (with its ESTADOS table) now lives in js/core/format.js and
    // is delegated below.

    /**
     * Criterio de UX (decisión de diseño, no del backend): una cita ATENDIDA o
     * CANCELADA ya no se puede editar ni eliminar, aunque el API lo permita.
     * El comprobante PDF siempre está disponible.
     */
    function citaFinalizada(estado) {
        var clave = String(estado || '').toUpperCase();
        return clave === 'ATENDIDA' || clave === 'CANCELADA';
    }

    /**
     * True cuando una cita PROGRAMADA ya alcanzó/pasó su hora de inicio (hora del taller).
     * Se usa para alertar que el cliente no llegó a tiempo y para bloquear
     * el cambio de hora por parte del usuario.
     */
    function citaHoraPasando(cita) {
        if (!cita || cita.estado !== 'PROGRAMADA') return false;
        var inicio = inicioCita(cita);
        return !!inicio && ahoraEnTaller() >= inicio;
    }

    /**
     * Inicio de la cita como Date en la hora del taller.
     * La API entrega fecha 'YYYY-MM-DD' y hora 'HH:MM' sin zona horaria: se
     * interpreta como UTC para compararlo con ahoraEnTaller(), que corre con el
     * mismo desfase fijo que el backend (el navegador puede estar en otra zona).
     * @returns {?Date} null si falta la fecha/hora o no son válidas.
     */
    function inicioCita(cita) {
        if (!cita || !cita.fecha || !cita.hora) return null;
        var inicio = new Date(
            String(cita.fecha).slice(0, 10) + 'T' + String(cita.hora).slice(0, 5) + ':00Z'
        );
        return isNaN(inicio.getTime()) ? null : inicio;
    }

    /** Horas de anticipación por debajo de las cuales la cita nace confirmada. */
    var HORAS_MINIMAS_CONFIRMACION = 24;

    /**
     * Momento límite para que el cliente confirme: 24 h antes del inicio.
     * @returns {?Date} null si la cita no tiene fecha/hora.
     */
    function limiteConfirmacion(cita) {
        var inicio = inicioCita(cita);
        if (!inicio) return null;
        return new Date(inicio.getTime() - HORAS_MINIMAS_CONFIRMACION * 60 * 60 * 1000);
    }

    /**
     * Estado de confirmación DERIVADO (no se persiste):
     *   CONFIRMADA     -> confirmada_en no es null
     *   FUERA_DE_PLAZO -> sin confirmar y el plazo de 24 h ya venció
     *   PENDIENTE      -> sin confirmar y todavía dentro del plazo
     *
     * @param {Object} cita
     * @param {Date} [ahora] instante de referencia (por defecto, ahora)
     * @returns {?string} null si no hay cita.
     */
    function estadoConfirmacion(cita, ahora) {
        if (!cita) return null;
        if (cita.confirmada_en) return 'CONFIRMADA';

        var limite = limiteConfirmacion(cita);
        if (!limite) return 'PENDIENTE';

        var referencia = (ahora instanceof Date) ? ahora : ahoraEnTaller();
        return referencia.getTime() >= limite.getTime() ? 'FUERA_DE_PLAZO' : 'PENDIENTE';
    }

    /** Etiquetas del estado de confirmación derivado. */
    var CONFIRMACION = {
        CONFIRMADA: { clase: 'bg-success', texto: 'Confirmada' },
        PENDIENTE: { clase: 'bg-secondary', texto: 'Pendiente de confirmar' },
        FUERA_DE_PLAZO: { clase: 'bg-warning text-dark', texto: 'Fuera de plazo' }
    };

    /**
     * HTML del badge de confirmación, o '' cuando no aplica.
     *
     * Sólo se muestra en citas PROGRAMADA: en ATENDIDA/CANCELADA el estado ya
     * cuenta la historia y un badge "sin confirmar" sería engañoso.
     */
    function badgeConfirmacion(cita, ahora) {
        if (!cita || cita.estado !== 'PROGRAMADA') return '';
        var clave = estadoConfirmacion(cita, ahora);
        var info = CONFIRMACION[clave] || CONFIRMACION.PENDIENTE;
        return '<span class="badge ' + info.clase + ' badge-confirmacion ms-1">' +
            escapar(info.texto) + '</span>';
    }

    /** Horas de anticipación para avisar al cliente que su cita se acerca. */
    var HORAS_AVISO_CITA = 24;

    /**
     * Minutos entre el instante de referencia y el inicio de la cita.
     * @param {Object} cita
     * @param {Date} [ahora] instante de referencia (por defecto, ahora en el taller)
     * @returns {?number} null si la cita no tiene inicio válido.
     */
    function minutosHastaCita(cita, ahora) {
        var inicio = inicioCita(cita);
        if (!inicio) return null;
        var referencia = (ahora instanceof Date) ? ahora : ahoraEnTaller();
        return Math.round((inicio.getTime() - referencia.getTime()) / 60000);
    }

    /**
     * Aviso previo: PROGRAMADA que empieza en el futuro, dentro de 24 horas.
     * @param {Object} cita
     * @param {Date} [ahora] instante de referencia (por defecto, ahora en el taller)
     */
    function citaProxima(cita, ahora) {
        if (!cita || cita.estado !== 'PROGRAMADA') return false;
        var minutos = minutosHastaCita(cita, ahora);
        return minutos !== null && minutos > 0 && minutos <= HORAS_AVISO_CITA * 60;
    }

    /**
     * Texto breve del aviso previo: día, hora y tiempo restante.
     * @param {Object} cita
     * @param {Date} [ahora] instante de referencia (por defecto, ahora en el taller)
     * @returns {string} '' si la cita no tiene inicio válido.
     */
    function textoCitaProxima(cita, ahora) {
        var inicio = inicioCita(cita);
        var minutos = minutosHastaCita(cita, ahora);
        if (!inicio || minutos === null) return '';

        var referencia = (ahora instanceof Date) ? ahora : ahoraEnTaller();
        function isoUTC(f) {
            return f.getUTCFullYear() + '-' + pad2(f.getUTCMonth() + 1) + '-' + pad2(f.getUTCDate());
        }
        var fechaInicio = isoUTC(inicio);
        var hoyTaller = isoUTC(referencia);
        var mananaTaller = isoUTC(new Date(referencia.getTime() + 24 * 60 * 60000));
        var dia = fechaInicio === hoyTaller ? 'hoy'
            : fechaInicio === mananaTaller ? 'mañana'
            : F.fechaLegible(fechaInicio);
        var hora = pad2(inicio.getUTCHours()) + ':' + pad2(inicio.getUTCMinutes());

        var horas = Math.floor(minutos / 60);
        var resto = minutos % 60;
        var restante = horas && resto ? horas + ' h ' + resto + ' min'
            : horas ? horas + ' h'
            : resto + ' min';

        return 'Tu cita es ' + dia + ' a las ' + hora + ' (faltan ' + restante + ').';
    }

    /**
     * Renderiza la grilla de franjas horarias (10 botones de 1 h: 09:00 a 18:00).
     *
     * NOTA: las no disponibles usan aria-disabled + title (sin el atributo
     * `disabled`) porque varios navegadores NO muestran el tooltip nativo sobre
     * un botón con `disabled`. El click se ignora en el handler.
     *
     * @param {HTMLElement} contenedor
     * @param {Array<{hora:string, disponible:boolean, motivo:?string}>} franjas
     * @param {string} horaSeleccionada 'HH:MM' o ''
     * @param {function(string)} onSeleccion recibe la hora elegida
     */
    function renderFranjas(contenedor, franjas, horaSeleccionada, onSeleccion) {
        if (!contenedor) return;

        if (!franjas || franjas.length === 0) {
            contenedor.innerHTML =
                '<p class="franja-vacia mb-0"><i class="fa fa-calendar-times me-2"></i>' +
                'No hay franjas para esta fecha. Probá con otro día.</p>';
            return;
        }

        var html = '';
        franjas.forEach(function (f) {
            var hora = f && f.hora ? String(f.hora) : '';
            var disponible = !!(f && f.disponible);
            var activa = disponible && hora === horaSeleccionada;
            html +=
                '<button type="button" class="franja-pill' +
                (disponible ? '' : ' no-disponible') +
                (activa ? ' activa' : '') +
                '" data-hora="' + escapar(hora) + '"' +
                (disponible ? '' : ' aria-disabled="true" title="' + escapar(f.motivo || 'Franja no disponible') + '"') +
                '>' + escapar(hora) + '</button>';
        });
        contenedor.innerHTML = html;

        var botones = contenedor.querySelectorAll('.franja-pill');
        Array.prototype.forEach.call(botones, function (btn) {
            btn.addEventListener('click', function () {
                if (btn.classList.contains('no-disponible')) return;
                if (typeof onSeleccion === 'function') onSeleccion(btn.getAttribute('data-hora'));
            });
        });
    }

    // normalizarLista / extraerFranjas now live in js/core/format.js and are
    // delegated below (see global.CitasUtils).

    /** GET /api/mis-vehiculos -> { lista, meta } (con token). */
    function getVehiculos(opciones) {
        var q = opciones || {};
        var limit = q.limit || 50;
        var offset = q.offset || 0;
        return API.get('/api/mis-vehiculos?limit=' + limit + '&offset=' + offset, { token: true })
            .then(F.normalizarLista);
    }

    /** GET /api/mis-citas -> { lista, meta } (con token). */
    function getCitas(opciones) {
        var q = opciones || {};
        var limit = q.limit || 6;
        var offset = q.offset || 0;
        return API.get('/api/mis-citas?limit=' + limit + '&offset=' + offset, { token: true })
            .then(F.normalizarLista);
    }

    /** GET /api/citas/disponibilidad?fecha=YYYY-MM-DD -> payload del backend. */
    function getDisponibilidad(fecha) {
        return API.get('/api/citas/disponibilidad?fecha=' + encodeURIComponent(fecha), { token: true });
    }

    /**
     * Descarga el PDF de una cita y lo abre en una pestaña nueva.
     * Patrón: fetch + Bearer token -> blob -> URL.createObjectURL -> window.open.
     * Si el navegador bloquea el popup, cae en un <a download>.
     * 401 -> limpia sesión y vuelve al login (mismo criterio que api.js).
     *
     * @param {number|string} id de la cita
     * @returns {Promise<void>}
     */
    function descargarPdf(id) {
        return pedirPdf(id, 0);
    }

    /**
     * Pide el PDF de la cita con reintento: un corte de red transitorio se
     * reintenta UNA vez antes de traducir el fallo a un mensaje humano.
     * @returns {Promise<void>}
     */
    function pedirPdf(id, intento) {
        var base = (API && API.base) || global.API_BASE_URL || '';
        var token = (API && API.token) || '';

        return fetch(base + '/api/citas/' + encodeURIComponent(id) + '/pdf', {
            headers: { Authorization: 'Bearer ' + token }
        }).then(function (resp) {
            if (resp.status === 401) {
                if (API && typeof API._sesionExpirada === 'function') {
                    API._sesionExpirada(); // limpia sesión y redirige a login.html?expirada=1
                }
                throw new Error('Tu sesión expiró. Tu cuenta sigue registrada; iniciá sesión de nuevo para continuar.');
            }
            if (!resp.ok) {
                return resp.json().then(
                    function (json) {
                        var msg = (json && json.error && json.error.message) ||
                            (json && json.message) ||
                            ('No se pudo generar el PDF (error ' + resp.status + ').');
                        throw new Error(msg);
                    },
                    function () {
                        throw new Error('No se pudo generar el PDF (error ' + resp.status + ').');
                    }
                );
            }
            return resp.blob();
        }).then(function (blob) {
            var url = URL.createObjectURL(blob);
            var ventanita = global.open(url, '_blank');
            if (!ventanita) {
                // Popup bloqueado: descarga/enlace de respaldo
                var a = document.createElement('a');
                a.href = url;
                a.target = '_blank';
                a.rel = 'noopener';
                document.body.appendChild(a);
                a.click();
                a.remove();
            }
            setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
        }).catch(function (err) {
            // Un TypeError acá es un fallo de RED/CORS: la API nunca respondió.
            // Puede ser transitorio, se reintenta una vez antes de traducirlo.
            if (err && err.name === 'TypeError') {
                if (intento === 0) {
                    return pedirPdf(id, 1);
                }
                throw new Error(mensajeDeError(err));
            }
            throw err;
        });
    }

    // Exposición global (sin módulos: frontend estático, igual que api.js).
    // Same key set/signatures as before; the seven pure keys delegate to
    // js/core/format.js (window.App.Format). escapar stays DOM-based here.
    global.CitasUtils = {
        escapar: escapar,
        hoyISO: hoyISO,
        sumarDias: sumarDias,
        fechaLegible: F.fechaLegible,
        aHoraLegible: F.aHoraLegible,
        duracionLegible: F.duracionLegible,
        horasLegible: F.horasLegible,
        etiquetaVehiculo: etiquetaVehiculo,
        badgeEstado: F.badgeEstado,
        citaFinalizada: citaFinalizada,
        ahoraEnTaller: ahoraEnTaller,
        inicioCita: inicioCita,
        citaHoraPasando: citaHoraPasando,
        estadoConfirmacion: estadoConfirmacion,
        limiteConfirmacion: limiteConfirmacion,
        badgeConfirmacion: badgeConfirmacion,
        HORAS_AVISO_CITA: HORAS_AVISO_CITA,
        minutosHastaCita: minutosHastaCita,
        citaProxima: citaProxima,
        textoCitaProxima: textoCitaProxima,
        renderFranjas: renderFranjas,
        normalizarLista: F.normalizarLista,
        extraerFranjas: F.extraerFranjas,
        getVehiculos: getVehiculos,
        getCitas: getCitas,
        getDisponibilidad: getDisponibilidad,
        descargarPdf: descargarPdf
    };
})(window);
