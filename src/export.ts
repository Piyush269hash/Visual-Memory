import { markdown } from './types'
import type { Note } from './types'

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

const encoder = new TextEncoder()
function crc32(data: Uint8Array): number {
  let crc = 0xffffffff
  for (const byte of data) {
    crc ^= byte
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0)
  }
  return (crc ^ 0xffffffff) >>> 0
}

// Store-only ZIP, with a central directory for standard archive tools.
export function zip(files: { name: string; data: Uint8Array }[]): Blob {
  const parts: Uint8Array<ArrayBuffer>[] = []
  const central: Uint8Array<ArrayBuffer>[] = []
  let offset = 0
  for (const file of files) {
    const name = encoder.encode(file.name)
    const data = new Uint8Array(file.data)
    const crc = crc32(data)
    const local = new Uint8Array(30 + name.length)
    const l = new DataView(local.buffer)
    l.setUint32(0, 0x04034b50, true); l.setUint16(4, 20, true)
    l.setUint16(6, 0x800, true); l.setUint16(12, 33, true)
    l.setUint32(14, crc, true); l.setUint32(18, data.length, true); l.setUint32(22, data.length, true)
    l.setUint16(26, name.length, true); local.set(name, 30)
    const entry = new Uint8Array(46 + name.length)
    const c = new DataView(entry.buffer)
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true)
    c.setUint16(8, 0x800, true); c.setUint16(14, 33, true)
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true)
    c.setUint16(28, name.length, true); c.setUint32(42, offset, true); entry.set(name, 46)
    parts.push(local, data); central.push(entry); offset += local.length + data.length
  }
  const size = central.reduce((n, p) => n + p.length, 0)
  const end = new Uint8Array(22)
  const e = new DataView(end.buffer)
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true)
  e.setUint32(12, size, true); e.setUint32(16, offset, true)
  return new Blob([...parts, ...central, end], { type: 'application/zip' })
}

export async function exportMarkdown(notes: Note[]) {
  const files: { name: string; data: Uint8Array }[] = []
  for (const n of notes) {
    const slug = n.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'note'
    const base = slug + '-' + n.id
    const ext = n.image?.type === 'image/png' ? 'png' : n.image?.type === 'image/webp' ? 'webp' : 'jpg'
    const imageName = n.image ? base + '.' + ext : undefined
    files.push({ name: base + '.md', data: encoder.encode(markdown(n, imageName)) })
    if (n.image && imageName) files.push({ name: imageName, data: new Uint8Array(await n.image.arrayBuffer()) })
  }
  download(zip(files), 'visual-memory-vault.zip')
}

function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

export async function exportBackup(notes: Note[]) {
  const records = await Promise.all(notes.map(async n => ({ ...n, image: n.image ? await toDataUrl(n.image) : undefined })))
  download(new Blob([JSON.stringify({ version: 1, notes: records })], { type: 'application/json' }), 'visual-memory-backup.json')
}

export function parseBackup(value: unknown): Note[] {
  if (!value || typeof value !== 'object') throw new Error('Invalid backup.')
  const data = value as { version?: unknown; notes?: unknown }
  if (data.version !== 1 || !Array.isArray(data.notes) || data.notes.length > 10000) throw new Error('Unsupported backup format.')
  const ids = new Set<string>()
  return data.notes.map((item: unknown) => {
    if (!item || typeof item !== 'object') throw new Error('Invalid note.')
    const n = item as Record<string, unknown>
    for (const key of ['id', 'title', 'insight', 'context', 'source', 'createdAt', 'updatedAt', 'reviewAt']) {
      if (typeof n[key] !== 'string') throw new Error('Invalid note fields.')
    }
    const note = n as unknown as Note
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(note.id) || ids.has(note.id) || !note.title.trim() ||
      ![note.createdAt, note.updatedAt, note.reviewAt].every(d => Number.isFinite(Date.parse(d))) ||
      !Array.isArray(note.tags) || !note.tags.every(t => typeof t === 'string')) throw new Error('Invalid note data.')
    ids.add(note.id)
    let image: Blob | undefined
    if (n.image !== undefined) {
      if (typeof n.image !== 'string' || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]*={0,2}$/.test(n.image) || n.image.length > 14_000_000) throw new Error('Invalid image.')
      const [header, encoded] = n.image.split(',')
      const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0))
      image = new Blob([bytes], { type: header.slice(5, -7) })
    }
    return { id: note.id, title: note.title, insight: note.insight, context: note.context, source: note.source,
      tags: note.tags, createdAt: note.createdAt, updatedAt: note.updatedAt, reviewAt: note.reviewAt, image }
  })
}
