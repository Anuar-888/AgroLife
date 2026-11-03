// Phone version: /api lives in a background worker on the device, not on a server.
// Loaded before app.js, so the interface runs unchanged and never knows the difference.
(() => {
  const NETWORK_FREE = 'Agrolife сохранён на телефоне и открывается без интернета.';
  const onlineState = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine');
  const reallyOnline = () => onlineState.get.call(navigator);
  const lead = text => { const line = document.querySelector('#app .lead'); if (line) line.textContent = text; };
  const whenPageReady = new Promise(resolve => {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', resolve, {once: true});
    else resolve();
  });

  // No connection is normal here: no «Нет подключения» bar, no refresh when it comes back.
  Object.defineProperty(navigator, 'onLine', {configurable: true, get: () => true});
  for (const type of ['online', 'offline']) window.addEventListener(type, event => event.stopImmediatePropagation(), {capture: true});

  // ---------- Saving the app on the phone ----------
  // The first visit saves every file before anything starts, so the next visit needs no network.
  let firstInstall = false;
  async function install() {
    const sw = navigator.serviceWorker;
    if (!sw) return;
    if (sw.controller) { sw.register('/AgroLife/sw.js').catch(() => {}); return; }
    firstInstall = true;
    sw.addEventListener('message', ({data}) => {
      if (data?.type === 'offline-progress') lead(`Сохраняем приложение на телефон: ${data.percent}%`);
    });
    const registration = await sw.register('/AgroLife/sw.js');
    await new Promise(resolve => {
      sw.addEventListener('controllerchange', resolve, {once: true});
      const installing = registration.installing || registration.waiting;
      if (installing) installing.addEventListener('statechange', () => { if (installing.state === 'redundant') resolve(); });
      // Already active (a fast install, or a reload that skipped the worker): it may never take this page over.
      else setTimeout(resolve, 3000);
    });
    firstInstall = Boolean(sw.controller);
    navigator.storage?.persist?.().catch(() => {});
  }

  // ---------- The worker ----------
  const pending = new Map();
  let nextId = 1, failed = false;

  async function fatal(reason) {
    if (failed) return;
    failed = true;
    console.error('Agrolife offline:', reason);
    await whenPageReady;
    const app = document.getElementById('app');
    app.innerHTML = '<main class="auth"><div class="auth-card"><span class="logo">Agrolife</span><h1></h1><p class="lead"></p><button class="btn primary" type="button">Повторить</button></div></main>';
    app.querySelector('h1').textContent = reallyOnline() ? 'Не удалось запустить Agrolife' : 'Нужен интернет один раз';
    app.querySelector('.lead').textContent = reallyOnline()
      ? `Приложение не запустилось на этом устройстве: ${reason}`
      : 'Приложение ещё не сохранено на телефоне. Подключитесь к интернету и откройте его снова.';
    app.querySelector('button').addEventListener('click', () => location.reload());
  }

  const worker = whenPageReady.then(install).catch(error => console.warn('Agrolife offline: install', error)).then(() => {
    lead('Запускаем Agrolife…');
    const started = new Worker('/AgroLife/offline-worker.js', {type: 'module'});
    started.onerror = event => fatal(event.message || 'worker error');
    started.onmessage = ({data}) => {
      if (data.fatal) return fatal(data.fatal);
      const request = pending.get(data.id);
      if (!request) return;
      pending.delete(data.id);
      const noBody = [101, 204, 205, 304].includes(data.status);
      request.resolve(new Response(noBody ? null : data.body, {status: data.status, headers: data.headers}));
      if (firstInstall) {
        firstInstall = false;
        const toast = document.getElementById('toast');
        toast.textContent = NETWORK_FREE;
        toast.classList.add('show');
        setTimeout(() => toast.classList.remove('show'), 6000);
      }
    };
    return started;
  });

  // ---------- The API ----------
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const request = new Request(input, init), url = new URL(request.url);
    if (url.origin !== location.origin || !url.pathname.startsWith('/api/')) return nativeFetch(input, init);
    const body = request.method === 'GET' ? null : await request.arrayBuffer();
    const target = await worker;
    return new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, {resolve});
      request.signal?.addEventListener('abort', () => {
        pending.delete(id);
        reject(new DOMException('Aborted', 'AbortError'));
      }, {once: true});
      target.postMessage({
        id, method: request.method, target: url.pathname + url.search, body,
        contentType: request.headers.get('Content-Type') || '', marker: request.headers.get('X-Agrolife') || '',
      }, body ? [body] : []);
    });
  };
})();
