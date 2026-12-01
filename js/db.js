/* Capa mínima sobre IndexedDB: todo se guarda en el propio dispositivo (funciona sin internet). */
const DB = (() => {
  const NAME = 'inventario-patrimonial';
  const VER = 1;
  const STORES = { bienes: 'id', ambientes: 'id', verificaciones: 'id', config: 'key' };
  let db = null;

  function open() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('Este navegador no permite guardar datos locales (IndexedDB).'));
      const req = indexedDB.open(NAME, VER);
      req.onupgradeneeded = () => {
        const d = req.result;
        for (const [store, key] of Object.entries(STORES)) {
          if (!d.objectStoreNames.contains(store)) d.createObjectStore(store, { keyPath: key });
        }
      };
      req.onsuccess = () => { db = req.result; resolve(db); };
      req.onerror = () => reject(req.error);
    });
  }

  const wrap = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
  const store = (name, mode = 'readonly') => db.transaction(name, mode).objectStore(name);

  const getAll = (name) => wrap(store(name).getAll());
  const put = (name, obj) => wrap(store(name, 'readwrite').put(obj));
  const del = (name, id) => wrap(store(name, 'readwrite').delete(id));
  const clear = (name) => wrap(store(name, 'readwrite').clear());

  function putMany(name, arr) {
    return new Promise((resolve, reject) => {
      const t = db.transaction(name, 'readwrite');
      const os = t.objectStore(name);
      arr.forEach((o) => os.put(o));
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  }

  async function clearAll() {
    for (const s of Object.keys(STORES)) await clear(s);
  }

  async function loadConfig() {
    const rows = await getAll('config');
    const cfg = {};
    rows.forEach((r) => { cfg[r.key] = r.value; });
    return cfg;
  }
  const setConfig = (key, value) => put('config', { key, value });

  return { open, getAll, put, del, clear, putMany, clearAll, loadConfig, setConfig };
})();
