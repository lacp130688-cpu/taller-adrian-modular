/**
 * Restablece la contraseña usando la sesión de recuperación de Supabase Auth.
 * El enlace del correo redirige a esta página con tokens/código de recuperación.
 */
(function (global) {
    'use strict';

    var desc = document.getElementById('reset-desc');
    var alertas = document.getElementById('reset-alertas');
    var form = document.getElementById('form-reset');
    var btn = document.getElementById('btn-reset');
    var supabaseLib = global.supabase;
    var ready = false;

    function escapeHtml(texto) {
        var div = document.createElement('div');
        div.textContent = texto == null ? '' : String(texto);
        return div.innerHTML;
    }
    function mostrar(tipo, html) {
        if (!alertas) return;
        alertas.hidden = false;
        alertas.innerHTML = '<div class="alert alert-' + tipo + '" role="alert">' + html + '</div>';
    }
    function setBusy(busy) {
        if (!btn) return;
        btn.disabled = busy;
        btn.innerHTML = busy ? '<span class="spinner-border spinner-border-sm me-2"></span>Guardando…' : 'Guardar contraseña<i class="fa fa-arrow-right ms-3"></i>';
    }
    function habilitarFormulario() {
        if (ready) return;
        ready = true;
        if (desc) desc.textContent = 'Ingrese su nueva contraseña.';
        if (form) form.hidden = false;
    }
    function enlaceInvalido(detalle) {
        if (ready) return;
        if (desc) desc.textContent = 'No se pudo validar el enlace de recuperación.';
        mostrar('warning', escapeHtml(detalle || 'El enlace es inválido, expiró o ya fue utilizado. Solicite uno nuevo desde el inicio de sesión.'));
        if (form) form.hidden = true;
    }

    if (!supabaseLib || !supabaseLib.createClient || !global.SUPABASE_URL || !global.SUPABASE_ANON_KEY) {
        enlaceInvalido('Falta configuración para restablecer la contraseña.');
        return;
    }

    var client = supabaseLib.createClient(global.SUPABASE_URL, global.SUPABASE_ANON_KEY, {
        auth: { detectSessionInUrl: true, persistSession: true, autoRefreshToken: false }
    });

    function verificarSesion() {
        return client.auth.getSession().then(function (res) {
            var session = res && res.data ? res.data.session : null;
            var err = res ? res.error : null;
            if (err) return null;
            return session;
        }).catch(function () { return null; });
    }

    function intentarCodePkce() {
        var params = new URLSearchParams(global.location.search || '');
        var code = params.get('code');
        if (!code) return Promise.resolve(null);
        if (typeof client.auth.exchangeCodeForSession !== 'function') return Promise.resolve(null);
        return client.auth.exchangeCodeForSession(code).then(function (res) {
            if (res && res.data && res.data.session) return res.data.session;
            return null;
        }).catch(function () { return null; });
    }

    client.auth.onAuthStateChange(function (event, session) {
        if (event === 'PASSWORD_RECOVERY' || (session && (global.location.hash.indexOf('type=recovery') !== -1 || global.location.search.indexOf('type=recovery') !== -1))) {
            habilitarFormulario();
        } else if (session && ready) {
            habilitarFormulario();
        }
    });

    Promise.resolve()
        .then(function () { return intentarCodePkce(); })
        .then(function (session) { return session || verificarSesion(); })
        .then(function (session) {
            if (session) { habilitarFormulario(); return; }
            setTimeout(function () {
                verificarSesion().then(function (s2) {
                    if (s2) habilitarFormulario();
                    else if (!ready) enlaceInvalido();
                });
            }, 600);
        });

    if (form) {
        form.addEventListener('submit', function (e) {
            e.preventDefault();
            var p1 = form.password.value || '';
            var p2 = form.password2.value || '';
            form.password.classList.remove('is-invalid');
            form.password2.classList.remove('is-invalid');
            if (p1.length < 6) { form.password.classList.add('is-invalid'); return; }
            if (p1 !== p2) { form.password2.classList.add('is-invalid'); return; }
            setBusy(true);
            client.auth.updateUser({ password: p1 }).then(function (res) {
                if (res && res.error) throw res.error;
                return client.auth.signOut().catch(function () {});
            }).then(function () {
                form.hidden = true;
                if (desc) desc.textContent = 'Contraseña actualizada.';
                mostrar('success', 'Su contraseña fue actualizada correctamente. Ya puede <a href="login.html" class="alert-link">iniciar sesión</a>.');
            }).catch(function (err) {
                var msg = (err && err.message) ? err.message : 'No se pudo actualizar la contraseña. Intente solicitar un nuevo enlace.';
                mostrar('danger', escapeHtml(msg));
            }).then(function () { setBusy(false); }, function () { setBusy(false); });
        });
    }
})(window);
