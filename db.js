// Penyimpanan lokal (IndexedDB) — semua data tetap di perangkat
const DB = (() => {
  let dbp = null;
  const STORES = ['videos', 'clips', 'transcripts', 'assets', 'kv'];
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open('clip-editor', 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        for (const s of STORES) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: s === 'kv' ? 'k' : 'id' });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  async function tx(store, mode, fn) {
    const d = await open();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode);
      const s = t.objectStore(store);
      let out;
      Promise.resolve(fn(s)).then(v => (out = v));
      t.oncomplete = () => res(out && out.result !== undefined ? out.result : out);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    });
  }
  return {
    get: (store, id) => tx(store, 'readonly', s => s.get(id)),
    put: (store, obj) => tx(store, 'readwrite', s => { s.put(obj); }),
    del: (store, id) => tx(store, 'readwrite', s => { s.delete(id); }),
    all: (store) => tx(store, 'readonly', s => s.getAll()),
    async getKV(k, def) { const r = await this.get('kv', k); return r ? r.v : def; },
    setKV(k, v) { return this.put('kv', { k, v }); },
  };
})();
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
