export interface Note {
  id: string
  title: string
  insight: string
  context: string
  source: string
  tags: string[]
  image?: Blob
  createdAt: string
  updatedAt: string
  reviewAt: string
}

export const DAY = 86_400_000

export function newNote(): Note {
  const now = new Date().toISOString()
  return { id: crypto.randomUUID(), title: '', insight: '', context: '', source: '', tags: [], createdAt: now, updatedAt: now, reviewAt: now }
}

export function matches(note: Note, query: string): boolean {
  return [note.title, note.insight, note.context, note.source, ...note.tags]
    .join(' ').toLowerCase().includes(query.trim().toLowerCase())
}

export function markdown(note: Note, imageName?: string): string {
  const title = note.title.replace(/[\r\n]+/g, ' ')
  return [
    '# ' + title, '', note.insight, '',
    ...(imageName ? ['![](' + imageName + ')', ''] : []),
    ...(note.context ? ['## Context', '', note.context, ''] : []),
    ...(note.source ? ['## Source', '', note.source, ''] : []),
    ...(note.tags.length ? ['Tags: ' + note.tags.map(t => '#' + t.replace(/\s+/g, '-')).join(' '), ''] : []),
    'Created: ' + note.createdAt.slice(0, 10), '',
  ].join('\n')
}
