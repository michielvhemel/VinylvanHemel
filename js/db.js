// IndexedDB: alles lokaal op de iPhone.
const NAME = 'vinyl-van-hemel';
const VERSION = 1;
export const STORES = ['albums', 'artists', 'wishlist', 'blobs', 'kv'];
let dbp;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of STORES) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: s === 'kv' ? 'key' : 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

function tx(store, mode, fn) {
  return open().then((db) => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    let result;
    Promise.resolve(fn(t)).then((r) => { result = r; });
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('abort'));
  }));
}
const wrap = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });

export const db = {
  all: (s) => tx(s, 'readonly', (t) => wrap(t.objectStore(s).getAll())),
  get: (s, id) => tx(s, 'readonly', (t) => wrap(t.objectStore(s).get(id))),
  keys: (s) => tx(s, 'readonly', (t) => wrap(t.objectStore(s).getAllKeys())),
  /** Meerdere tegelijk, in dezelfde volgorde. */
  getMany: (s, ids) => tx(s, 'readonly', (t) => Promise.all(ids.map((id) => wrap(t.objectStore(s).get(id))))),
  put: (s, v) => tx(s, 'readwrite', (t) => { t.objectStore(s).put(v); }),
  putMany: (s, list) => tx(s, 'readwrite', (t) => { const o = t.objectStore(s); for (const v of list) o.put(v); }),
  /** Bewaart v alleen als het record waar hij bij hoort er nog is. Geeft true als dat zo was. */
  putWith: (s, parentId, v) => tx(s, 'readwrite', async (t) => {
    const o = t.objectStore(s);
    if (await wrap(o.getKey(parentId)) === undefined) return false;
    o.put(v);
    return true;
  }),
  del: (s, id) => tx(s, 'readwrite', (t) => { t.objectStore(s).delete(id); }),
  delMany: (s, ids) => tx(s, 'readwrite', (t) => { for (const id of ids) t.objectStore(s).delete(id); }),
  clear: (stores) => tx(stores, 'readwrite', (t) => { for (const s of stores) t.objectStore(s).clear(); }),
  // Alles in één keer vervangen: lukt het niet helemaal, dan blijft de oude inhoud staan
  replace: (map) => tx(Object.keys(map), 'readwrite', (t) => { for (const [s, list] of Object.entries(map)) { const o = t.objectStore(s); o.clear(); for (const v of list) o.put(v); } }),
  async kvGet(key, dflt) { const r = await db.get('kv', key); return r ? r.value : dflt; },
  kvSet: (key, value) => db.put('kv', { key, value }),
};
