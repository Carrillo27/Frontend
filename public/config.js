// En desarrollo local se usa la ruta relativa y proxy.conf.json. En una
// publicación estática se usa directamente la URL pública de Render.
const esDesarrolloLocal =
  window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

window.__PAPELERIA_CONFIG__ = {
  apiBaseUrl: esDesarrolloLocal
    ? '/papeleria-api/api/'
    : 'https://papeleria-api-fqtn.onrender.com/papeleria-api/api/',
};
