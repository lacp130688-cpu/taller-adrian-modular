/**
 * js/login.js — Formulario de acceso (login.html)
 * POST /api/auth/login -> { user, session, user_role }
 * Guarda el JWT en localStorage (taller_token) y redirige según rol.
 */
(function () {
    'use strict';

    var form = document.getElementById('form-login');
    var alertas = document.getElementById('login-alertas');
    var boton = document.getElementById('btn-login');
    if (!form || typeof API === 'undefined') return;

    var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    /** Home según rol: ADMIN -> panel, CLIENTE -> agenda de citas. */
    function destinoPorRol(rol) {
        if (rol === 'ADMIN') return 'admin.html';   // próximo lote
        return 'citas.html';                          // próximo lote
    }

    // Si la sesión venció (redirección desde api.js) lo avisamos
    var params = new URLSearchParams(window.location.search);
    if (params.get('expirada') === '1') {
        mostrarError(alertas, 'Su sesión caducó. Su cuenta sigue registrada — ingrese de nuevo con su correo y contraseña para continuar.');
    }

    // Ya autenticado: no tiene sentido ver el formulario
    if (API.autenticado()) {
        window.location.replace(destinoPorRol(API.rol));
        return;
    }

    function marcarInvalido(campo, invalido) {
        campo.classList.toggle('is-invalid', !!invalido);
    }

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        limpiarMensajes(alertas);

        var email = form.email.value.trim();
        var password = form.password.value;

        var emailOk = EMAIL_RE.test(email);
        var passOk = password.length >= 6;
        marcarInvalido(form.email, !emailOk);
        marcarInvalido(form.password, !passOk);

        if (!emailOk || !passOk) {
            mostrarError(alertas, 'Revisá los campos marcados e intentá de nuevo.');
            return;
        }

        var restaurar = botonCargando(boton, 'Ingresando...');

        API.post('/api/auth/login', { email: email, password: password })
            .then(function (json) {
                // Éxito: { user, session, user_role } (envuelto o plano)
                var payload = json || {};
                var token = payload.session && payload.session.access_token;
                if (!token) {
                    throw new Error('La respuesta del servidor no incluyó el token de sesión.');
                }
                API.guardarSesion(payload.session, payload.user_role, payload.user);
                mostrarExito(alertas, '¡Bienvenido! Redirigiendo...');
                window.location.href = destinoPorRol(API.rol);
            })
            .catch(function (err) {
                restaurar();
                // Errores típicos: credenciales inválidas (400/401), cuenta no existe, etc.
                mostrarError(alertas, err && err.message ? err.message : 'No se pudo iniciar sesión.');
            });
    });

    // Limpiar marca de error al escribir
    ['email', 'password'].forEach(function (nombre) {
        form[nombre].addEventListener('input', function () {
            this.classList.remove('is-invalid');
        });
    });
})();
