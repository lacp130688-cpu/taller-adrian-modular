/**
 * js/reglas.js — the workshop's own identifiers, in ONE place.
 *
 * WHY A SHARED FILE
 * The phone and the plate are the two identifiers a customer reads out loud
 * at the counter. Their format is a BUSINESS rule, and a business rule that
 * lives in three different files is a business rule that will drift.
 *
 * It already drifted once: the backend registration endpoint kept a weaker
 * rule than the admin panel, because the rule had been copied instead of
 * shared. This file is the frontend half of the same fix - the backend
 * source of truth is `backend/lib/validations/reglas.ts`, and a test
 * (`backend/tests/validations/reglas-consistencia.test.ts`) compares the two
 * so they can never separate again.
 *
 * The browser gives instant feedback; the SERVER is the only authority.
 */
(function (global) {
    'use strict';

    // Phone: exactly 8 digits, and the first one is 5, 6 or 7.
    var TELEFONO_REGEX = /^[567][0-9]{7}$/;
    var TELEFONO_MENSAJE = 'El teléfono debe tener 8 dígitos y empezar con 5, 6 o 7';

    // Plate: up to 4 digits and exactly 3 letters (1234ABC).
    var PLACA_REGEX = /^\d{1,4}[A-Za-z]{3}$/;
    var PLACA_MENSAJE = 'La placa debe tener hasta 4 números y 3 letras (Ej.: 1234ABC)';

    // Normalized person name parts (Bolivia registration rule):
    // nombres = 1-3 words, apellidos = 1-2 words.
    // Each word: 3 to 12 letters (accents/ñ included). No numbers, no symbols.
    // Short connector words (de, la, y, ...) are allowed between real words so
    // "De la Cruz" or "María de los Ángeles" do not fail the length rule.
    var NOMBRE_TOKEN = "[A-Za-z\\u00c0-\\u00ff\\u00d1\\u00f1][A-Za-z\\u00c0-\\u00ff\\u00d1\\u00f1]*";
    var NOMBRE_PERSONA_LETRA = "[A-Za-z\\u00c0-\\u00ff\\u00d1\\u00f1]";
    var NOMBRE_PERSONA_PALABRA = NOMBRE_PERSONA_LETRA + "{3,12}";
    var NOMBRE_PERSONA_CONECTOR = "(?:[Dd][Ee][Ll]|[Dd][Ee]|[Ll][Aa][Ss]|[Ll][Oo][Ss]|[Ee][Ll]|[Aa][Ll]|[Ll][Aa]|[Ll][Oo]|[Yy]|[Ee]|[Oo]|[Uu]|[Aa])";
    var NOMBRE_PERSONA_TOKEN = '(?:' + NOMBRE_PERSONA_CONECTOR + ' +)*' + NOMBRE_PERSONA_PALABRA;
    var NOMBRES_REGEX = new RegExp('^' + NOMBRE_PERSONA_TOKEN + '(?: +' + NOMBRE_PERSONA_TOKEN + '){0,2}$');
    var NOMBRES_MENSAJE = 'Ingrese de 1 a 3 nombres: solo letras, de 3 a 12 letras por palabra, sin números ni caracteres especiales';
    var APELLIDOS_REGEX = new RegExp('^' + NOMBRE_PERSONA_TOKEN + '(?: +' + NOMBRE_PERSONA_TOKEN + '){0,1}$');
    var APELLIDOS_MENSAJE = 'Ingrese 1 o 2 apellidos: solo letras, de 3 a 12 letras por palabra, sin números ni caracteres especiales';

    function nombreCompleto(nombres, apellidos) {
        var n = String(nombres == null ? '' : nombres).trim().replace(/\s+/g, ' ');
        var a = String(apellidos == null ? '' : apellidos).trim().replace(/\s+/g, ' ');
        return (n + ' ' + a).trim();
    }

    // Backward-compatible full-name aliases (2+ words) if any consumer still uses them.
    var NOMBRE_REGEX = new RegExp('^' + NOMBRE_TOKEN + '(?: +' + NOMBRE_TOKEN + ')+$');
    var NOMBRE_MENSAJE = 'Ingrese nombre y apellido (solo letras)';

    // Repuesto / insumo: empieza con una LETRA y sigue con letras, numeros,
    // espacios y los signos que un repuesto real escribe (incluida la comilla
    // de las medidas en pulgadas: 24").
    /* Parentesis escapados: el `pattern` del HTML se compila con el flag `v`. */
    var REPUESTO_NOMBRE_REGEX = /^(?!(.)\1{2,})(?!(..)\2{2,})(?!.*([A-Za-z\u00c0-\u00ff])\3\3)(?!.*(?:asd|sdf|dfg|fgh|ghj|hjk|jkl|qwe|wer|ert|rty|tyu|yui|uio|iop|zxc|xcv|cvb|vbn|bnm|asdf|hjkl|qwert|werty|asdfg|zxcv|qwerty|lkjh|poiuy|mnbvc))(?!.*[A-Za-z\u00c0-\u00ff]{21,})(?!.*(?:^| )(?!(?:[Dd][Ee][Ll]|[Dd][Ee]|[Ll][Aa][Ss]|[Ll][Oo][Ss]|[Cc][Oo][Nn]|[Ss][Ii][Nn]|[Pp][Aa][Rr][Aa]|[Pp][Oo][Rr]|[Ee][Ll]|[Aa][Ll]|[Ll][Aa]|[Ll][Oo]|[Yy]|[Ee]|[Oo]|[Uu]|[Aa]|[Xx])(?: |$))[A-Za-z\u00c0-\u00ff]{1,2}(?: |$))(?!.*[bcdfghjklmnpqrstvwxyzBCDFGHJKLMNPQRSTVWXYZ]{4,}(?![aeiouAEIOU\u00e0\u00e1\u00e8\u00e9\u00ec\u00ed\u00f2\u00f3\u00f9\u00fa]))(?!^[bcdfghjklmnpqrstvwxyzBCDFGHJKLMNPQRSTVWXYZ]{4,})(?!.*[aeiouAEIOU\u00e0\u00e1\u00e8\u00e9\u00ec\u00ed\u00f2\u00f3\u00f9\u00fa]{4,})[A-Za-z\u00c0-\u00ff][A-Za-z\u00c0-\u00ff0-9 .,#'\x22°\(\)&+\/\-]{2,}$/;
    var REPUESTO_NOMBRE_MENSAJE = 'El nombre debe empezar con una letra: mínimo 3 caracteres y palabras de 3 a 20 letras (se aceptan conectores como de, la o y)';
    var MODELO_VEHICULO_REGEX = /^[A-Za-z\u00c0-\u00ff0-9][A-Za-z\u00c0-\u00ff0-9\-\/]*(?: [A-Za-z\u00c0-\u00ff0-9][A-Za-z\u00c0-\u00ff0-9\-\/]*)?$/;
    var MODELO_VEHICULO_MENSAJE = 'El modelo debe tener 1 o 2 palabras (máximo 2) y puede incluir letras, números o guion (ej.: Montero, Rav-4)';

    global.ReglasTaller = {
        TELEFONO_REGEX: TELEFONO_REGEX,
        TELEFONO_MENSAJE: TELEFONO_MENSAJE,
        PLACA_REGEX: PLACA_REGEX,
        PLACA_MENSAJE: PLACA_MENSAJE,
        NOMBRES_REGEX: NOMBRES_REGEX,
        NOMBRES_MENSAJE: NOMBRES_MENSAJE,
        APELLIDOS_REGEX: APELLIDOS_REGEX,
        APELLIDOS_MENSAJE: APELLIDOS_MENSAJE,
        nombreCompleto: nombreCompleto,
        NOMBRE_REGEX: NOMBRE_REGEX,
        NOMBRE_MENSAJE: NOMBRE_MENSAJE,
        REPUESTO_NOMBRE_REGEX: REPUESTO_NOMBRE_REGEX,
        REPUESTO_NOMBRE_MENSAJE: REPUESTO_NOMBRE_MENSAJE,
        MODELO_VEHICULO_REGEX: MODELO_VEHICULO_REGEX,
        MODELO_VEHICULO_MENSAJE: MODELO_VEHICULO_MENSAJE
    };
})(typeof window !== 'undefined' ? window : globalThis);
