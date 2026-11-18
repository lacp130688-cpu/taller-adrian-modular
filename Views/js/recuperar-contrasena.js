/**
 * Formulario "Olvidé mi contraseña": solicita el correo y llama a
 * POST /api/auth/forgot-password. Respuesta siempre genérica.
 */
(function (global) {
    'use strict';

    var API = global.API;
    var form = document.getElementById('form-recuperar');
    var alertas = document.getElementById('recuperar-alertas');
    var btn = document.getElementById('btn-recuperar');
    if (!form) return;

    function escapeHtml(texto) {
        var div = document.createElement('div');
        div.textContent = texto == null ? '' : String(texto);
        return div.innerHTML;
    }
    function mostrar(tipo, html) {
        if (!alertas) return;
        alertas.hidden = false;
        alertas.innerHTML = '<div class="alert alert-' + tipo + ' alert-dismissible fade show" role="alert">' +
            html + '<button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Cerrar"></button></div>';
    }
    function setBusy(busy) {
        if (!btn) return;
        btn.disabled = busy;
        btn.innerHTML = busy ? '<span class="spinner-border spinner-border-sm me-2"></span>Enviando…' : 'Enviar enlace<i class="fa fa-arrow-right ms-3"></i>';
    }

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        var email = (form.email.value || '').trim();
        if (!email || (form.email.validity && form.email.validity.typeMismatch)) {
            form.email.classList.add('is-invalid');
            return;
        }
        form.email.classList.remove('is-invalid');
        setBusy(true);
        API.post('/api/auth/forgot-password', { email: email })
            .then(function (res) {
                var msg = (res && res.message) ? res.message : 'Si el correo está registrado, recibirá un enlace para restablecer su contraseña.';
                mostrar('success', escapeHtml(msg));
                form.reset();
            })
            .catch(function (err) {
                var msg = (err && err.payload && err.payload.error && err.payload.error.message) ? err.payload.error.message : (err && err.message ? err.message : 'No se pudo procesar la solicitud.');
                mostrar('danger', escapeHtml(msg));
            })
            .then(function () { setBusy(false); }, function () { setBusy(false); });
    });
})(window);
