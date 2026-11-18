/**
 * js/comentarios.js — Formulario para que un CLIENTE con >= 2 citas ATENDIDAS
 * deje un comentario (testimonio).
 *
 * Backend: POST /api/comentarios valida la regla ("mínimo 2 citas atendidas")
 * y responde 403 con una explicación en español cuando no se cumple. Esta capa
 * solo arma el formulario y traduce la respuesta a la UI.
 *
 * Requiere: js/api.js (API), js/main-site.js (navbar). Sin build system.
 */
(function () {
    'use strict';

    if (typeof API === 'undefined') return;

    var form = document.getElementById('form-comentario');
    if (!form) return;

    var alertasGlobal = document.getElementById('comentarios-alertas');
    var alertasForm = form.querySelector('.modal-alertas');
    var bloqueado = document.getElementById('bloqueado');
    var calificacion = document.getElementById('calificacion');
    var comentario = document.getElementById('comentario');
    var contador = document.getElementById('contador');
    var submitBtn = form.querySelector('button[type="submit"]');
    var spinner = submitBtn ? submitBtn.querySelector('.spinner-border') : null;

    /** Escapa texto antes de inyectarlo al HTML. */
    function escapar(texto) {
        var div = document.createElement('div');
        div.appendChild(document.createTextNode(texto == null ? '' : String(texto)));
        return div.innerHTML;
    }

    function limpiarAlertas() {
        if (alertasGlobal) {
            alertasGlobal.hidden = true;
            alertasGlobal.innerHTML = '';
        }
        if (alertasForm) {
            alertasForm.hidden = true;
            alertasForm.innerHTML = '';
        }
    }

    function mostrarError(target, msg) {
        if (!target || !msg) return;
        target.hidden = false;
        target.innerHTML = '<div class="alert alert-danger" role="alert">' + escapar(msg) + '</div>';
    }

    function mostrarExito(msg) {
        if (!alertasGlobal) return;
        alertasGlobal.hidden = false;
        alertasGlobal.innerHTML = '<div class="alert alert-success" role="alert">' + escapar(msg) + '</div>';
    }

    /** Cuando el backend responde 403 por la regla de las 2 citas atendidas. */
    function mostrarBloqueo(msg) {
        var texto = msg || 'Para dejar un comentario necesitás al menos 2 citas atendidas en el taller.';
        if (bloqueado) {
            bloqueado.innerHTML = '<strong>Falta un requisito.</strong> ' + escapar(texto);
            bloqueado.classList.remove('d-none');
            form.style.display = 'none';
        } else {
            mostrarError(alertasGlobal, texto);
        }
    }

    function actualizarContador() {
        if (contador && comentario) contador.textContent = String(comentario.value.length);
    }

    function setCargando(cargando) {
        if (!submitBtn) return;
        submitBtn.disabled = cargando;
        if (spinner) spinner.classList.toggle('d-none', !cargando);
    }

    // Sesión obligatoria (rol CLIENTE): sin sesión o rol distinto, a login/index.
    if (typeof guardPagina === 'function') {
        if (!guardPagina(['CLIENTE'])) return;
    } else if (!API.autenticado()) {
        window.location.href = 'login.html';
        return;
    }

    actualizarContador();
    if (comentario) comentario.addEventListener('input', actualizarContador);

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        limpiarAlertas();

        if (!form.checkValidity()) {
            form.classList.add('was-validated');
            return;
        }

        var valor = parseInt(calificacion.value, 10);
        if (!valor || valor < 1 || valor > 5) {
            mostrarError(alertasForm, 'Elija una calificación entre 1 y 5 estrellas.');
            return;
        }

        var cuerpo = {
            calificacion: valor,
            comentario: comentario.value.trim()
        };

        setCargando(true);
        API.post('/api/comentarios', cuerpo, { token: true })
            .then(function () {
                setCargando(false);
                form.reset();
                form.classList.remove('was-validated');
                actualizarContador();
                form.style.display = 'none';
                mostrarExito('¡Gracias por tu comentario! Ya se publicó en la sección de testimonios.');
                setTimeout(function () {
                    window.location.href = 'index.html#comentarios';
                }, 2200);
            })
            .catch(function (err) {
                setCargando(false);
                var detalle = (err && err.details && err.details.length) ? err.details[0] : '';
                var msg = detalle || (err && err.message) || 'No se pudo publicar el comentario.';
                if (err && err.status === 403) {
                    mostrarBloqueo(msg);
                } else {
                    mostrarError(alertasForm, msg);
                }
            });
    });
})();
