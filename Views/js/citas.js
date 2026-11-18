/**
 * js/citas.js — Reserva de cita (citas.html), rol CLIENTE.
 *
 * Flujo en 3 pasos:
 *   1. Vehículo   -> js/mis-vehiculos.js (alta, foto, edición, borrado y selección)
 *   2. Fecha y franja -> GET /api/citas/disponibilidad?fecha=YYYY-MM-DD
 *   3. Detalles   -> descripción + duración y POST /api/mis-citas
 *
 * Éxito -> redirige a mis-citas.html?creada=1 (toast de confirmación).
 * Error -> se muestra el message del API (p.ej. franja ocupada) y NO se
 *          limpia el formulario, para que el usuario pueda cambiar sólo la hora.
 */
(function () {
    'use strict';

    // Guardia de página: sin sesión CLIENTE no se renderiza nada.
    if (typeof guardPagina === 'undefined' || !guardPagina(['CLIENTE'])) return;
    if (typeof API === 'undefined' || typeof CitasUtils === 'undefined') return;

    var form = document.getElementById('form-cita');
    var alertas = document.getElementById('citas-alertas');
    var boton = document.getElementById('btn-crear-cita');
    var inputFecha = document.getElementById('input-fecha');
    var contFranjas = document.getElementById('contenedor-franjas');
    var avisoFranjas = document.getElementById('aviso-franjas');
    var resumen = document.getElementById('resumen-cita');
    if (!form || !inputFecha || !contFranjas) return;

    var estado = {
        fecha: '',
        hora: '',           // 'HH:MM' (24h, formato del backend)
        franjas: []
    };

    /**
     * Limpia SÓLO los mensajes de error (alert-danger), nunca los de éxito.
     * Hace falta porque recargar los vehículos re-dispara el callback de
     * selección y no queremos borrar "Vehículo registrado" ni "actualizado".
     */
    function limpiarErrores() {
        if (!alertas) return;
        if (alertas.querySelector('.alert-danger')) limpiarMensajes(alertas);
    }

    /** --- Paso 2: fecha y franjas --------------------------------------- */

    function pintarFranjas() {
        CitasUtils.renderFranjas(contFranjas, estado.franjas, estado.hora, function (hora) {
            estado.hora = hora;
            pintarFranjas();      // re-render para marcar la pill activa
            pintarResumen();
            limpiarErrores();     // p.ej. "la franja está ocupada": se limpia al elegir otra
        });
    }

    function esDomingo(isoDate) {
        if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
        var p = isoDate.split('-');
        var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
        return d.getUTCDay() === 0;
    }

    function cargarFranjas() {
        estado.hora = '';
        estado.franjas = [];
        pintarResumen();

        if (!estado.fecha) {
            contFranjas.innerHTML =
                '<p class="franja-vacia mb-0"><i class="fa fa-calendar me-2"></i>' +
                'Elegí una fecha para ver las franjas disponibles.</p>';
            return;
        }

        if (esDomingo(estado.fecha)) {
            contFranjas.innerHTML =
                '<p class="franja-vacia mb-0 text-danger"><i class="fa fa-calendar-times me-2"></i>' +
                'Los domingos no se atiende. Elija de lunes a viernes o sábado (hasta las 14:00).</p>';
            return;
        }

        contFranjas.innerHTML =
            '<p class="franja-vacia mb-0">' +
            '<span class="spinner-border spinner-border-sm me-2" role="status"></span>' +
            'Cargando franjas...</p>';

        CitasUtils.getDisponibilidad(estado.fecha)
            .then(function (payload) {
                // Si mientras cargaba el usuario cambió la fecha, se ignora.
                if (inputFecha.value !== estado.fecha) return;
                estado.franjas = CitasUtils.extraerFranjas(payload);
                pintarFranjas();
            })
            .catch(function (err) {
                contFranjas.innerHTML =
                    '<p class="franja-vacia mb-0 text-danger"><i class="fa fa-exclamation-circle me-2"></i>' +
                    CitasUtils.escapar((err && err.message) || 'No se pudieron cargar las franjas.') + '</p>';
            });
    }

    function wireFecha() {
        var hoy = CitasUtils.hoyISO();
        inputFecha.min = hoy;
        if (!inputFecha.value) inputFecha.value = hoy;
        estado.fecha = inputFecha.value;

        inputFecha.addEventListener('change', function () {
            estado.fecha = this.value;
            cargarFranjas();
        });

        cargarFranjas();
    }

    /** --- Paso 3: duración y resumen ------------------------------------ */

    /** Opción de "Tipo de trabajo" actualmente elegida (o null). */
    function opcionTrabajo() {
        if (!form.duracion) return null;
        var opts = form.duracion.selectedOptions;
        return (opts && opts[0]) ? opts[0] : null;
    }

    /** Nombre del trabajo elegido, p.ej. "Cambio de aceite y filtro". */
    function trabajoSeleccionado() {
        var opt = opcionTrabajo();
        if (!opt) return '';
        return (opt.getAttribute('data-trabajo') || opt.textContent || '').trim();
    }

    /** Duración en minutos que implica el trabajo elegido. */
    function duracionSeleccionada() {
        var opt = opcionTrabajo();
        var n = opt ? parseInt(opt.value, 10) : NaN;
        return n > 0 ? n : 60;
    }

    function pintarAvisoFranjas() {
        if (!avisoFranjas) return;
        var min = duracionSeleccionada();
        if (min <= 60) {
            avisoFranjas.hidden = true;
            avisoFranjas.innerHTML = '';
            return;
        }
        var franjas = Math.ceil(min / 60);
        avisoFranjas.hidden = false;
            avisoFranjas.innerHTML =
                '<i class="fa fa-info-circle me-2"></i>El tiempo estimado depende del trabajo y puede requerir varias horas. El mecánico confirmará la duración exacta al revisar el vehículo.';
    }

    function pintarResumen() {
        if (!resumen) return;
        var vehiculo = (typeof MisVehiculos !== 'undefined') ? MisVehiculos.obtenerSeleccion() : null;

        // El resumen sólo aparece cuando los tres datos duros están definidos
        if (!vehiculo || !estado.fecha || !estado.hora) {
            resumen.hidden = true;
            resumen.innerHTML = '';
            return;
        }

        resumen.hidden = false;
        resumen.innerHTML =
            '<i class="fa fa-clipboard-check me-2"></i>Vas a reservar: <strong>' +
            CitasUtils.escapar(CitasUtils.etiquetaVehiculo(vehiculo)) +
            ' · ' + CitasUtils.escapar(CitasUtils.fechaLegible(estado.fecha)) +
            ' · ' + CitasUtils.escapar(CitasUtils.aHoraLegible(estado.hora)) +
            ' · ' + CitasUtils.escapar(trabajoSeleccionado() || 'Trabajo a definir') +
            ' (' + CitasUtils.escapar(CitasUtils.duracionLegible(duracionSeleccionada())) + ')' +
            '</strong>';
    }

    /** --- Alta ----------------------------------------------------------- */

    function crearCita(e) {
        e.preventDefault();
        limpiarMensajes(alertas);

        if (typeof MisVehiculos !== 'undefined') {
            var panelRegistro = document.getElementById('panel-registro-vehiculo') || document.querySelector('[data-panel-registro]');
            var mostrandoRegistro = panelRegistro ? !panelRegistro.hidden : false;
            var inputFotoNuevo = document.getElementById('input-foto-nuevo');
            if (mostrandoRegistro && inputFotoNuevo && inputFotoNuevo.files && inputFotoNuevo.files.length === 0) {
                mostrarError(alertas, 'Tenés que cargar una foto del vehículo nuevo.');
                if (inputFotoNuevo.classList) inputFotoNuevo.classList.add('is-invalid');
                inputFotoNuevo.focus();
                return;
            }
            if (inputFotoNuevo && inputFotoNuevo.classList) inputFotoNuevo.classList.remove('is-invalid');
        }

        var vehiculoId = (typeof MisVehiculos !== 'undefined') ? MisVehiculos.seleccionId() : null;
        if (vehiculoId == null) {
            mostrarError(alertas, 'Elija un vehículo en el paso 1. Si no tiene ninguno cargado, regístrelo ahí mismo.');
            return;
        }
        if (!estado.fecha) {
            mostrarError(alertas, 'Elija el día de la cita.');
            return;
        }
        if (esDomingo(estado.fecha)) {
            mostrarError(alertas, 'Los domingos no se atiende. Elija otro día.');
            return;
        }
        if (!estado.hora) {
            mostrarError(alertas, 'Elija una franja horaria disponible.');
            return;
        }

        var body = {
            id_vehiculo: vehiculoId,
            fecha: estado.fecha,                 // YYYY-MM-DD
            hora: estado.hora,                   // HH:MM (24h)
            duracion_minutos: duracionSeleccionada()
        };
        // El tipo de trabajo encabeza la descripción para que el taller lo vea
        // aunque el cliente no escriba nada: `cita_mecanica` no tiene una columna
        // propia para el servicio, y la descripción es el único campo libre.
        var trabajo = trabajoSeleccionado();
        var textoCliente = (form.descripcion.value || '').trim();
        var descripcion = [trabajo, textoCliente].filter(Boolean).join(' — ');
        if (descripcion) body.descripcion = descripcion;
        var restaurar = botonCargando(boton, 'Agendando...');

        API.post('/api/mis-citas', body, { token: true })
            .then(function () {
                // Éxito: no se restaura el botón, la página está por cambiar.
                window.location.href = 'mis-citas.html?creada=1';
            })
            .catch(function (err) {
                restaurar();
                // Errores típicos: "La franja horaria solicitada ya está ocupada. Elija otro horario"
                mostrarError(alertas, (err && err.message) || 'No se pudo crear la cita.');
                // El formulario NO se limpia: sólo hay que cambiar la franja.
            });
    }

    /** --- Init ------------------------------------------------------------ */

    function init() {
        if (typeof MisVehiculos !== 'undefined') {
            MisVehiculos.init({
                seleccionable: true,
                onSeleccion: function () {
                    pintarResumen();
                    limpiarErrores();
                }
            });
        }

        wireFecha();

        if (form.duracion) {
            form.duracion.addEventListener('change', function () {
                pintarAvisoFranjas();
                pintarResumen();
            });
            pintarAvisoFranjas();
        }

        if (form.descripcion) {
            form.descripcion.addEventListener('input', pintarResumen);
        }

        form.addEventListener('submit', crearCita);
        pintarResumen();
    }

    init();
})();
