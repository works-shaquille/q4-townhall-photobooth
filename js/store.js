// Riwayat disimpan di IndexedDB browser pengguna, tidak pernah dikirim ke mana pun.
const MAX = 20;
let dbp;
const db = () => dbp ||= new Promise((ok, no) => {
  const r = indexedDB.open('townhall-photobooth', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('sesi', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const run = async (mode, fn) => {
  const d = await db();
  return new Promise((ok, no) => { const t = d.transaction('sesi', mode), q = fn(t.objectStore('sesi')); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); });
};
export const all = () => run('readonly', s => s.getAll()).then(a => a.sort((x, y) => y.time - x.time)).catch(() => []);
export const del = id => run('readwrite', s => s.delete(id));
export const clear = () => run('readwrite', s => s.clear());
export async function put(rec) {
  await run('readwrite', s => s.put(rec));
  for (const old of (await all()).slice(MAX)) await del(old.id);
}
