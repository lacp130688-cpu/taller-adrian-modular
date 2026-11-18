/**
 * js/main-site.js — Comportamiento base del sitio Taller Adrián.
 * Adaptado de js/main.js de la plantilla CarServ (copiado sin modificar en
 * js/main.js) con lo necesario para este proyecto: spinner, WOW.js, navbar
 * sticky, back-to-top y el resolvedor de enlaces "Reservar Cita".
 *
 * Requiere: jQuery (CDN), lib/wow/wow.min.js y Bootstrap 5 bundle.
 * Sin build system: se carga tal cual con <script src="js/main-site.js">.
 */
(function ($) {
    "use strict";

    // Spinner de carga inicial
    var spinner = function () {
        setTimeout(function () {
            if ($('#spinner').length > 0) {
                $('#spinner').removeClass('show');
            }
        }, 1);
    };
    spinner();

    // Animaciones WOW (la lib viene de la plantilla en lib/wow/)
    if (typeof WOW !== 'undefined') {
        new WOW().init();
    }

    // Navbar sticky: se pega al hacer scroll (mismo código de la plantilla)
    $(window).scroll(function () {
        if ($(this).scrollTop() > 300) {
            $('.sticky-top').css('top', '0px');
        } else {
            $('.sticky-top').css('top', '-100px');
        }
    });

    // Botón back-to-top
    $(window).scroll(function () {
        if ($(this).scrollTop() > 300) {
            $('.back-to-top').fadeIn('slow');
        } else {
            $('.back-to-top').fadeOut('slow');
        }
    });
    $('.back-to-top').click(function () {
        $('html, body').animate({ scrollTop: 0 }, 1500, 'easeInOutExpo');
        return false;
    });

    /**
     * Aviso flotante (toast) de "sesión requerida".
     * Se muestra cuando el usuario toca un botón "Reservar Cita" sin tener
     * sesión: en vez de mandarlo al login directamente, se le avisa con un
     * mensaje flotante que tiene un botón corto a login.html.
     * Estilo: fijo abajo a la derecha, tema oscuro, se cierra solo a los
     * ~4 segundos o con su botón de cierre. No modifica el resto de la página.
     */
    var temporizadorAviso = null;

    var mostrarAvisoReserva = function (mensaje) {
        var id = 'aviso-reserva-sesion';
        var $existente = $('#' + id);
        if ($existente.length > 0) $existente.remove();
        if (temporizadorAviso) clearTimeout(temporizadorAviso);

        var $aviso = $('<div>', {
            id: id,
            'class': 'aviso-reserva',
            role: 'status',
            'aria-live': 'polite'
        });

        var $texto = $('<div>', { 'class': 'aviso-reserva-texto' })
            .text(mensaje || 'Primero necesitás crear una cuenta o iniciar sesión para reservar tu cita.');

        var $acciones = $('<div>', { 'class': 'aviso-reserva-acciones' });
        $acciones.append(
            $('<a>', { href: 'login.html', 'class': 'btn btn-sm btn-primary' }).text('Iniciar sesión')
        );
        $acciones.append(
            $('<button>', {
                type: 'button',
                'class': 'aviso-reserva-cerrar',
                'aria-label': 'Cerrar aviso'
            }).html('&times;')
        );

        $aviso.append($texto).append($acciones);
        $('body').append($aviso);

        // Entrada suave (si el navegador no soporta la transición, queda fijo)
        requestAnimationFrame(function () { $aviso.addClass('visible'); });

        var cerrar = function () {
            $aviso.removeClass('visible');
            setTimeout(function () { $aviso.remove(); }, 300);
        };

        $aviso.on('click', '.aviso-reserva-cerrar', cerrar);
        temporizadorAviso = setTimeout(cerrar, 4000);
    };

    /**
     * Enlaces con data-reserva:
     *  - con sesión  -> citas.html   (agenda de turnos)
     *  - sin sesión  -> href login.html como fallback SIN JS, pero el click
     *                   muestra el aviso flotante (mostrarAvisoReserva) en
     *                   vez de navegar.
     * Así el HTML sigue siendo 100% estático y funcional sin JS.
     */
    var prepararReserva = function () {
        var haySesion = (typeof API !== 'undefined') && API.autenticado();
        $('[data-reserva]').each(function () {
            if (haySesion) {
                this.setAttribute('href', 'citas.html');
                $(this).off('click.reservaSinSesion');
            } else {
                this.setAttribute('href', 'login.html');
                $(this).off('click.reservaSinSesion').on('click.reservaSinSesion', function (e) {
                    e.preventDefault();
                    mostrarAvisoReserva();
                });
            }
        });
    };
    prepararReserva();

    /**
     * Enlaces con data-comentario (botón "Dejá tu comentario" del inicio):
     *  - con sesión  -> comentarios.html (formulario de testimonio)
     *  - sin sesión  -> href login.html como fallback SIN JS, pero el click
     *                   muestra el aviso flotante en vez de navegar.
     */
    var prepararComentario = function () {
        var haySesion = (typeof API !== 'undefined') && API.autenticado();
        $('[data-comentario]').each(function () {
            if (haySesion) {
                this.setAttribute('href', 'comentarios.html');
                $(this).off('click.comentarioSinSesion');
            } else {
                this.setAttribute('href', 'login.html');
                $(this).off('click.comentarioSinSesion').on('click.comentarioSinSesion', function (e) {
                    e.preventDefault();
                    mostrarAvisoReserva('Primero necesitás crear una cuenta o iniciar sesión para dejar tu comentario.');
                });
            }
        });
    };
    prepararComentario();

    // Etiqueta legible por rol, para la identidad de la navbar.
    var ETIQUETA_ROL = { ADMIN: 'Administrador', CLIENTE: 'Cliente' };

    // Nombre a mostrar: el real si está disponible; si no, la parte local del
    // correo como respaldo mientras se resuelve (o si la API no responde).
    var nombreVisible = function (usuario) {
        var nombre = (usuario && usuario.nombre) || '';
        if (nombre) return nombre;
        var email = (usuario && usuario.email) || '';
        var pos = email.indexOf('@');
        return pos > 0 ? email.slice(0, pos) : (email || 'Mi cuenta');
    };

    // Estado de sesión en la navbar: identidad "<nombre> / <rol>", "Mis citas"
    // para CLIENTE y acceso al panel para ADMIN.
    var pintarSesion = function () {
        if (typeof API === 'undefined') return;
        // El botón "Crear cuenta" del hero sólo se muestra sin sesión
        $('#boton-crear-cuenta-hero').toggle(!API.autenticado());
        var $cont = $('#sesion-navbar');
        if ($cont.length === 0) return;

        if (!API.autenticado()) {
            $cont.html(
                '<a href="login.html" class="nav-item nav-link">Iniciar sesión</a>'
            );
            return;
        }

        // Construido con jQuery (no con HTML crudo) para que el nombre, que
        // viene de la base de datos, se inserte como texto y nunca como markup.
        var render = function () {
            var usuario = API.usuario || {};
            var admin = API.rol === 'ADMIN';
            var rolTexto = ETIQUETA_ROL[API.rol] || API.rol || '';
            var nombre = nombreVisible(usuario);
            var email = usuario.email || '';
            var detalle = [nombre, rolTexto, email].filter(Boolean).join(' · ') || 'Mi cuenta';

            var $ident = $('<a>', {
                href: admin ? 'admin.html' : 'citas.html',
                'class': 'nav-item nav-link d-inline-flex align-items-center',
                title: detalle,
                'aria-label': detalle
            });
            $ident.append(
                $('<i>', { 'class': 'fa fa-user-circle me-1' })
                    .css({ 'font-size': '1.5em', 'vertical-align': 'middle' })
            );
            // Nombre y rol apilados en columna: el badge queda debajo del nombre.
            var $datos = $('<span>', { 'class': 'sesion-datos' });
            $datos.append($('<span>', { 'class': 'sesion-identidad' }).text(nombre));
            if (rolTexto) {
                $datos.append(
                    $('<span>', {
                        'class': 'sesion-rol' + (admin ? ' sesion-rol--admin' : '')
                    }).text(rolTexto)
                );
            }
            $ident.append($datos);

            $cont.empty().append($ident);

            if (!admin) {
                var $misCitas = $('<a>', { href: 'mis-citas.html', 'class': 'nav-item nav-link' });
                $misCitas.append($('<i>', { 'class': 'fa fa-calendar-check me-1' })).append('Mis citas');
                $cont.append($misCitas);
            }

            var $salir = $('<a>', { href: '#', 'class': 'nav-item nav-link', id: 'btn-logout' });
            $salir.append($('<i>', { 'class': 'fa fa-sign-out-alt me-1' })).append('Salir');
            $cont.append($salir);

            $('#btn-logout').on('click', function (e) {
                e.preventDefault();
                var token = API.token;
                var terminado = false;
                var finalizar = function () {
                    if (terminado) return;
                    terminado = true;
                    API.cerrarSesion();
                    window.location.href = 'index.html';
                };
                // Logout remoto best-effort: no bloquea la salida ni la cuelga
                if (token) {
                    API.post('/api/auth/logout', null, { token: true })
                        .then(finalizar, finalizar);
                    setTimeout(finalizar, 1500);
                } else {
                    finalizar();
                }
            });
        };
        render();

        // Enriquecer con el nombre real (ADMIN incluido) desde /api/auth/me y
        // volver a pintar. Login sólo guarda { id, email }, así que sin esto el
        // navbar mostraría la parte local del correo en vez del nombre.
        var usuario = API.usuario || {};
        if (!usuario.nombre && typeof API.get === 'function') {
            API.get('/api/auth/me', { token: true })
                .then(function (perfil) {
                    if (perfil && perfil.nombre) {
                        API.usuario = $.extend({}, usuario, {
                            nombre: perfil.nombre,
                            email: perfil.email || usuario.email
                        });
                        render();
                    }
                })
                .catch(function () { /* sin nombre: queda el respaldo por correo */ });
        }
    };
    pintarSesion();

    // Si la misma cuenta inicia sesión en otro dispositivo, Supabase revoca
    // esta sesión: el 401 de /api/auth/me cierra la página automáticamente.
    if (API.autenticado()) {
        if (window.__tallerSesionCheck) {
            clearInterval(window.__tallerSesionCheck);
        }
        window.__tallerSesionCheck = setInterval(function () {
            if (!API.autenticado()) {
                clearInterval(window.__tallerSesionCheck);
                return;
            }
            // Errores de red se ignoran: sin alerta y sin reintentos.
            API.get('/api/auth/me', { token: true })
                .catch(function () { /* el 401 ya cerró la sesión */ });
        }, 30000);
    }

})(jQuery);
