/* ============================================================
   PLANTÃO CHECK — Service Worker v4
   - Páginas (navegação): rede primeiro, cache como reserva offline.
   - Arquivos estáticos: rede primeiro (versão mais nova), cache se offline.
   - Supabase (dados e login): nunca passa pelo cache.
   ============================================================ */

const VERSION = 'v5.5.0';
const CACHE_STATIC = 'plantaocheck-static-' + VERSION;

const BASE = self.location.pathname.replace(/sw\.js$/, '');

const STATIC_ASSETS = [
  '', 'index.html', 'app.html', 'pre-atendimento.html', 'sobre.html', 'manifest.json',
  'css/style.css', 'css/print.css',
  'vendor/supabase.js',
  'js/theme.js', 'js/icons.js', 'js/supabase.js', 'js/auth.js', 'js/app.js', 'js/catalog.js',
  'js/checklists.js', 'js/templates.js', 'js/templates-extra.js', 'js/artigos.js', 'js/quesitos.js', 'js/bopm.js',
  'js/brasao.js', 'js/pcsp-units.js', 'js/pcsp-doc.js', 'js/pcsp-doc-certidao.js', 'js/pcsp-doc-fonar.js', 'js/pcsp-doc-extra.js', 'js/osint.js', 'js/digital-base.js', 'js/digital-evidencia.js', 'js/digital-provedor.js', 'js/digital-contas.js', 'js/digital-usuario.js', 'js/digital-telefone.js', 'js/digital-coleta.js', 'js/digital-extrator.js', 'js/digital-cripto.js', 'js/digital-site.js', 'js/digital-plataformas.js', 'js/midia-nucleo.js', 'js/digital-metadados.js', 'vendor/exifr-7.1.3.umd.js', 'vendor/qrcode-generator-1.4.4.js',
  'fonts/ibm-plex-sans-latin-wght-normal.woff2', 'fonts/ibm-plex-sans-latin-ext-wght-normal.woff2',
  'fonts/ibm-plex-mono-latin-400-normal.woff2', 'fonts/ibm-plex-mono-latin-500-normal.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-64.png', 'icons/brasao-pcsp.png',
].map((p) => BASE + p);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_STATIC)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_STATIC).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Login e dados: sempre direto na rede
  if (url.hostname.endsWith('supabase.co') || url.hostname.endsWith('viacep.com.br')) return;

  // Navegação: rede primeiro (inclui retorno do login com ?code=), cache se offline
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && url.origin === self.location.origin && !url.search) {
            const copy = res.clone();
            caches.open(CACHE_STATIC).then((c) => c.put(url.pathname, copy));
          }
          return res;
        })
        .catch(() => caches.match(url.pathname).then((r) => r || caches.match(BASE + 'app.html')))
    );
    return;
  }

  // Estáticos do próprio app: rede primeiro, para nunca misturar arquivos de
  // versões diferentes após uma atualização; cache só quando estiver offline.
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_STATIC).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }))
    );
  }
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});
