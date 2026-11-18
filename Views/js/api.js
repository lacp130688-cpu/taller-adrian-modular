/**
 * js/api.js — Cliente HTTP compartido del frontend Taller Mecánico Adrián.
 *
 * Arquitectura: BD Supabase + API backend (JWT) + este frontend estático.
 * Este archivo NO usa build system: es JS puro (ES2017) cargado como <script>.
 *
 * CONFIGURACIÓN: la base URL se inyecta ANTES de este script en cada página:
 *     <script>window.API_BASE_URL = 'http://localhost:3000';</script>
 *     <script src="js/api.js"></script>
 * Al deployar (Cloudflare Pages / Netlify) se cambia en un solo lugar.
 *
 * CONVENCIÓN DE RESPUESTAS DEL BACKEND:
 *     éxito -> { success, data, message }
 *     error -> { success, error: { code, message, details, datos? } }
 * `datos` es opcional: sólo aparece en los errores que devuelven DATA
 * (ej. la lista de posibles clientes duplicados).
 * Algunos endpoints devuelven el payload "plano" (ej. login -> { user, session,
 * user_role }); por eso API.datos() normaliza: lee json.data si es una envoltura
 * {success,...} y si no, el objeto crudo.
 *
 * NOTA DE EJECUCIÓN: el frontend es HTML estático, pero el fetch a la API NO
 * funciona abriendo el archivo con file:// (CORS/mixed origin). Servirlo con
 * un servidor estático, por ejemplo:
 *     npx serve .      (o)      python -m http.server 8080
 * y entrar por http://localhost:8080/login.html
 */
