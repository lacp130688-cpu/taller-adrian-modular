/**
 * js/registro.js — Formulario de registro (registro.html)
 * POST /api/auth/register { nombre, telefono, email, password } -> 201
 * El rol CLIENTE lo asigna el backend automáticamente.
 */
(function () {
    'use strict';

    // Shared validation rules: js/reglas.js is the single source of truth for
    // the workshop's identifiers (the frontend mirror of the backend
    // `lib/validations/reglas.ts`). It MUST be loaded before this file.
    var Reglas = (typeof globalThis !== 'undefined' && globalThis.ReglasTaller) ? globalThis.ReglasTaller : null;

    var form = document.getElementById('form-registro');
    var alertas = document.getElementById('registro-alertas');
    var boton = document.getElementById('btn-registro');
    if (!form || typeof API === 'undefined') return;

    var nombresAyuda = document.getElementById('nombres-ayuda');
    var apellidosAyuda = document.getElementById('apellidos-ayuda');

    /**
     * La ayuda de formato nace OCULTA: solo aparece cuando el valor no cumple
     * la regla. Tenerla siempre visible era ruido para quien ya sabe qué
     * escribir, y el título del input ya la repite como tooltip.
     */
    function mostrarAyuda(nodo, visible) {
        if (nodo) nodo.hidden = !visible;
    }

    var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    // The rules live in ONE place: js/reglas.js. The literals below are only a
    // FALLBACK for the case where js/reglas.js was not loaded; that file must
    // ALWAYS be loaded before js/registro.js.
    var TELEFONO_RE = Reglas ? Reglas.TELEFONO_REGEX : /^[567][0-9]{7}$/;
    var NOMBRES_RE = Reglas ? Reglas.NOMBRES_REGEX : /^(?:(?:[Dd][Ee][Ll]|[Dd][Ee]|[Ll][Aa][Ss]|[Ll][Oo][Ss]|[Ee][Ll]|[Aa][Ll]|[Ll][Aa]|[Ll][Oo]|[Yy]|[Ee]|[Oo]|[Uu]|[Aa]) +)*[A-Za-z\u00c0-\u00ff\u00d1\u00f1]{3,12}(?: +(?:(?:[Dd][Ee][Ll]|[Dd][Ee]|[Ll][Aa][Ss]|[Ll][Oo][Ss]|[Ee][Ll]|[Aa][Ll]|[Ll][Aa]|[Ll][Oo]|[Yy]|[Ee]|[Oo]|[Uu]|[Aa]) +)*[A-Za-z\u00c0-\u00ff\u00d1\u00f1]{3,12}){0,2}$/;
    var APELLIDOS_RE = Reglas ? Reglas.APELLIDOS_REGEX : /^(?:(?:[Dd][Ee][Ll]|[Dd][Ee]|[Ll][Aa][Ss]|[Ll][Oo][Ss]|[Ee][Ll]|[Aa][Ll]|[Ll][Aa]|[Ll][Oo]|[Yy]|[Ee]|[Oo]|[Uu]|[Aa]) +)*[A-Za-z\u00c0-\u00ff\u00d1\u00f1]{3,12}(?: +(?:(?:[Dd][Ee][Ll]|[Dd][Ee]|[Ll][Aa][Ss]|[Ll][Oo][Ss]|[Ee][Ll]|[Aa][Ll]|[Ll][Aa]|[Ll][Oo]|[Yy]|[Ee]|[Oo]|[Uu]|[Aa]) +)*[A-Za-z\u00c0-\u00ff\u00d1\u00f1]{3,12}){0,1}$/;

    function marcarInvalido(campo, invalido) {
        campo.classList.toggle('is-invalid', !!invalido);
    }

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        limpiarMensajes(alertas);

        var nombres = (form.nombres && form.nombres.value ? form.nombres.value : '').trim().replace(/\s+/g, ' ');
        var apellidos = (form.apellidos && form.apellidos.value ? form.apellidos.value : '').trim().replace(/\s+/g, ' ');
        var nombreCompleto = Reglas && Reglas.nombreCompleto ? Reglas.nombreCompleto(nombres, apellidos) : (nombres + ' ' + apellidos).trim();
        var telefono = form.telefono.value.trim();
        var email = form.email.value.trim();
        var password = form.password.value;
        var password2 = form.password2.value;

        var nombresOk = NOMBRES_RE.test(nombres);
        var apellidosOk = APELLIDOS_RE.test(apellidos);
        var telOk = TELEFONO_RE.test(telefono);
        var emailOk = EMAIL_RE.test(email);
        var passOk = password.length >= 6;
        var pass2Ok = passOk && password === password2;

        if (form.nombres) marcarInvalido(form.nombres, !nombresOk);
        if (form.apellidos) marcarInvalido(form.apellidos, !apellidosOk);
        mostrarAyuda(nombresAyuda, !nombresOk);
        mostrarAyuda(apellidosAyuda, !apellidosOk);
        marcarInvalido(form.telefono, !telOk);
        marcarInvalido(form.email, !emailOk);
        marcarInvalido(form.password, !passOk);
        marcarInvalido(form.password2, !pass2Ok);

        if (!nombresOk || !apellidosOk || !telOk || !emailOk || !passOk || !pass2Ok) {
            mostrarError(alertas, 'Revisá los campos marcados. La contraseña necesita 6 caracteres como mínimo y ambas deben coincidir.');
            return;
        }

        var restaurar = botonCargando(boton, 'Creando cuenta...');

        API.post('/api/auth/register', {
            nombres: nombres,
            apellidos: apellidos,
            nombre: nombreCompleto,
            telefono: telefono,
            email: email,
            password: password
        })
            .then(function () {
                // 201 -> { email, id, id_cliente }
                mostrarExito(alertas, '¡Cuenta creada con éxito! Te redirigimos al inicio de sesión...');
                form.reset();
                mostrarAyuda(nombresAyuda, false);
                mostrarAyuda(apellidosAyuda, false);
                setTimeout(function () {
                    window.location.href = 'login.html';
                }, 1500);
            })
            .catch(function (err) {
                restaurar();
                // El mensaje del API no siempre alcanza para saber QUÉ hacer.
                // Un 400 de validación llega como "No se pudo registrar el
                // cliente" y el motivo real viaja en `details` (ej. "El nombre
                // debe tener al menos dos palabras"); el 409 de duplicado
                // explica ahí la salida (iniciar sesión o llamar al taller).
                // Se muestran los detalles siempre: el backend NO manda datos
                // de otro cliente a este endpoint público.
                var mensaje = err && err.message ? err.message : 'No se pudo crear la cuenta.';
                if (err && Array.isArray(err.details) && err.details.length) {
                    mensaje = mensaje + ' ' + err.details.join(' ');
                }
                mostrarError(alertas, mensaje);
            });
    });

    // Quitar la marca roja al corregir un campo
    ['nombres', 'apellidos', 'telefono', 'email', 'password', 'password2'].forEach(function (nombre) {
        var campo = form[nombre];
        if (!campo) return;
        campo.addEventListener('input', function () {
            this.classList.remove('is-invalid');
            if (nombre === 'password' || nombre === 'password2') {
                if (form.password2) form.password2.classList.remove('is-invalid');
            }
            // La ayuda desaparece en cuanto el valor vuelve a ser válido: no
            // queda un mensaje de error colgado sobre un campo ya corregido.
            if (nombre === 'nombres' && NOMBRES_RE.test(this.value.trim().replace(/\s+/g, ' '))) {
                mostrarAyuda(nombresAyuda, false);
            }
            if (nombre === 'apellidos' && APELLIDOS_RE.test(this.value.trim().replace(/\s+/g, ' '))) {
                mostrarAyuda(apellidosAyuda, false);
            }
        });
    });
})();
