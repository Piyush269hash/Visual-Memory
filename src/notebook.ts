export type Passage = { id: string; sourceId: string; page: number; text: string }
export type Source = { id: string; name: string; kind: string; passages: Passage[]; enabled: boolean }
export type Citation = { passageId: string; sourceId: string; page: number; name: string; text: string }
export type Exchange = { id: string; question: string; answer: string; citations: Citation[]; mode: 'extractive' | 'local-ai' }
export type SavedNote = { id: string; title: string; body: string; citations: Citation[] }
export type Notebook = { id: string; title: string; updatedAt: string; sources: Source[]; chat: Exchange[]; notes: SavedNote[] }

export function makeNotebook(title: string): Notebook {
  return { id: crypto.randomUUID(), title: title.trim(), updatedAt: new Date().toISOString(), sources: [], chat: [], notes: [] }
}

export function chunkPage(text: string, sourceId: string, page: number): Passage[] {
  const clean = text.replace(/\s+/g, ' ').trim()
  const chunks: Passage[] = []
  for (let start = 0; start < clean.length;) {
    let end = Math.min(start + 1400, clean.length)
    if (end < clean.length) {
      const boundary = clean.lastIndexOf(' ', end)
      if (boundary > start + 900) end = boundary
    }
    chunks.push({ id: sourceId + ':' + page + ':' + chunks.length, sourceId, page, text: clean.slice(start, end) })
    if (end === clean.length) break
    start = Math.max(start + 1, end - 180)
    const boundary = clean.indexOf(' ', start)
    if (boundary >= 0 && boundary < end) start = boundary + 1
  }
  return chunks
}

const stop = new Set('a an and are as at be by can do does for from how in is it its of on or that the their this to was what when where which who why will with would about tell me explain summarize'.split(' '))
function terms(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(w => w.length > 1 && !stop.has(w))
}

export function retrieve(sources: Source[], question: string, limit = 5): Citation[] {
  const all = sources.filter(s => s.enabled).flatMap(s => s.passages.map(p => ({ ...p, name: s.name })))
  const query = [...new Set(terms(question))]
  if (!query.length || /\b(summarize|summary|overview|main points|key ideas|key takeaways)\b/i.test(question)) {
    const groups = sources.filter(s => s.enabled && s.passages.length)
    const selected: typeof all = []
    for (let round = 0; selected.length < limit && groups.length && round < limit; round++) {
      for (const s of groups) {
        const index = Math.floor(round * s.passages.length / Math.min(limit, s.passages.length))
        if (round >= s.passages.length) continue
        const p = s.passages[index]
        selected.push({ ...p, name: s.name })
        if (selected.length >= limit) break
      }
    }
    return selected.map(p => ({ passageId: p.id, sourceId: p.sourceId, page: p.page, name: p.name, text: p.text }))
  }
  const docs = all.map(p => ({ p, words: terms(p.text) }))
  const frequency = new Map(query.map(t => [t, docs.filter(d => d.words.includes(t)).length]))
  return docs.map(({ p, words }) => {
    let score = 0
    for (const t of query) {
      const count = words.filter(w => w === t).length
      if (count) score += Math.log(1 + (docs.length + 1) / (1 + (frequency.get(t) ?? 0))) * count / (count + 1.2 + words.length / 180)
    }
    return { p, score }
  }).filter(d => d.score > 0).sort((a, b) => b.score - a.score).slice(0, limit)
    .map(({ p }) => ({ passageId: p.id, sourceId: p.sourceId, page: p.page, name: p.name, text: p.text }))
}

export function extractAnswer(citations: Citation[]): string {
  if (!citations.length) return 'I could not find a matching passage in the selected sources. Try a different question or add another source.'
  return citations.map((c, i) => (c.text.length > 450 ? c.text.slice(0, 450).replace(/\s+\S*$/, '') + '…' : c.text) + ' [' + (i + 1) + ']').join('\n\n')
}
