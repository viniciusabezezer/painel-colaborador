/* Funcionamento sem internet. Na primeira visita com internet, o app inteiro
   (página, estilos, scripts, brasão) fica guardado no aparelho; daí em diante
   abre e monta provas sem conexão. As provas e os arquivos gerados já moram
   no IndexedDB, que não depende de rede.

   Estratégia: responde do que está guardado (rápido e sem rede) e, quando há
   internet, busca a versão nova por trás e guarda para a próxima abertura.
   Mudou um arquivo do app? Suba VERSAO para limpar os guardados antigos. */
const VERSAO = 'montador-v17';
const ARQUIVOS = [
    './',
    './index.html',
    './app.css',
    './folha.css',
    './logo.png',
    './manifest.webmanifest',
    './js/sha256.js',
    './js/texto.js',
    './js/modelos.js',
    './js/icones.js',
    './js/gabarito.js',
    './js/codigo.js',
    './js/listas.js',
    './js/importar.js',
    './js/simbolos.js',
    './js/colar.js',
    './js/paginar.js',
    './js/armazem.js',
    './vendor/supabase.js',
    './js/config.js',
    './js/nuvem.js',
    './js/convite.js',
    './js/app.js'
];

self.addEventListener('install', (evento) => {
    evento.waitUntil(caches.open(VERSAO).then((cache) => cache.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (evento) => {
    evento.waitUntil(
        caches.keys()
            .then((nomes) => Promise.all(nomes.filter((n) => n !== VERSAO).map((n) => caches.delete(n))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (evento) => {
    const pedido = evento.request;
    if (pedido.method !== 'GET') return;
    const url = new URL(pedido.url);
    const daqui = url.origin === self.location.origin;
    /* o servidor das provas da área (Supabase) nunca vem do guardado */
    if (/supabase\.co$/.test(url.hostname)) return;
    /* a fonte da interface (Outfit) também fica guardada, quando vier */
    const fonte = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
    if (!daqui && !fonte) return;
    /* os guias em vídeo são grandes e pedidos em pedaços: vão direto pela rede,
       sem ocupar o guardado (sem internet, só os vídeos ficam de fora) */
    if (daqui && /\.mp4$/.test(url.pathname)) return;

    evento.respondWith(caches.open(VERSAO).then((cache) =>
        cache.match(pedido, { ignoreSearch: daqui }).then((guardado) => {
            const daRede = fetch(pedido).then((resposta) => {
                if (resposta && (resposta.ok || resposta.type === 'opaque')) cache.put(pedido, resposta.clone());
                return resposta;
            }).catch(() => {
                if (guardado) return guardado;
                if (pedido.mode === 'navigate') return cache.match('./index.html');
                /* sem rede e sem cópia da fonte da interface: segue com a do sistema */
                if (fonte) return new Response('', { headers: { 'Content-Type': 'text/css' } });
                return Response.error();
            });
            return guardado || daRede;
        })
    ));
});
