(function (root) {
  'use strict';

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function escapar(texto) {
    if (texto == null) return '';
    return String(texto)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function fechaLegible(iso) {
    if (!iso) return '';
    var texto = String(iso);
    var m = texto.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return m[3] + '/' + m[2] + '/' + m[1];
    var f = new Date(texto);
    if (isNaN(f.getTime())) return texto;
    return pad2(f.getDate()) + '/' + pad2(f.getMonth() + 1) + '/' + f.getFullYear();
  }

  function aHoraLegible(hora) {
    if (!hora) return '';
    return String(hora).trim() + ' hs';
  }

  function duracionLegible(minutos) {
    var n = parseInt(minutos, 10);
    if (!n || n < 1) return '';
    var horas = Math.floor(n / 60);
    var resto = n % 60;
    if (horas === 0) return resto + ' min';
    if (resto === 0) return horas + ' h';
    return horas + ' h ' + resto + ' min';
  }

  function horasLegible(horas) {
    var h = parseFloat(horas);
    if (!isFinite(h) || h <= 0) return '';
    return duracionLegible(Math.round(h * 60));
  }

  var ESTADOS = {
    PROGRAMADA: { clase: 'bg-info text-dark', texto: 'Programada' },
    ATENDIDA: { clase: 'bg-success', texto: 'Atendida' },
    CANCELADA: { clase: 'bg-danger', texto: 'Cancelada' },
    PENDIENTE: { clase: 'bg-secondary', texto: 'Pendiente' },
    CONFIRMADA: { clase: 'bg-primary', texto: 'Confirmada' },
    EN_PROGRESO: { clase: 'bg-warning text-dark', texto: 'En curso' }
  };

  function badgeEstado(estado) {
    var clave = String(estado || '').toUpperCase();
    var info = ESTADOS[clave] || { clase: 'bg-secondary', texto: estado || 'Sin estado' };
    return '<span class="badge ' + info.clase + ' badge-estado">' + escapar(info.texto) + '</span>';
  }

  function normalizarLista(payload) {
    var meta = (payload && (payload._meta || payload.meta)) || null;
    if (Array.isArray(payload)) return { lista: payload, meta: meta };
    if (payload && Array.isArray(payload.data)) {
      return { lista: payload.data, meta: meta };
    }
    return { lista: [], meta: meta };
  }

  function extraerFranjas(payload) {
    if (!payload) return [];
    if (Array.isArray(payload)) return payload;
    if (Array.isArray(payload.franjas)) return payload.franjas;
    if (payload.data && Array.isArray(payload.data.franjas)) return payload.data.franjas;
    return [];
  }

  var exportsObj = {
    escapar: escapar,
    fechaLegible: fechaLegible,
    aHoraLegible: aHoraLegible,
    duracionLegible: duracionLegible,
    horasLegible: horasLegible,
    badgeEstado: badgeEstado,
    normalizarLista: normalizarLista,
    extraerFranjas: extraerFranjas
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exportsObj;
  } else {
    if (typeof root.App === 'undefined') root.App = {};
    root.App.Format = exportsObj;
  }
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