(function (global) {
    'use strict';

    var DEFAULT_BASE = 'http://localhost:3000';
    var KEY_TOKEN = 'taller_token';
    var KEY_ROL = 'taller_role';
    var KEY_USER = 'taller_user';

    var API = {
        /** Base URL de la API (window.API_BASE_URL, definida en cada página). */
        get base() {
            return global.API_BASE_URL || DEFAULT_BASE;
        },

        /** --- Sesión (JWT en localStorage) --- */
        get token() {
            try {
                return global.localStorage.getItem(KEY_TOKEN) || '';
            } catch (e) {
                return '';
            }
        },
        set token(valor) {
            try {
                if (valor) {
                    global.localStorage.setItem(KEY_TOKEN, valor);
                } else {
                    global.localStorage.removeItem(KEY_TOKEN);
                }
            } catch (e) { /* localStorage no disponible: modo privado */ }
        },

        get rol() {
            try {
                return global.localStorage.getItem(KEY_ROL) || '';
            } catch (e) {
                return '';
            }
        },
        set rol(valor) {
            try {
                if (valor) {
                    global.localStorage.setItem(KEY_ROL, valor);
                } else {
                    global.localStorage.removeItem(KEY_ROL);
                }
            } catch (e) { /* noop */ }
        },

        get usuario() {
            try {
                var crudo = global.localStorage.getItem(KEY_USER);
                return crudo ? JSON.parse(crudo) : null;
            } catch (e) {
                return null;
            }
        },
        set usuario(valor) {
            try {
                if (valor) {
                    global.localStorage.setItem(KEY_USER, JSON.stringify(valor));
                } else {
                    global.localStorage.removeItem(KEY_USER);
                }
            } catch (e) { /* noop */ }
        },

        /**
         * Guarda la sesión completa devuelta por POST /api/auth/login.
         * @param {{access_token:string}|string} session objeto session o token crudo
         * @param {string} userRole ej. "CLIENTE" | "ADMIN"
         * @param {object} [user] payload user (email, nombre, ...)
         */
        guardarSesion: function (session, userRole, user) {
            var access = typeof session === 'string' ? session : (session && session.access_token) || '';
            this.token = access;
            this.rol = userRole || '';
            this.usuario = user || null;
        },

        /** Borra la sesión local (el logout remoto se hace aparte). */
        cerrarSesion: function () {
            this.token = '';
            this.rol = '';
            this.usuario = null;
        },

        /** true si hay token guardado. */
        autenticado: function () {
            return !!this.token;
        },

        /**
         * Normaliza la envoltura { success, data, message }.
         * Si la respuesta es plana (sin campo success), devuelve el objeto crudo.
         */
        datos: function (json) {
            if (json && typeof json === 'object' && json.success !== undefined && json.data !== undefined && json.data !== null) {
                var payload = json.data;
                // Listados: el backend viaja { success, data: [...], meta }.
                // Al devolver sólo data se perdería meta (paginación), así que
                // la adjuntamos como _meta. JSON.stringify ignora propiedades
                // no indexadas en arrays y nunca re-serializamos estos datos.
                if (json.meta !== undefined && payload !== null && typeof payload === 'object') {
                    try { payload._meta = json.meta; } catch (e) { /* objeto congelado: sin meta */ }
                }
                return payload;
            }
            return json;
        },

        /**
         * Petición genérica a la API.
         * @param {string} path    ruta relativa, ej. "/api/auth/login"
         * @param {object} [opciones] { method, body, token, formData }
         *   - token:true    agrega Authorization: Bearer <taller_token>
         *   - formData:true body es FormData (multipart, ej. subir foto)
         * @returns {Promise<any>} payload ya normalizado con API.datos()
         * @throws {Error} con message legible para mostrar en pantalla
         */
        request: async function (path, opciones) {
            var opts = opciones || {};
            var method = opts.method || 'GET';
            var body = opts.body;
            var conToken = opts.token === true;
            var esForm = opts.formData === true;
            var headers = {};

            if (!esForm && body !== undefined && body !== null) {
                headers['Content-Type'] = 'application/json';
            }
            if (conToken) {
                var tok = this.token;
                if (tok) {
                    headers['Authorization'] = 'Bearer ' + tok;
                }
            }

            var init = { method: method, headers: headers };
            if (body !== undefined && body !== null) {
                init.body = esForm ? body : JSON.stringify(body);
            }

            var res;
            try {
                res = await fetch(this.base + path, init);
            } catch (e) {
                throw new Error('No se pudo conectar con el servidor. Verificá que la API esté corriendo en ' + this.base);
            }

            var contentType = res.headers.get('content-type') || '';
            var json = null;
            if (contentType.indexOf('application/json') !== -1) {
                try {
                    json = await res.json();
                } catch (e) {
                    json = null;
                }
            }

            // 401 -> sesión vencida o inexistente.
            // Excepción: en login/register un 401 suele ser "credenciales
            // inválidas", así que se trata como error normal (no se redirige).
            var esAcceso = path.indexOf('/api/auth/login') === 0 ||
                           path.indexOf('/api/auth/register') === 0;
            if (res.status === 401 && !esAcceso) {
                this._sesionExpirada();
                throw new Error('Tu sesión expiró. Tu cuenta sigue registrada; iniciá sesión de nuevo para continuar.');
            }

            if (!res.ok) {
                var mensaje = 'Error ' + res.status;
                var codigo = null;
                var detalles = null;
                var datos = null;
                if (json && json.error) {
                    mensaje = json.error.message || mensaje;
                    codigo = json.error.code || null;
                    detalles = json.error.details || null;
                    // Payload opcional del error (ej. la lista de posibles
                    // clientes duplicados). Sólo lo traen los errores que
                    // devuelven DATA; en los demás queda en null.
                    datos = json.error.datos || null;
                } else if (json && json.message) {
                    mensaje = json.message;
                }
                var err = new Error(mensaje);
                err.status = res.status;
                err.code = codigo;
                err.details = detalles;
                err.datos = datos;
                throw err;
            }

            // Éxito sin cuerpo JSON (raro, ej. 204) -> objeto vacío
            if (json === null) {
                return { success: true };
            }
            return this.datos(json);
        },

        /** GET abreviado. */
        get: function (path, opciones) {
            var opts = opciones || {};
            opts.method = 'GET';
            return this.request(path, opts);
        },

        /** POST JSON abreviado. */
        post: function (path, body, opciones) {
            var opts = opciones || {};
            opts.method = 'POST';
            opts.body = body;
            return this.request(path, opts);
        },

        /** PATCH JSON abreviado. */
        patch: function (path, body, opciones) {
            var opts = opciones || {};
            opts.method = 'PATCH';
            opts.body = body;
            return this.request(path, opts);
        },

        /** DELETE abreviado. */
        del: function (path, opciones) {
            var opts = opciones || {};
            opts.method = 'DELETE';
            return this.request(path, opts);
        },

        /** 401: limpia la sesión y vuelve al login (salvo que ya estemos ahí). */
        _sesionExpirada: function () {
            this.cerrarSesion();
            var actual = (global.location.pathname.split('/').pop() || '').toLowerCase();
            // No redirigir si ya estamos en una página pública de acceso
            if (actual !== 'login.html' && actual !== 'registro.html') {
                global.location.replace('login.html?expirada=1');
            }
        }
    };

    /**
     * Guardia de página protegida.
     * - Sin token -> redirige a login.html
     * - Con token pero rol fuera de la lista -> redirige a index.html
     * @param {string[]} [rolesPermitidos] ej. ["ADMIN"] o ["CLIENTE","ADMIN"]
     * @returns {boolean} true si la página puede renderizarse
     */
    function guardPagina(rolesPermitidos) {
        if (!API.autenticado()) {
            global.location.replace('login.html');
            return false;
        }
        if (rolesPermitidos && rolesPermitidos.length > 0) {
            var rol = API.rol;
            if (rolesPermitidos.indexOf(rol) === -1) {
                global.location.replace('index.html');
                return false;
            }
        }
        return true;
    }

    /** Elemento destino (id o nodo). */
    function _nodo(destino) {
        if (!destino) return null;
        if (typeof destino === 'string') return document.getElementById(destino);
        return destino;
    }

    /**
     * Muestra un error en un contenedor (alert de Bootstrap).
     * @param {string|HTMLElement} destino id del contenedor o el propio nodo
     * @param {string} mensaje
     */
    function mostrarError(destino, mensaje) {
        var cont = _nodo(destino);
        if (!cont) return;
        cont.innerHTML = '';
        cont.hidden = false;
        var alerta = document.createElement('div');
        alerta.className = 'alert alert-danger alert-dismissible fade show';
        alerta.setAttribute('role', 'alert');
        alerta.appendChild(document.createTextNode(mensaje));

        var boton = document.createElement('button');
        boton.type = 'button';
        boton.className = 'btn-close';
        boton.setAttribute('data-bs-dismiss', 'alert');
        boton.setAttribute('aria-label', 'Cerrar');
        alerta.appendChild(boton);

        cont.appendChild(alerta);
    }

    /** Muestra un mensaje de éxito (alert de Bootstrap success). */
    function mostrarExito(destino, mensaje) {
        var cont = _nodo(destino);
        if (!cont) return;
        cont.innerHTML = '';
        cont.hidden = false;
        var alerta = document.createElement('div');
        alerta.className = 'alert alert-success';
        alerta.setAttribute('role', 'alert');
        alerta.appendChild(document.createTextNode(mensaje));
        cont.appendChild(alerta);
    }

    /** Muestra un mensaje informativo (alert de Bootstrap info). */
    function mostrarInfo(destino, mensaje) {
        var cont = _nodo(destino);
        if (!cont) return;
        cont.innerHTML = '';
        cont.hidden = false;
        var alerta = document.createElement('div');
        alerta.className = 'alert alert-info';
        alerta.setAttribute('role', 'status');
        alerta.appendChild(document.createTextNode(mensaje));
        cont.appendChild(alerta);
    }

    /** Limpia los mensajes del contenedor. */
    function limpiarMensajes(destino) {
        var cont = _nodo(destino);
        if (!cont) return;
        cont.innerHTML = '';
        cont.hidden = true;
    }

    /**
     * Pone un botón en estado "cargando" (spinner) y lo deshabilita.
     * Devuelve una función para restaurarlo.
     */
    function botonCargando(boton, texto) {
        var htmlOriginal = boton.innerHTML;
        boton.disabled = true;
        boton.innerHTML = '<span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>' + (texto || 'Un momento...');
        return function restaurar() {
            boton.disabled = false;
            boton.innerHTML = htmlOriginal;
        };
    }

    /**
     * Traduce el fallo de un `fetch` a un mensaje humano.
     *
     * Un `TypeError: Failed to fetch` significa que la petición NO llegó a la
     * API (sin conexión, CORS o petición abortada); mostrarlo crudo confunde,
     * porque parece un error del servidor cuando en realidad no hubo respuesta.
     * Devuelve `porDefecto` cuando el error no trae un mensaje útil.
     */
    function mensajeDeError(err, porDefecto) {
        var msg = (err && err.message) || '';
        if (!msg || /failed to fetch|networkerror|load failed|network request failed/i.test(msg)) {
            return porDefecto || 'No se pudo conectar con el servidor. Revisá tu conexión e intentá de nuevo.';
        }
        return msg;
    }

    // Exposición global (sin módulos: frontend estático)
    global.API = API;
    global.guardPagina = guardPagina;
    global.mostrarError = mostrarError;
    global.mostrarExito = mostrarExito;
    global.mostrarInfo = mostrarInfo;
    global.limpiarMensajes = limpiarMensajes;
    global.botonCargando = botonCargando;
    global.mensajeDeError = mensajeDeError;
})(window);
