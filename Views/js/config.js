/**
 * js/config.js — Configuración de despliegue del frontend.
 *
 * Se carga ANTES de js/api.js en todas las páginas y define la base URL del API.
 *
 * ¿Por qué un archivo y no un <script> inline en cada HTML?
 * No hay una Content-Security-Policy real que lo impida: `frontend/_headers`
 * sólo define `Cache-Control` para `/img/*`, sin `Content-Security-Policy`.
 * Aun así se usa un archivo externo por convención, para poder endurecer la
 * CSP en el futuro sin depender de hashes frágiles.
 *
 * Si algún día cambia la URL del backend, este es el único lugar del frontend.
 */
window.API_BASE_URL = 'https://taller-adrian-modular-api.lacp130688.workers.dev';

// Config pública de Supabase (anon key es pública por diseño; usada para
// flujos como recuperación de contraseña en el navegador).
window.SUPABASE_URL = 'https://mbcqqfcctvjadbgvnisv.supabase.co';
window.SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1iY3FxZmNjdHZqYWRiZ3ZuaXN2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODk5NDAzMTUsImV4cCI6MjEwNTUxNjMxNX0.JDGsrSnY3ejDQX-EFwjZSbi-7wlHDbXacjhp5BFQUZs';
