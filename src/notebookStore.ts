import type { Notebook } from './notebook'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('visual-memory-notebooks', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('notebooks', { keyPath: 'id' })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function transact<T>(mode: IDBTransactionMode, action: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('notebooks', mode)
    const req = action(tx.objectStore('notebooks'))
    tx.oncomplete = () => { db.close(); resolve(req.result) }
    tx.onerror = tx.onabort = () => { db.close(); reject(tx.error ?? new Error('Notebook storage failed.')) }
  })
}
export const loadNotebooks = () => transact<Notebook[]>('readonly', s => s.getAll())
export const putNotebook = (n: Notebook) => transact<IDBValidKey>('readwrite', s => s.put(n))
export const eraseNotebook = (id: string) => transact<undefined>('readwrite', s => s.delete(id))
