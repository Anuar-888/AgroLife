// Runs the Python server in a background thread, so the screen never freezes while it works.
// The database is kept in the browser's IndexedDB and saved after every change.
import {loadPyodide} from '/AgroLife/pyodide/pyodide.mjs';

const syncFiles = (pyodide, load) => new Promise((resolve, reject) => pyodide.FS.syncfs(load, error => error ? reject(error) : resolve()));

const started = (async () => {
  const pyodide = await loadPyodide({indexURL: '/AgroLife/pyodide/', stdout: () => {}});
  await pyodide.loadPackage('tzdata', {messageCallback: () => {}});
  pyodide.FS.mkdirTree('/data');
  pyodide.FS.mount(pyodide.FS.filesystems.IDBFS, {}, '/data');
  await syncFiles(pyodide, true);
  const archive = await fetch('/AgroLife/agrolife-server.zip');
  if (!archive.ok) throw new Error('agrolife-server.zip: ' + archive.status);
  pyodide.unpackArchive(await archive.arrayBuffer(), 'zip', {extractDir: '/app'});
  pyodide.runPython("import sys; sys.path.insert(0, '/app')");
  const runtime = pyodide.pyimport('offline_runtime');
  runtime.start();
  await syncFiles(pyodide, false);
  return {pyodide, runtime};
})();

started.catch(error => self.postMessage({fatal: String(error?.message || error)}));

async function answer({id, method, target, contentType, marker, body}) {
  const {pyodide, runtime} = await started;
  const bytes = pyodide.toPy(new Uint8Array(body || 0));
  let result;
  try { result = runtime.handle(method, target, contentType, marker, navigator.userAgent, bytes); }
  finally { bytes.destroy?.(); }
  const [status, headers, payload] = result.toJs({dict_converter: Object.fromEntries});
  result.destroy();
  // A change is on disk before the screen is told it succeeded.
  if (method !== 'GET') await syncFiles(pyodide, false);
  const copy = new Uint8Array(payload);
  self.postMessage({id, status, headers, body: copy.buffer}, [copy.buffer]);
}

// One request at a time: Python here has a single thread, and saving must not overlap a write.
let queue = started.catch(() => {});
self.onmessage = ({data}) => {
  queue = queue.then(() => answer(data)).catch(error => {
    console.error(error);
    self.postMessage({id: data.id, status: 500, headers: {'Content-Type': 'application/json'}, body: new TextEncoder().encode('{"error":"Не удалось выполнить запрос. Повторите попытку."}').buffer});
  });
};
