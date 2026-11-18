/**
 * js/mis-vehiculos.js — Widget de vehículos del cliente.
 * Se carga en citas.html (Paso 1) y reutiliza los ids del DOM de esa página.
 *
 * Endpoints (rol CLIENTE, Bearer token):
 *   GET    /api/mis-vehiculos?limit&offset
 *   POST   /api/mis-vehiculos                 { placa, marca, modelo, anio, color }
 *   PATCH  /api/mis-vehiculos/[id]            { placa?, marca?, modelo?, anio?, color? }
 *   DELETE /api/mis-vehiculos/[id]
 *   POST   /api/vehiculos/[id]/foto           multipart, campo "foto" (JPG/PNG/WEBP ≤ 5 MB)
 *   DELETE /api/vehiculos/[id]/foto
 *
 * La foto se SUBE A SUPABASE STORAGE vía el backend: en la BD sólo queda
 * `foto_url`. Nunca se guarda el archivo en el frontend.
 *
 * Depende de: js/api.js (API, mostrarError, mostrarExito) y
 * js/citas-utils.js (CitasUtils.escapar / etiquetaVehiculo / getVehiculos).
 */
(function (global) {
    'use strict';

    // Shared validation rules: js/reglas.js is the single source of truth for
    // the workshop's identifiers (the frontend mirror of the backend
    // `lib/validations/reglas.ts`). It MUST be loaded before this file.
    var Reglas = global.ReglasTaller || null;

    // The literal below is only a FALLBACK for the case where js/reglas.js
    // was not loaded.
    var PLACA_RE = Reglas ? Reglas.PLACA_REGEX : /^\d{1,4}[A-Za-z]{3}$/;
    var MODELO_RE = Reglas ? Reglas.MODELO_VEHICULO_REGEX : /^[A-Za-z\u00c0-\u00ff0-9][A-Za-z\u00c0-\u00ff0-9\-\/]*(?: [A-Za-z\u00c0-\u00ff0-9][A-Za-z\u00c0-\u00ff0-9\-\/]*)?$/;

    var MAX_FOTO_BYTES = 5 * 1024 * 1024; // 5 MB (límite del backend)
    var TIPOS_FOTO = ['image/jpeg', 'image/png', 'image/webp'];

    var estado = {
        inicializado: false,
        seleccionable: false,
        onSeleccion: null,
        seleccionId: null,
        lista: [],
        contenedor: null,
        alertas: null,
        panelRegistro: null,
        botonAgregar: null,
        formRegistro: null,
        formEditar: null,
        modalEditar: null,
        inputFoto: null,
        inputFotoNuevo: null,
        previewFotoNuevo: null,
        idFotoPendiente: null,
        editandoId: null,
        camaraStream: null,
        camaraCapturaBlob: null,
        // Conexiones del desplegable de marca (alta y edicion) con su input
        // de escape "Otra marca". Ver js/marca-vehiculo.js.
        marcaRegistro: null,
        marcaEdicion: null
    };

    function U() {
        return global.CitasUtils;
    }

    function nodo(sel) {
        return typeof sel === 'string' ? document.querySelector(sel) : sel;
    }

    /**
     * Lee el data-id de una card y lo devuelve numérico si lo es
     * (el backend usa ids seriales; si algún día fuera UUID queda el string).
     */
    function idDe(card) {
        var crudo = card && card.getAttribute('data-id');
        if (crudo == null || crudo === '') return null;
        var n = Number(crudo);
        return !isNaN(n) ? n : crudo;
    }

    /** --- Render --------------------------------------------------------- */

    /** HTML interior de la zona de foto (foto real o placeholder + chapa). */
    function htmlFoto(v, urlForzada) {
        var u = urlForzada || v.foto_url;
        var etiqueta = U().etiquetaVehiculo(v);
        var html = u
            ? '<img class="vehiculo-foto-img" src="' + U().escapar(u) + '" alt="' + U().escapar(etiqueta) + '">'
            : '<div class="vehiculo-foto-ph"><i class="fa fa-car"></i></div>';
        if (v.placa) {
            html += '<span class="vehiculo-placa">' + U().escapar(v.placa) + '</span>';
        }
        if (estado.seleccionable && estado.seleccionId === v.id) {
            html += '<span class="vehiculo-check"><i class="fa fa-check"></i></span>';
        }
        return html;
    }

    function tarjeta(v, indice) {
        var retraso = (0.1 + (indice % 4) * 0.2).toFixed(1);
        var activa = estado.seleccionable && estado.seleccionId === v.id;
        var seleccionable = estado.seleccionable;
        var sub = [v.anio, v.color].filter(Boolean).join(' · ');

        return '' +
            // La grilla vive dentro de una columna angosta (col-lg-5 de
            // citas.html): una card por fila deja la foto a ancho completo.
            '<div class="col-12">' +
                '<div class="vehiculo-card wow fadeInUp' + (activa ? ' seleccionada' : '') + '" ' +
                    'data-wow-delay="' + retraso + 's" data-id="' + U().escapar(v.id) + '"' +
                    (seleccionable ? ' role="button" tabindex="0" aria-pressed="' + (activa ? 'true' : 'false') + '"' : '') +
                    '>' +
                    '<div class="vehiculo-foto">' + htmlFoto(v) + '</div>' +
                    '<div class="vehiculo-datos">' +
                        '<h6 class="mb-1">' + U().escapar(U().etiquetaVehiculo(v)) + '</h6>' +
                        (sub ? '<small class="text-muted">' + U().escapar(sub) + '</small>' : '') +
                    '</div>' +
                    '<div class="vehiculo-acciones">' +
                        '<button type="button" class="btn btn-sm btn-primary" data-accion="foto" ' +
                            'title="Subir foto del vehículo"><i class="fa fa-camera"></i><span class="ms-1 d-none d-sm-inline">Foto</span></button>' +
                        '<button type="button" class="btn btn-sm btn-outline-secondary" data-accion="editar" ' +
                            'title="Editar vehículo"><i class="fa fa-pen"></i></button>' +
                        '<button type="button" class="btn btn-sm btn-outline-danger" data-accion="eliminar" ' +
                            'title="Eliminar vehículo"><i class="fa fa-trash"></i></button>' +
                    '</div>' +
                '</div>' +
            '</div>';
    }

    function render() {
        if (!estado.contenedor) return;

        if (estado.lista.length === 0) {
            estado.contenedor.innerHTML =
                '<div class="col-12"><div class="vehiculo-vacio">' +
                '<i class="fas fa-car"></i>' +
                '<p class="mb-0">Todavía no cargaste ningún vehículo. Registrá el tuyo para poder pedir una cita.</p>' +
                '</div></div>';
        } else {
            var html = '';
            estado.lista.forEach(function (v, i) { html += tarjeta(v, i); });
            estado.contenedor.innerHTML = html;

            // Los nodos se crean después de que main-site.js inicializó WOW:
            // se aplica la animación de entrada manualmente (igual que home.js).
            if (typeof global.jQuery !== 'undefined') {
                global.jQuery('.wow', estado.contenedor).each(function () {
                    if (this.classList) this.classList.add('animated', 'fadeInUp');
                });
            }
        }

        // Panel de registro: visible sólo si no hay vehículos o si el usuario
        // pidió "Agregar otro"; el botón sólo aparece con al menos uno cargado.
        var vacio = estado.lista.length === 0;
        if (estado.botonAgregar) estado.botonAgregar.hidden = vacio;
        if (vacio && estado.panelRegistro) estado.panelRegistro.hidden = false;
        if (!vacio && estado.panelRegistro && !estado.panelRegistro.dataset.abiertoManual) {
            estado.panelRegistro.hidden = true;
        }
    }

    /** --- Selección ------------------------------------------------------ */

    function avisarSeleccion() {
        if (typeof estado.onSeleccion === 'function') {
            estado.onSeleccion(estado.seleccionId, obtenerSeleccion());
        }
    }

    function obtenerSeleccion() {
        if (estado.seleccionId == null) return null;
        return estado.lista.filter(function (v) { return v.id === estado.seleccionId; })[0] || null;
    }

    function seleccionar(id) {
        estado.seleccionId = id;
        render();
        avisarSeleccion();
    }

    /** --- Carga ---------------------------------------------------------- */

    function recargar() {
        return U().getVehiculos({ limit: 50, offset: 0 })
            .then(function (res) {
                estado.lista = res.lista || [];
                // Si el vehículo seleccionado ya no existe, se limpia la selección
                var sigue = estado.lista.some(function (v) { return v.id === estado.seleccionId; });
                if (!sigue) {
                    estado.seleccionId = null;
                }
                render();
                avisarSeleccion();
                return estado.lista;
            })
            .catch(function (err) {
                // El mensaje va en el lugar de la grilla (contexto); no se
                // duplica en #vehiculo-alertas.
                if (estado.contenedor) {
                    estado.contenedor.innerHTML =
                        '<div class="col-12"><div class="vehiculo-vacio">' +
                        '<i class="fas fa-exclamation-circle"></i>' +
                        '<p class="mb-0">No pudimos cargar tus vehículos. ' +
                        U().escapar(err && err.message ? err.message : '') + '</p>' +
                        '</div></div>';
                }
                return [];
            });
    }

    /** --- Alta de vehículo ------------------------------------------------ */

    function marcarInvalido(campo, invalido) {
        if (campo) campo.classList.toggle('is-invalid', !!invalido);
    }

    /**
     * Arma el payload del vehiculo a partir del form.
     *
     * @param {HTMLFormElement} form
     * @param {object} [marcaCtrl] conexión del desplegable de marca (helper
     *        `MarcaVehiculo`): decide si se manda la opción elegida o el texto
     *        escrito cuando el dueño usó "Otra marca".
     */
    function cuerpoVehiculo(form, marcaCtrl) {
        var placa = (form.placa.value || '').trim().toUpperCase();
        var marca = marcaCtrl ? marcaCtrl.resolver() : (form.marca.value || '').trim();
        var modelo = (form.modelo.value || '').trim();
        var anio = (form.anio.value || '').trim();
        var color = (form.color.value || '').trim();
        var anioN = parseInt(anio, 10);
        var anioOk = /^\d{4}$/.test(anio) && anioN >= 1950 && anioN <= new Date().getFullYear() + 1;

        var ok = {
            // Formato de placa del taller: hasta 4 numeros y 3 letras.
            placa: PLACA_RE.test(placa),
            // Marca: del desplegable, o del texto escrito con "Otra marca".
            marca: marca.length >= 2,
            modelo: MODELO_RE.test(modelo),
            anio: anioOk,
            // `color` es un <select> cerrado: o hay color del catálogo, o está vacío.
            color: color.length > 0
        };
        ['placa', 'marca', 'modelo', 'anio', 'color'].forEach(function (n) {
            marcarInvalido(form[n], !ok[n]);
        });
        // Con "Otra marca" el dato que falta NO es la opcion elegida sino el
        // texto escrito: el select ya es valido, se marca el input.
        if (marcaCtrl && marcaCtrl.esOtra() && !ok.marca) {
            marcarInvalido(form.marca, false);
            marcarInvalido(marcaCtrl.input, true);
        }
        var todoOk = Object.keys(ok).every(function (k) { return ok[k]; });
        if (!todoOk) return null;

        return { placa: placa, marca: marca, modelo: modelo, anio: anioN, color: color };
    }

    function wireRegistro() {
        var form = estado.formRegistro;
        if (!form) return;

        form.addEventListener('submit', function (e) {
            e.preventDefault();
            var body = cuerpoVehiculo(form, estado.marcaRegistro);
            if (!body) {
                mostrarError(estado.alertas, 'Revisá los campos marcados del vehículo.');
                return;
            }
            // Foto opcional: se captura ANTES del reset del form (el reset limpia el input file).
            var archivoNuevo = (estado.inputFotoNuevo && estado.inputFotoNuevo.files && estado.inputFotoNuevo.files[0]) || null;
            var boton = form.querySelector('[type="submit"]');
            var restaurar = botonCargando(boton, 'Guardando...');

            // NO se envía id_cliente: lo resuelve el backend con el token.
            API.post('/api/mis-vehiculos', body, { token: true })
                .then(function (vehiculo) {
                    restaurar();
                    form.reset();
                    if (estado.inputFotoNuevo) estado.inputFotoNuevo.value = '';
                    ocultarPreviewFotoNueva();
                    cerrarCamaraNuevo();
                    var nombreSpan = document.getElementById('nombre-archivo-foto');
                    if (nombreSpan) nombreSpan.value = '';
                    if (estado.panelRegistro) delete estado.panelRegistro.dataset.abiertoManual;
                    mostrarExito(estado.alertas, 'Vehículo registrado. Ahora podés pedir tu cita.');
                    var nuevoId = vehiculo && vehiculo.id;
                    return recargar().then(function () {
                        if (nuevoId != null) seleccionar(nuevoId);
                        // Sube la foto elegida en el alta (después de crear el vehículo).
                        if (nuevoId != null && archivoNuevo) subirFoto(nuevoId, archivoNuevo);
                    });
                })
                .catch(function (err) {
                    restaurar();
                    mostrarError(estado.alertas, (err && err.message) || 'No se pudo registrar el vehículo.');
                });
        });

        ['placa', 'marca', 'modelo', 'anio', 'color'].forEach(function (n) {
            if (form[n]) {
                form[n].addEventListener('input', function () { this.classList.remove('is-invalid'); });
            }
        });
    }

    /** --- Editar vehículo (modal) ---------------------------------------- */

    function abrirEdicion(id) {
        var v = estado.lista.filter(function (x) { return x.id === id; })[0];
        if (!v || !estado.formEditar) return;
        estado.editandoId = id;
        var form = estado.formEditar;
        form.placa.value = v.placa || '';
        form.modelo.value = v.modelo || '';
        form.anio.value = v.anio != null ? v.anio : '';
        form.color.value = v.color || '';
        // Si la marca guardada no esta en el catalogo, cae en "Otra marca"
        // y conserva el texto: editar no puede reescribir la marca.
        if (estado.marcaEdicion) {
            estado.marcaEdicion.seleccionar(v.marca || '');
        } else {
            form.marca.value = v.marca || '';
        }
        ['placa', 'marca', 'modelo', 'anio', 'color'].forEach(function (n) {
            marcarInvalido(form[n], false);
        });
        limpiarMensajes(form.querySelector('.modal-alertas'));

        if (estado.modalEditar) estado.modalEditar.show();
    }

    function wireEdicion() {
        var form = estado.formEditar;
        if (!form) return;

        form.addEventListener('submit', function (e) {
            e.preventDefault();
            var body = cuerpoVehiculo(form, estado.marcaEdicion);
            var alertas = form.querySelector('.modal-alertas');
            if (!body) {
                mostrarError(alertas, 'Revisá los campos marcados.');
                return;
            }
            var boton = form.querySelector('[type="submit"]');
            var restaurar = botonCargando(boton, 'Guardando...');

            API.patch('/api/mis-vehiculos/' + estado.editandoId, body, { token: true })
                .then(function () {
                    restaurar();
                    if (estado.modalEditar) estado.modalEditar.hide();
                    mostrarExito(estado.alertas, 'Vehículo actualizado.');
                    return recargar();
                })
                .catch(function (err) {
                    restaurar();
                    mostrarError(alertas, (err && err.message) || 'No se pudo editar el vehículo.');
                });
        });
    }

    /** --- Eliminar vehículo ---------------------------------------------- */

    function eliminar(id) {
        var v = estado.lista.filter(function (x) { return x.id === id; })[0];
        if (!v) return;
        var etiqueta = U().etiquetaVehiculo(v);

        if (!global.confirm('¿Eliminar el vehículo "' + etiqueta + '"?\n\nEsta acción no se puede deshacer.')) {
            return;
        }

        API.del('/api/mis-vehiculos/' + id, { token: true })
            .then(function () {
                mostrarExito(estado.alertas, 'Vehículo eliminado.');
                return recargar();
            })
            .catch(function (err) {
                mostrarError(estado.alertas, (err && err.message) || 'No se pudo eliminar el vehículo.');
            });
    }

    /** --- Foto ------------------------------------------------------------ */

    function pedirFoto(id) {
        if (!estado.inputFoto) return;
        estado.idFotoPendiente = id;
        estado.inputFoto.value = ''; // permite elegir el mismo archivo de nuevo
        estado.inputFoto.click();
    }

    function subirFoto(id, archivo) {
        var v = estado.lista.filter(function (x) { return x.id === id; })[0];
        if (!v || !estado.contenedor) return;

        if (TIPOS_FOTO.indexOf(archivo.type) === -1) {
            mostrarError(estado.alertas, 'Formato no permitido. Elija una imagen JPG, PNG o WEBP.');
            return;
        }
        if (archivo.size > MAX_FOTO_BYTES) {
            mostrarError(estado.alertas, 'La foto pesa más de 5 MB (' +
                (archivo.size / (1024 * 1024)).toFixed(1) + ' MB). Elija una imagen más liviana.');
            return;
        }

        var card = estado.contenedor.querySelector('[data-id="' + id + '"]');
        var zona = card ? card.querySelector('.vehiculo-foto') : null;
        var urlTmp = global.URL.createObjectURL(archivo);

        // Vista previa optimista mientras se sube
        if (zona) zona.innerHTML = htmlFoto(v, urlTmp);
        limpiarMensajes(estado.alertas); // limpia errores previos

        var fd = new FormData();
        fd.append('foto', archivo);

        API.request('/api/vehiculos/' + id + '/foto', {
            method: 'POST',
            body: fd,
            formData: true,
            token: true
        })
            .then(function (data) {
                var fotoUrl = data && data.foto_url;
                v.foto_url = fotoUrl || null;
                if (zona) zona.innerHTML = htmlFoto(v);
                global.URL.revokeObjectURL(urlTmp);
                mostrarExito(estado.alertas, fotoUrl
                    ? 'Foto actualizada.'
                    : 'La foto se subió pero el servidor no devolvió la URL.');
            })
            .catch(function (err) {
                if (zona) zona.innerHTML = htmlFoto(v); // revierte la preview
                global.URL.revokeObjectURL(urlTmp);
                mostrarError(estado.alertas, (err && err.message) || 'No se pudo subir la foto.');
            });
    }

    function wireFoto() {
        if (!estado.inputFoto) return;
        estado.inputFoto.addEventListener('change', function () {
            var archivo = this.files && this.files[0];
            var id = estado.idFotoPendiente;
            estado.idFotoPendiente = null;
            if (!archivo || id == null) return;
            subirFoto(id, archivo);
        });
    }

    /** --- Foto en el alta (input del form de registro) ------------------- */

    function mostrarPreviewFotoNueva(archivo) {
        var prev = estado.previewFotoNuevo;
        if (!prev) return;
        if (!archivo) {
            prev.hidden = true;
            prev.innerHTML = '';
            return;
        }
        if (TIPOS_FOTO.indexOf(archivo.type) === -1 || archivo.size > MAX_FOTO_BYTES) {
            prev.hidden = false;
            prev.innerHTML = '<small class="text-danger">Formato o tamaño no permitido. Usá JPG, PNG o WEBP de hasta 5 MB.</small>';
            return;
        }
        var url = global.URL.createObjectURL(archivo);
        prev.hidden = false;
        prev.innerHTML = '<img class="mt-2" src="' + url + '" alt="Vista previa de la foto" style="max-height:90px;border-radius:6px;">';
    }

    function ocultarPreviewFotoNueva() {
        var prev = estado.previewFotoNuevo;
        if (prev) {
            prev.hidden = true;
            prev.innerHTML = '';
        }
    }

    function detenerCamaraNuevo() {
        if (estado.camaraStream) {
            estado.camaraStream.getTracks().forEach(function (t) { t.stop(); });
            estado.camaraStream = null;
        }
        var video = document.getElementById('camara-nuevo-video');
        if (video) video.srcObject = null;
    }

    function cerrarCamaraNuevo() {
        detenerCamaraNuevo();
        estado.camaraCapturaBlob = null;
        var panel = document.getElementById('camara-nuevo-panel');
        var captura = document.getElementById('camara-nuevo-captura');
        if (panel) panel.style.display = 'none';
        if (captura) captura.style.display = 'none';
    }

    function abrirCamaraNuevo() {
        var panel = document.getElementById('camara-nuevo-panel');
        var captura = document.getElementById('camara-nuevo-captura');
        if (captura) captura.style.display = 'none';
        estado.camaraCapturaBlob = null;
        if (panel) panel.style.display = 'block';
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            mostrarError(estado.alertas, 'Tu navegador no permite acceder a la cámara en este dispositivo.');
            cerrarCamaraNuevo();
            return;
        }
        detenerCamaraNuevo();
        navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
            .catch(function () { return navigator.mediaDevices.getUserMedia({ video: true, audio: false }); })
            .then(function (stream) {
                estado.camaraStream = stream;
                var video = document.getElementById('camara-nuevo-video');
                if (video) {
                    video.srcObject = stream;
                    return video.play().catch(function () {});
                }
            })
            .catch(function () {
                mostrarError(estado.alertas, 'No se pudo abrir la cámara. Revisá los permisos del navegador.');
                cerrarCamaraNuevo();
            });
    }

    function capturarFotoNuevo() {
        var video = document.getElementById('camara-nuevo-video');
        var canvas = document.getElementById('camara-nuevo-canvas');
        if (!video || !canvas || !estado.camaraStream) return;
        var w = video.videoWidth || 1280;
        var h = video.videoHeight || 720;
        canvas.width = w;
        canvas.height = h;
        var ctx = canvas.getContext('2d');
        ctx.drawImage(video, 0, 0, w, h);
        canvas.toBlob(function (blob) {
            if (!blob) return;
            estado.camaraCapturaBlob = blob;
            var img = document.getElementById('camara-nuevo-foto');
            var captura = document.getElementById('camara-nuevo-captura');
            if (img) img.src = global.URL.createObjectURL(blob);
            if (captura) captura.style.display = 'block';
        }, 'image/jpeg', 0.92);
    }

    function confirmarFotoNuevo() {
        if (!estado.camaraCapturaBlob || !estado.inputFotoNuevo) return;
        var file = new File([estado.camaraCapturaBlob], 'foto-capturada.jpg', { type: 'image/jpeg' });
        try {
            var dt = new DataTransfer();
            dt.items.add(file);
            estado.inputFotoNuevo.files = dt.files;
        } catch (e) {
            mostrarError(estado.alertas, 'No se pudo confirmar la foto capturada en este navegador. Probá con "Elija archivo".');
            return;
        }
        var nombreSpan = document.getElementById('nombre-archivo-foto');
        if (nombreSpan) nombreSpan.value = file.name;
        mostrarPreviewFotoNueva(file);
        cerrarCamaraNuevo();
    }

    function eliminarFotoNuevo() {
        estado.camaraCapturaBlob = null;
        if (estado.inputFotoNuevo) estado.inputFotoNuevo.value = '';
        var nombreSpan = document.getElementById('nombre-archivo-foto');
        if (nombreSpan) nombreSpan.value = '';
        ocultarPreviewFotoNueva();
        var captura = document.getElementById('camara-nuevo-captura');
        if (captura) captura.style.display = 'none';
    }

    function wireCamaraNuevo() {
        var btnAbrir = document.getElementById('btn-camara-nuevo');
        var btnCapturar = document.getElementById('btn-capturar-nuevo');
        var btnCerrar = document.getElementById('btn-cerrar-camara-nuevo');
        var btnConfirmar = document.getElementById('btn-confirmar-foto-nuevo');
        var btnEliminar = document.getElementById('btn-eliminar-foto-nuevo');
        if (btnAbrir) btnAbrir.addEventListener('click', function () { abrirCamaraNuevo(); });
        if (btnCapturar) btnCapturar.addEventListener('click', function () { capturarFotoNuevo(); });
        if (btnCerrar) btnCerrar.addEventListener('click', function () { cerrarCamaraNuevo(); });
        if (btnConfirmar) btnConfirmar.addEventListener('click', function () { confirmarFotoNuevo(); });
        if (btnEliminar) btnEliminar.addEventListener('click', function () { eliminarFotoNuevo(); });
    }

    function wireFotoRegistro() {
        if (!estado.inputFotoNuevo) return;
        estado.inputFotoNuevo.addEventListener('change', function () {
            mostrarPreviewFotoNueva(this.files && this.files[0]);
            estado.camaraCapturaBlob = null;
            var captura = document.getElementById('camara-nuevo-captura');
            if (captura) captura.style.display = 'none';
        });
    }

    /** --- Eventos de la grilla (delegación) ------------------------------ */

    function wireContenedor() {
        if (!estado.contenedor) return;

        estado.contenedor.addEventListener('click', function (e) {
            var card = e.target.closest('.vehiculo-card');
            if (!card) return;
            var id = idDe(card);
            if (id == null) return;

            var boton = e.target.closest('[data-accion]');
            if (boton) {
                e.preventDefault();
                e.stopPropagation();
                var accion = boton.getAttribute('data-accion');
                if (accion === 'foto') pedirFoto(id);
                else if (accion === 'editar') abrirEdicion(id);
                else if (accion === 'eliminar') eliminar(id);
                return;
            }

            if (estado.seleccionable) seleccionar(id);
        });

        estado.contenedor.addEventListener('keydown', function (e) {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            var card = e.target.closest('.vehiculo-card');
            if (!card || e.target !== card) return;
            if (e.target.closest('[data-accion]')) return;
            if (!estado.seleccionable) return;
            e.preventDefault();
            seleccionar(idDe(card));
        });
    }

    function wirePanelRegistro() {
        if (estado.botonAgregar && estado.panelRegistro) {
            estado.botonAgregar.addEventListener('click', function () {
                var oculto = estado.panelRegistro.hidden;
                estado.panelRegistro.hidden = !oculto;
                if (oculto) {
                    estado.panelRegistro.dataset.abiertoManual = '1';
                    var placa = estado.formRegistro && estado.formRegistro.placa;
                    if (placa) placa.focus();
                } else {
                    delete estado.panelRegistro.dataset.abiertoManual;
                }
            });
        }
    }

    /**
     * Inicializa el widget.
     * @param {object} [opciones]
     * @param {string} [opciones.contenedor='#vehiculos-lista'] grilla de cards
     * @param {string} [opciones.alertas='#vehiculo-alertas']  contenedor de alerts
     * @param {string} [opciones.panelRegistro='#panel-registro-vehiculo']
     * @param {string} [opciones.botonAgregar='#btn-agregar-vehiculo']
     * @param {string} [opciones.formRegistro='#form-vehiculo']
     * @param {string} [opciones.formEditar='#form-vehiculo-editar']
     * @param {string} [opciones.modalEditar='#modal-vehiculo']
     * @param {string} [opciones.inputFoto='#input-foto-vehiculo']
     * @param {string} [opciones.inputFotoNuevo='#input-foto-nuevo']
     * @param {string} [opciones.previewFotoNuevo='#preview-foto-nuevo']
     * @param {boolean} [opciones.seleccionable=false] click = elegir vehículo
     * @param {function(number,object)} [opciones.onSeleccion]
     * @returns {Promise<Array>} lista de vehículos cargados
     */
    function init(opciones) {
        var o = opciones || {};
        if (typeof global.CitasUtils === 'undefined' || typeof global.API === 'undefined') {
            return Promise.resolve([]);
        }

        estado.contenedor = nodo(o.contenedor || '#vehiculos-lista');
        estado.alertas = nodo(o.alertas || '#vehiculo-alertas');
        estado.panelRegistro = nodo(o.panelRegistro || '#panel-registro-vehiculo');
        estado.botonAgregar = nodo(o.botonAgregar || '#btn-agregar-vehiculo');
        estado.formRegistro = nodo(o.formRegistro || '#form-vehiculo');
        estado.formEditar = nodo(o.formEditar || '#form-vehiculo-editar');
        estado.inputFoto = nodo(o.inputFoto || '#input-foto-vehiculo');
        estado.inputFotoNuevo = nodo(o.inputFotoNuevo || '#input-foto-nuevo');
        estado.previewFotoNuevo = nodo(o.previewFotoNuevo || '#preview-foto-nuevo');
        estado.seleccionable = !!o.seleccionable;
        estado.onSeleccion = o.onSeleccion || null;
        estado.inicializado = true;

        var elModal = nodo(o.modalEditar || '#modal-vehiculo');
        if (elModal && typeof global.bootstrap !== 'undefined') {
            estado.modalEditar = new global.bootstrap.Modal(elModal);
        }

        // Desplegable de marca con escape "Otra marca" (alta y edicion).
        // Los ids no se hardcodean: el modulo es parametrizable, asi que el
        // select y su input se localizan por name dentro de cada form.
        if (typeof global.MarcaVehiculo !== 'undefined') {
            estado.marcaRegistro = global.MarcaVehiculo.conectarEnForm(estado.formRegistro);
            estado.marcaEdicion = global.MarcaVehiculo.conectarEnForm(estado.formEditar);
        }

        if (!estado.contenedor) return Promise.resolve([]);

        wireContenedor();
        wirePanelRegistro();
        wireRegistro();
        wireEdicion();
        wireFoto();
        wireFotoRegistro();
        wireCamaraNuevo();

        return recargar();
    }

    global.MisVehiculos = {
        init: init,
        recargar: recargar,
        seleccionId: function () { return estado.seleccionId; },
        obtenerSeleccion: obtenerSeleccion,
        seleccionar: seleccionar,
        lista: function () { return estado.lista; }
    };
})(window);
