import type { Note } from './types'

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('visual-memory', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('notes', { keyPath: 'id' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Close other Visual Memory tabs and retry.'))
  })
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('notes', mode)
    const req = action(tx.objectStore('notes'))
    tx.oncomplete = () => { db.close(); resolve(req.result) }
    tx.onerror = () => { db.close(); reject(tx.error ?? new Error('Storage operation failed.')) }
    tx.onabort = () => { db.close(); reject(tx.error ?? new Error('Storage operation cancelled.')) }
  })
}

export const listNotes = () => run<Note[]>('readonly', s => s.getAll())
export const saveNote = (note: Note) => run<IDBValidKey>('readwrite', s => s.put(note))
export const deleteNote = (id: string) => run<undefined>('readwrite', s => s.delete(id))

export async function importNotes(notes: Note[]): Promise<void> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('notes', 'readwrite')
    for (const note of notes) tx.objectStore('notes').put(note)
    tx.oncomplete = () => { db.close(); resolve() }
    tx.onerror = tx.onabort = () => { db.close(); reject(tx.error ?? new Error('Import failed.')) }
  })
}
