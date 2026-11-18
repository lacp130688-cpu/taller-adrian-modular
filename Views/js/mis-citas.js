/**
 * js/mis-citas.js — Listado de citas del cliente (mis-citas.html), rol CLIENTE.
 *
 * Endpoints:
 *   GET    /api/mis-citas?limit&offset   -> { data, meta: { total, limit, offset } }
 *   PATCH  /api/mis-citas/[id]           { fecha?, hora?, descripcion?, duracion_minutos? }
 *   DELETE /api/mis-citas/[id]
 *   GET    /api/citas/[id]/pdf           (blob, ver CitasUtils.descargarPdf)
 *
 * Criterio de UX (pedido del brief): las citas ATENDIDA o CANCELADA NO
 * muestran los botones de editar/eliminar (CitasUtils.citaFinalizada),
 * aunque el backend permita el PATCH/DELETE. El PDF siempre está disponible.
 */
(function () {
    'use strict';

    if (typeof guardPagina === 'undefined' || !guardPagina(['CLIENTE'])) return;
    if (typeof API === 'undefined' || typeof CitasUtils === 'undefined') return;

    var POR_PAGINA = 6;

    var contenedor = document.getElementById('contenedor-citas');
    var paginacion = document.getElementById('paginacion-citas');
    var alertas = document.getElementById('mis-citas-alertas');
    var formEditar = document.getElementById('form-editar-cita');
    var modalEl = document.getElementById('modal-editar-cita');
    if (!contenedor) return;

    var estado = {
        pagina: 1,
        total: 0,
        citas: [],
        vehiculos: {},        // id -> vehículo (para enriquecer el listado)
        editandoId: null,
        modal: null
    };

    /** --- Utilidades ------------------------------------------------------ */

    function etiquetaVehiculo(id) {
        var v = estado.vehiculos[id];
        if (v) return CitasUtils.etiquetaVehiculo(v);
        // Sin datos (o falló GET /api/mis-vehiculos): al menos la referencia
        return 'Vehículo #' + (id != null ? id : '?');
    }

    function citaDe(id) {
        return estado.citas.filter(function (c) { return c.id === id; })[0] || null;
    }

    /**
     * El data-id de la card llega como string; el backend devuelve ids numéricos.
     * Se normaliza para que las comparaciones estrictas (citaDe) funcionen.
     */
    function idDe(valor) {
        if (valor == null || valor === '') return null;
        var n = Number(valor);
        return isNaN(n) ? valor : n;
    }

    /** --- Carga ----------------------------------------------------------- */

    function cargarVehiculos() {
        return CitasUtils.getVehiculos({ limit: 100, offset: 0 })
            .then(function (res) {
                estado.vehiculos = {};
                (res.lista || []).forEach(function (v) { estado.vehiculos[v.id] = v; });
            })
            .catch(function () {
                // No bloquea el listado: las citas se muestran con "Vehículo #id"
                estado.vehiculos = {};
            });
    }

    /**
     * @param {boolean} [permiteReintento] protege contra meta.total incoherente
     *   (si el backend dice que hay citas pero devuelve la página vacía, se
     *   retrocede UNA sola vez y si no, se muestra el estado vacío).
     */
    function cargarCitas(permiteReintento) {
        var offset = (estado.pagina - 1) * POR_PAGINA;

        contenedor.innerHTML =
            '<div class="col-12 text-center py-5">' +
            '<div class="spinner-border text-primary" role="status"></div>' +
            '<p class="mt-3 mb-0 text-muted">Cargando tus citas...</p></div>';

        CitasUtils.getCitas({ limit: POR_PAGINA, offset: offset })
            .then(function (res) {
                estado.citas = res.lista || [];
                estado.total = (res.meta && typeof res.meta.total === 'number')
                    ? res.meta.total
                    : estado.citas.length;
                // Si al borrar/ editar se vació la página, se retrocede una
                if (estado.citas.length === 0 && estado.total > 0 && offset >= estado.total &&
                    permiteReintento !== false) {
                    estado.pagina = Math.max(1, Math.ceil(estado.total / POR_PAGINA));
                    return cargarCitas(false);
                }
                render();
            })
            .catch(function (err) {
                contenedor.innerHTML =
                    '<div class="col-12"><div class="comment-empty">' +
                    '<i class="fas fa-exclamation-circle"></i>' +
                    CitasUtils.escapar((err && err.message) || 'No pudimos cargar tus citas.') +
                    '</div></div>';
                if (paginacion) paginacion.innerHTML = '';
            });
    }

    /** --- Render ---------------------------------------------------------- */

    function tarjeta(c, indice) {
        var retraso = (0.1 + (indice % 4) * 0.2).toFixed(1);
        var finalizada = CitasUtils.citaFinalizada(c.estado);
        var horaPasando = typeof CitasUtils.citaHoraPasando === 'function' && CitasUtils.citaHoraPasando(c);
        var proxima = typeof CitasUtils.citaProxima === 'function' && CitasUtils.citaProxima(c);

        // El PDF siempre está disponible; editar/eliminar sólo mientras
        // la cita esté activa (ver criterio de UX en el encabezado).
        // Si la hora ya pasó, el usuario no puede reprogramar para otra hora.
        // Confirmar sólo tiene sentido antes del inicio y sin confirmación previa.
        var puedeConfirmar = c.estado === 'PROGRAMADA' && !c.confirmada_en && !horaPasando;
        var acciones =
            (puedeConfirmar
                ? '<button type="button" class="btn btn-sm btn-primary" data-accion="confirmar">' +
                    '<i class="fa fa-check me-1"></i>Confirmar asistencia</button>'
                : '') +
            '<button type="button" class="btn btn-sm btn-outline-primary" data-accion="pdf">' +
                '<i class="fa fa-file-pdf me-1"></i>PDF</button>';
        if (!finalizada) {
            if (!horaPasando) {
                acciones +=
                    '<button type="button" class="btn btn-sm btn-outline-secondary" data-accion="editar">' +
                        '<i class="fa fa-pen me-1"></i>Editar</button>';
            }
            acciones +=
                '<button type="button" class="btn btn-sm btn-outline-danger" data-accion="eliminar">' +
                    '<i class="fa fa-trash me-1"></i>Eliminar</button>';
        }

        var descripcion = (c.descripcion || '').trim();
        var alertaHora = horaPasando
            ? '<div class="alert alert-warning py-2 px-3 mt-2 mb-0 small">' +
                '<i class="fa fa-exclamation-triangle me-1"></i>' +
                'Tu hora de cita está pasando. No podés cambiarla para la siguiente hora. Si no llegás, la cita se cancelará automáticamente 1 hora después del horario; contactá al taller si necesitás reprogramar.' +
              '</div>'
            : '';
        var avisoProxima = proxima
            ? '<div class="alert alert-info py-2 px-3 mt-2 mb-0 small">' +
                '<i class="fa fa-clock me-1"></i>' +
                CitasUtils.escapar(CitasUtils.textoCitaProxima(c)) +
              '</div>'
            : '';

        return '' +
            '<div class="col-lg-6">' +
                '<div class="comment-item cita-item wow fadeInUp' + (horaPasando ? ' border border-warning' : '') + '" data-wow-delay="' + retraso + 's" data-id="' +
                    CitasUtils.escapar(c.id) + '">' +
                    '<div class="comment-head">' +
                        '<div class="comment-avatar"><i class="fa fa-car"></i></div>' +
                        '<div class="comment-meta">' +
                            '<h5>' + CitasUtils.escapar(etiquetaVehiculo(c.id_vehiculo)) + '</h5>' +
                            CitasUtils.badgeEstado(c.estado) +
                            (typeof CitasUtils.badgeConfirmacion === 'function'
                                ? CitasUtils.badgeConfirmacion(c)
                                : '') +
                            (horaPasando ? ' <span class="badge bg-warning text-dark ms-1">Hora pasando</span>' : '') +
                            (proxima ? ' <span class="badge bg-info text-dark ms-1">Próxima</span>' : '') +
                        '</div>' +
                    '</div>' +
                    '<div class="comment-body">' +
                        '<p class="cita-linea mb-1">' +
                            '<i class="fa fa-calendar-alt me-2"></i>' + CitasUtils.escapar(CitasUtils.fechaLegible(c.fecha)) +
                            '<span class="cita-sep"></span>' +
                            '<i class="fa fa-clock me-2"></i>' + CitasUtils.escapar(CitasUtils.aHoraLegible(c.hora)) +
                            '<span class="cita-sep"></span>' +
                            '<i class="fa fa-hourglass-half me-2"></i>' + CitasUtils.escapar(CitasUtils.duracionLegible(c.duracion_minutos)) +
                        '</p>' +
                        (descripcion
                            ? '<p class="cita-desc mb-0"><i class="fa fa-sticky-note me-2"></i>' +
                                CitasUtils.escapar(descripcion) + '</p>'
                            : '') +
                        alertaHora +
                        avisoProxima +
                    '</div>' +
                    '<div class="cita-acciones">' + acciones + '</div>' +
                '</div>' +
            '</div>';
    }

    function render() {
        // Avisos generales (no pisan mensajes de éxito/error recientes).
        if (alertas && !alertas.querySelector('.alert-success') && !alertas.querySelector('.alert-danger')) {
            var vencidas = (estado.citas || []).filter(function (c) {
                return typeof CitasUtils.citaHoraPasando === 'function' && CitasUtils.citaHoraPasando(c);
            });
            var proximas = (estado.citas || []).filter(function (c) {
                return typeof CitasUtils.citaProxima === 'function' && CitasUtils.citaProxima(c);
            });
            if (vencidas.length || proximas.length) {
                var html = '';
                if (vencidas.length) {
                    html +=
                        '<div class="alert alert-warning" role="alert">' +
                        '<i class="fa fa-exclamation-triangle me-2"></i>' +
                        'Tenés ' + vencidas.length + ' cita' + (vencidas.length > 1 ? 's' : '') +
                        ' con la hora pasando. No podés cambiarla para la siguiente hora; contactá al taller si necesitás reprogramar o cancelar.' +
                        '</div>';
                }
                if (proximas.length) {
                    html +=
                        '<div class="alert alert-info" role="alert">' +
                        '<i class="fa fa-clock me-2"></i>' +
                        'Tenés ' + proximas.length + ' cita' + (proximas.length > 1 ? 's' : '') +
                        ' próxima' + (proximas.length > 1 ? 's' : '') + ' en las próximas 24 horas.' +
                        '</div>';
                }
                alertas.innerHTML = html;
                alertas.hidden = false;
            } else {
                limpiarMensajes(alertas);
            }
        }

        if (!estado.citas.length) {
            contenedor.innerHTML =
                '<div class="col-12"><div class="comment-empty">' +
                '<i class="fas fa-calendar-plus"></i>' +
                'Todavía no tenés citas agendadas.' +
                '<div class="mt-3">' +
                '<a href="citas.html" class="btn btn-primary py-2 px-4">Reservar una cita' +
                '<i class="fa fa-arrow-right ms-2"></i></a>' +
                '</div></div></div>';
            if (paginacion) paginacion.innerHTML = '';
            return;
        }

        var html = '<div class="row g-4">';
        estado.citas.forEach(function (c, i) { html += tarjeta(c, i); });
        html += '</div>';
        contenedor.innerHTML = html;

        // Animación de entrada (los nodos nacen después de WOW, como en home.js)
        if (typeof $ !== 'undefined') {
            $('.wow', contenedor).each(function () {
                if (this.classList) this.classList.add('animated', 'fadeInUp');
            });
        }

        renderPaginacion();
    }

    function renderPaginacion() {
        if (!paginacion) return;
        var paginas = Math.max(1, Math.ceil(estado.total / POR_PAGINA));
        if (estado.total <= POR_PAGINA) {
            paginacion.innerHTML = '';
            return;
        }
        var desde = (estado.pagina - 1) * POR_PAGINA + 1;
        var hasta = Math.min(estado.pagina * POR_PAGINA, estado.total);

        paginacion.innerHTML =
            '<nav aria-label="Paginación de citas" class="d-flex align-items-center justify-content-center gap-3">' +
                '<button type="button" class="btn btn-sm btn-outline-secondary" data-pag="anterior"' +
                    (estado.pagina <= 1 ? ' disabled' : '') + '>' +
                    '<i class="fa fa-chevron-left me-1"></i>Anterior</button>' +
                '<span class="paginacion-texto">Citas ' + desde + '–' + hasta + ' de ' + estado.total + '</span>' +
                '<button type="button" class="btn btn-sm btn-outline-secondary" data-pag="siguiente"' +
                    (estado.pagina >= paginas ? ' disabled' : '') + '>Siguiente' +
                    '<i class="fa fa-chevron-right ms-1"></i></button>' +
            '</nav>';
    }

    /** --- Acciones por cita ---------------------------------------------- */

    function descargar(id, boton) {
        limpiarMensajes(alertas);
        var restaurar = botonCargando(boton, 'PDF...');
        CitasUtils.descargarPdf(id)
            .then(restaurar)
            .catch(function (err) {
                restaurar();
                mostrarError(alertas, mensajeDeError(err, 'No se pudo abrir el PDF.'));
            });
    }

    /**
     * Confirma la asistencia - POST /api/mis-citas/[id]/confirmar.
     * El backend responde 409 si la cita ya fue cancelada o atendida; ese
     * mensaje se muestra tal cual y la lista se recarga para reflejarlo.
     */
    function confirmarAsistencia(id, boton) {
        limpiarMensajes(alertas);
        var restaurar = botonCargando(boton, 'Confirmando...');
        API.post('/api/mis-citas/' + id + '/confirmar', {}, { token: true })
            .then(function () {
                restaurar();
                mostrarExito(alertas, 'Cita confirmada. Te esperamos.');
                return cargarCitas();
            })
            .catch(function (err) {
                restaurar();
                mostrarError(alertas, (err && err.message) || 'No se pudo confirmar la cita.');
            });
    }

    function eliminar(id) {
        var c = citaDe(id);
        var etiqueta = c ? (etiquetaVehiculo(c.id_vehiculo) + ' · ' +
            CitasUtils.fechaLegible(c.fecha) + ' ' + c.hora) : ('cita #' + id);

        if (!window.confirm('¿Eliminar la cita del ' + etiqueta + '?\n\nEsta acción no se puede deshacer.')) {
            return;
        }

        API.del('/api/mis-citas/' + id, { token: true })
            .then(function () {
                mostrarExito(alertas, 'Cita eliminada.');
                return cargarCitas();
            })
            .catch(function (err) {
                mostrarError(alertas, (err && err.message) || 'No se pudo eliminar la cita.');
            });
    }

    /** --- Modal de edición ------------------------------------------------ */

    function abrirEdicion(id) {
        var c = citaDe(id);
        if (!c || !formEditar || typeof bootstrap === 'undefined') return;
        if (typeof CitasUtils.citaHoraPasando === 'function' && CitasUtils.citaHoraPasando(c)) {
            mostrarError(alertas, 'Tu hora de cita ya está pasando. No podés cambiarla para la siguiente hora; contactá al taller para reprogramar o cancelar.');
            return;
        }

        estado.editandoId = id;
        var hoy = CitasUtils.hoyISO();
        var fechaCita = String(c.fecha || '').slice(0, 10);

        // No se puede elegir una fecha pasada, pero sí conservar la actual
        // de una cita vencida (para editar sólo la hora o la descripción).
        formEditar.fecha.min = (fechaCita && fechaCita < hoy) ? fechaCita : hoy;
        formEditar.fecha.value = fechaCita;
        formEditar.hora.value = String(c.hora || '').slice(0, 5);
        formEditar.descripcion.value = c.descripcion || '';

        // Asegura que la duración actual exista entre las opciones del select
        var duracionActual = String(c.duracion_minutos || 60);
        var select = formEditar.duracion;
        var existe = Array.prototype.some.call(select.options, function (o) {
            return o.value === duracionActual;
        });
        if (!existe) {
            var opt = document.createElement('option');
            opt.value = duracionActual;
            opt.textContent = CitasUtils.duracionLegible(duracionActual) || (duracionActual + ' min');
            select.appendChild(opt);
        }
        select.value = duracionActual;

        limpiarMensajes(formEditar.querySelector('.modal-alertas'));
        ['fecha', 'hora'].forEach(function (n) { formEditar[n].classList.remove('is-invalid'); });

        if (!estado.modal) estado.modal = new bootstrap.Modal(modalEl);
        estado.modal.show();
    }

    function guardarEdicion(e) {
        e.preventDefault();
        var alertasModal = formEditar.querySelector('.modal-alertas');
        limpiarMensajes(alertasModal);

        var fecha = formEditar.fecha.value;
        var hora = String(formEditar.hora.value || '').slice(0, 5);
        var duracion = parseInt(formEditar.duracion.value, 10) || 60;
        var descripcion = (formEditar.descripcion.value || '').trim();

        formEditar.fecha.classList.toggle('is-invalid', !fecha);
        formEditar.hora.classList.toggle('is-invalid', !hora);
        if (!fecha || !hora) {
            mostrarError(alertasModal, 'Elija la fecha y la hora de la cita.');
            return;
        }

        var body = {
            fecha: fecha,                                   // YYYY-MM-DD
            hora: hora,                                     // HH:MM (24h)
            duracion_minutos: duracion
            //descripcion se omite vacío: el campo es opcional en el backend y
            // así no se rompe un PATCH que sólo cambia fecha/hora.
            // (para vaciar una descripción existente hace falta el endpoint
            //  que soporte string vacío; ver reporte de supuestos)
        };
        if (descripcion) body.descripcion = descripcion;

        var boton = formEditar.querySelector('[type="submit"]');
        var restaurar = botonCargando(boton, 'Guardando...');

        API.patch('/api/mis-citas/' + estado.editandoId, body, { token: true })
            .then(function () {
                restaurar();
                if (estado.modal) estado.modal.hide();
                mostrarExito(alertas, 'Cita actualizada.');
                return cargarCitas();
            })
            .catch(function (err) {
                restaurar();
                mostrarError(alertasModal, (err && err.message) || 'No se pudo editar la cita.');
            });
    }

    /** --- Eventos (delegación) ------------------------------------------- */

    function wire() {
        contenedor.addEventListener('click', function (e) {
            var card = e.target.closest('.cita-item');
            if (!card) return;
            var id = idDe(card.getAttribute('data-id'));
            if (id == null) return;

            var boton = e.target.closest('[data-accion]');
            if (!boton || boton.disabled) return;

            var accion = boton.getAttribute('data-accion');
            if (accion === 'pdf') descargar(id, boton);
            else if (accion === 'confirmar') confirmarAsistencia(id, boton);
            else if (accion === 'editar') abrirEdicion(id);
            else if (accion === 'eliminar') eliminar(id);
        });

        if (paginacion) {
            paginacion.addEventListener('click', function (e) {
                var btn = e.target.closest('[data-pag]');
                if (!btn || btn.disabled) return;
                if (btn.getAttribute('data-pag') === 'anterior' && estado.pagina > 1) {
                    estado.pagina--;
                } else if (btn.getAttribute('data-pag') === 'siguiente') {
                    estado.pagina++;
                } else {
                    return;
                }
                cargarCitas();
                window.scrollTo({ top: 0, behavior: 'smooth' });
            });
        }

        if (formEditar) formEditar.addEventListener('submit', guardarEdicion);
    }

    /** --- Init ------------------------------------------------------------ */

    function init() {
        // ?creada=1 -> mensaje de éxito (y se limpia el parámetro para que no
        // vuelva a aparecer si el usuario recarga la página)
        var params = new URLSearchParams(window.location.search);
        if (params.get('creada') === '1') {
            mostrarExito(alertas, 'Cita creada correctamente. Te vamos a estar esperando.');
            params.delete('creada');
            var limpia = window.location.pathname + (params.toString() ? '?' + params.toString() : '');
            window.history.replaceState(null, '', limpia);
        }

        wire();
        cargarVehiculos().then(function () {
            cargarCitas();
        });

        // Refresco liviano para detectar cuando una cita pasa a "hora pasando".
        setInterval(function () {
            if (document.hidden) return;
            if (modalEl && modalEl.classList && modalEl.classList.contains('show')) return;
            cargarCitas(false);
        }, 60000);
    }

    init();
})();
