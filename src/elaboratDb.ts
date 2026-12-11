// Elaborat se čuva u IndexedDB: učita se jednom i ne šalje se nigdje.
const run = <T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    const open = indexedDB.open("izvedbeni", 1);
    open.onupgradeneeded = () => { open.result.createObjectStore("fajlovi"); };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction("fajlovi", mode);
      const req = op(tx.objectStore("fajlovi"));
      tx.oncomplete = () => { open.result.close(); resolve(req.result); };
      tx.onerror = tx.onabort = () => { open.result.close(); reject(tx.error); };
    };
  });

export const citajElaborat = async (): Promise<string | null> => {
  const v: unknown = await run("readonly", (s) => s.get("elaborat"));
  return typeof v === "string" ? v : null;
};
export const spremiElaborat = (text: string): Promise<IDBValidKey> => run("readwrite", (s) => s.put(text, "elaborat"));
