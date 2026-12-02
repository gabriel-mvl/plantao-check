/* ============================================================
   PLANTÃO CHECK — Service Worker v4
   - Páginas (navegação): rede primeiro, cache como reserva offline.
   - Arquivos estáticos: cache imediato + atualização em segundo plano.
   - Supabase (dados e login): nunca passa pelo cache.
   ============================================================ */

const VERSION = 'v4.1.0';
const CACHE_STATIC = 'plantaocheck-static-' + VERSION;
const CACHE_RUNTIME = 'plantaocheck-runtime-' + VERSION;

const BASE = self.location.pathname.replace(/sw\.js$/, '');

const STATIC_ASSETS = [
  '', 'index.html', 'app.html', 'pre-atendimento.html', 'sobre.html', 'manifest.json',
  'css/style.css', 'css/print.css',
  'vendor/supabase.js',
  'js/theme.js', 'js/icons.js', 'js/supabase.js', 'js/auth.js', 'js/app.js', 'js/catalog.js',
  'js/checklists.js', 'js/templates.js', 'js/templates-extra.js', 'js/artigos.js', 'js/quesitos.js', 'js/bopm.js',
  'js/pcsp-units.js', 'js/pcsp-doc.js', 'js/pcsp-doc-certidao.js', 'js/pcsp-doc-fonar.js', 'js/pcsp-doc-extra.js',
  'fonts/ibm-plex-sans-latin-wght-normal.woff2', 'fonts/ibm-plex-sans-latin-ext-wght-normal.woff2',
  'fonts/ibm-plex-mono-latin-400-normal.woff2', 'fonts/ibm-plex-mono-latin-500-normal.woff2',
  'icons/icon-192.png', 'icons/icon-512.png',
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
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_STATIC && k !== CACHE_RUNTIME).map((k) => caches.delete(k))))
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

  // Estáticos do próprio app e brasão dos documentos: cache + revalidação
  const sameOrigin = url.origin === self.location.origin;
  const brasao = url.hostname === 'upload.wikimedia.org';
  if (sameOrigin || brasao) {
    event.respondWith(
      caches.match(req, { ignoreSearch: sameOrigin }).then((cached) => {
        const network = fetch(req).then((res) => {
          if (res.ok || res.type === 'opaque') {
            const copy = res.clone();
            caches.open(sameOrigin ? CACHE_STATIC : CACHE_RUNTIME).then((c) => c.put(req, copy));
          }
          return res;
        }).catch(() => cached);
        return cached || network;
      })
    );
  }
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});
