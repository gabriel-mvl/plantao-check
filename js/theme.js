/* PlantãoCheck — tema (claro / escuro / sistema).
   Carregado no <head> de forma síncrona para evitar "flash" de tema errado. */
(function () {
  var t = null;
  try { t = localStorage.getItem('pc_theme'); } catch (e) {}
  if (t === 'pcsp') t = 'dark';
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
})();

function getThemePref() {
  var t = null;
  try { t = localStorage.getItem('pc_theme'); } catch (e) {}
  if (t === 'pcsp') t = 'dark';
  return t === 'light' || t === 'dark' ? t : 'system';
}

function setThemePref(t) {
  try {
    if (t === 'light' || t === 'dark') localStorage.setItem('pc_theme', t);
    else localStorage.removeItem('pc_theme');
  } catch (e) {}
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
  else document.documentElement.removeAttribute('data-theme');
  updateThemeColorMeta();
}

function updateThemeColorMeta() {
  var meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) return;
  var bg = getComputedStyle(document.documentElement).getPropertyValue('--bg-surface').trim();
  if (bg) meta.setAttribute('content', bg);
}

if (window.matchMedia) {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', updateThemeColorMeta);
}
document.addEventListener('DOMContentLoaded', updateThemeColorMeta);
