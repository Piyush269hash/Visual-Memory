import { chunkPage } from './notebook'
import type { Source } from './notebook'

export function textSource(name: string, text: string, kind = 'Text'): Source {
  const id = crypto.randomUUID()
  return { id, name: name.trim(), kind, enabled: true, passages: chunkPage(text, id, 1) }
}

export async function readSource(file: File): Promise<Source> {
  if (file.size > 20 * 1024 * 1024) throw new Error('Source files must be 20 MB or smaller.')
  const ext = file.name.split('.').pop()?.toLowerCase()
  if (ext === 'pdf') {
    const pdf = await import('pdfjs-dist')
    const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
    pdf.GlobalWorkerOptions.workerSrc = worker.default
    const loading = pdf.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
    const doc = await loading.promise
    const id = crypto.randomUUID()
    const passages: Source['passages'] = []
    try {
      for (let page = 1; page <= doc.numPages; page++) {
        const content = await (await doc.getPage(page)).getTextContent()
        const text = content.items.map(item => 'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '').join('')
        passages.push(...chunkPage(text, id, page))
      }
    } finally { await loading.destroy() }
    if (!passages.length) throw new Error('This PDF has no extractable text. Scanned PDFs need OCR first.')
    return { id, name: file.name, kind: 'PDF', enabled: true, passages }
  }
  if (!['txt', 'md', 'markdown', 'csv'].includes(ext ?? '')) throw new Error('Use a PDF, TXT, Markdown or CSV file.')
  const text = await file.text()
  if (!text.trim()) throw new Error('This file is empty.')
  return textSource(file.name, text, ext === 'md' || ext === 'markdown' ? 'Markdown' : 'Text')
}
