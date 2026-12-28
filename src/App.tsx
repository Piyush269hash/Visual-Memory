import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { DAY, matches, newNote } from './types'
import type { Note } from './types'
import { deleteNote, importNotes, listNotes, saveNote } from './storage'
import { exportBackup, exportMarkdown, parseBackup } from './export'
import './App.css'

type View = 'library' | 'review'
const imageTypes = ['image/png', 'image/jpeg', 'image/webp']

function Picture({ blob }: { blob: Blob }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const next = URL.createObjectURL(blob)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [blob])
  return url ? <img className="capture" src={url} alt="Attached visual reference" /> : null
}

function App() {
  const [notes, setNotes] = useState<Note[]>([])
  const [draft, setDraft] = useState<Note | null>(null)
  const [tagText, setTagText] = useState('')
  const [query, setQuery] = useState('')
  const [view, setView] = useState<View>('library')
  const [message, setMessage] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [pendingImport, setPendingImport] = useState<Note[] | null>(null)
  const [dirty, setDirty] = useState(false)
  const importRef = useRef<HTMLInputElement>(null)
  const imageRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    listNotes().then(setNotes).catch(() => setMessage('Local storage could not be opened. Check browser storage settings.'))
      .finally(() => setLoaded(true))
  }, [])
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const due = notes.filter(n => Date.parse(n.reviewAt) <= Date.now())
  const shown = (view === 'review' ? due : notes).filter(n => matches(n, query))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  function canLeave() {
    return !dirty || window.confirm('Discard unsaved changes?')
  }
  function open(note: Note) {
    if (!canLeave()) return
    setDraft({ ...note }); setTagText(note.tags.join(', ')); setDirty(false)
    setConfirmDelete(false); setMessage('')
  }
  function create() { open(newNote()) }
  function change<K extends keyof Note>(key: K, value: Note[K]) {
    setDraft(d => d ? { ...d, [key]: value } : d); setDirty(true)
  }
  function attach(file?: File) {
    if (!file || !draft) return
    if (!imageTypes.includes(file.type) || file.size > 10 * 1024 * 1024) {
      setMessage('Choose a PNG, JPEG or WebP image up to 10 MB.'); return
    }
    change('image', file); setMessage('Image attached.')
  }
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      if (!draft) return
      const file = Array.from(e.clipboardData?.files ?? []).find(f => imageTypes.includes(f.type))
      if (file) { e.preventDefault(); attach(file) }
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  })
  async function perform(action: () => Promise<void>) {
    setBusy(true); setMessage('')
    try { await action() } catch (e) { setMessage(e instanceof Error ? e.message : 'Operation failed.') }
    finally { setBusy(false) }
  }
  function save(e: FormEvent) {
    e.preventDefault()
    if (!draft || !draft.title.trim() || !draft.insight.trim()) return
    const note = { ...draft, title: draft.title.trim(), insight: draft.insight.trim(),
      tags: [...new Set(tagText.split(',').map(t => t.trim().replace(/^#/, '')).filter(Boolean))],
      updatedAt: new Date().toISOString() }
    void perform(async () => {
      await saveNote(note)
      setNotes(old => [note, ...old.filter(n => n.id !== note.id)])
      setDraft(note); setDirty(false); setMessage('Note saved locally.')
    })
  }
  function remove() {
    if (!draft) return
    void perform(async () => {
      await deleteNote(draft.id)
      setNotes(old => old.filter(n => n.id !== draft.id))
      setDraft(null); setDirty(false); setConfirmDelete(false); setMessage('Note deleted.')
    })
  }
  function review(days: number) {
    if (!draft || dirty) { setMessage('Save your changes before scheduling review.'); return }
    const note = { ...draft, reviewAt: new Date(Date.now() + days * DAY).toISOString() }
    void perform(async () => {
      await saveNote(note); setNotes(old => old.map(n => n.id === note.id ? note : n))
      setDraft(note); setMessage('Review scheduled.')
    })
  }
  async function readImport(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; e.target.value = ''
    if (!file) return
    try {
      if (file.size > 100 * 1024 * 1024) throw new Error('Backup exceeds 100 MB.')
      setPendingImport(parseBackup(JSON.parse(await file.text()))); setMessage('')
    } catch (err) { setMessage(err instanceof Error ? err.message : 'Invalid backup.') }
  }
  function doImport() {
    if (!pendingImport || !canLeave()) return
    void perform(async () => {
      await importNotes(pendingImport)
      setNotes(await listNotes()); setDraft(null); setDirty(false); setPendingImport(null)
      setMessage('Backup imported. Matching note IDs were replaced.')
    })
  }
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><span className="mark" aria-hidden="true">◈</span><div>Visual Memory<small>LEARNING WORKSPACE</small></div></div>
        <button className="new" onClick={create}>＋ New note</button>
        <div className="section-label">WORKSPACE</div>
        <nav aria-label="Workspace">
          <button className={view === 'library' ? 'nav active' : 'nav'} onClick={() => { setView('library'); setQuery('') }}><span>▤</span> Library <b>{notes.length}</b></button>
          <button className={view === 'review' ? 'nav active' : 'nav'} onClick={() => { setView('review'); setQuery('') }}><span>◷</span> Review queue <b>{due.length}</b></button>
        </nav>
        <div className="sidebar-bottom">
          <div className="section-label">YOUR DATA</div>
          <button className="utility" disabled={busy || !notes.length} onClick={() => void perform(() => exportBackup(notes))}>↓ Backup JSON</button>
          <button className="utility" disabled={busy || !notes.length} onClick={() => void perform(() => exportMarkdown(notes))}>↓ Export Markdown</button>
          <button className="utility" disabled={busy} onClick={() => importRef.current?.click()}>↑ Import backup</button>
          <input hidden ref={importRef} type="file" accept=".json,application/json" onChange={e => void readImport(e)} />
          <p className="local"><i /> Stored on this device</p>
        </div>
      </aside>
      <main>
        <header className="top"><div className="eyebrow">PERSONAL KNOWLEDGE BASE</div><h1>{view === 'library' ? 'Memory library' : 'Review queue'}</h1>
          <p>{view === 'library' ? 'Collect visual references and turn them into lasting notes.' : 'Revisit the notes that are ready for another look.'}</p></header>
        {message && <div className="notice" role="status">{message}<button aria-label="Dismiss message" onClick={() => setMessage('')}>×</button></div>}
        {pendingImport && <div className="notice">Import {pendingImport.length} notes? Matching IDs will be replaced.
          <button onClick={doImport} disabled={busy}>Import</button><button onClick={() => setPendingImport(null)}>Cancel</button></div>}
        <div className="workspace">
          <section className="list-panel" aria-label="Notes">
            <input className="search" placeholder="Search notes or tags…" aria-label="Search notes or tags" value={query} onChange={e => setQuery(e.target.value)} />
            <div className="list-heading">{shown.length} {shown.length === 1 ? 'NOTE' : 'NOTES'}</div>
            {!loaded && <p className="muted">Loading…</p>}
            {loaded && !shown.length && <p className="muted">{query ? 'No matching notes.' : view === 'review' ? 'Nothing due for review.' : 'Your library is empty.'}</p>}
            {shown.map(n => <button key={n.id} className={'note-item' + (draft?.id === n.id ? ' selected' : '')} onClick={() => open(n)}>
              <strong>{n.title}</strong><span>{n.insight.slice(0, 95)}</span><small>{new Date(n.updatedAt).toLocaleDateString()}</small>
            </button>)}
          </section>
          <section className="editor" aria-label="Note editor">
            {!draft ? <div className="empty"><div className="empty-icon">◈</div><h2>Capture an idea</h2>
              <p>Add a screenshot or image, explain the concept, and save it for review.</p>
              <button className="primary" onClick={create}>Create your first note</button></div> :
              <form onSubmit={save}>
                <div className="editor-head"><div className="eyebrow">{notes.some(n => n.id === draft.id) ? 'EDIT NOTE' : 'NEW NOTE'}</div>
                  {dirty && <span className="badge">Unsaved</span>}</div>
                <label>Title<input required maxLength={160} value={draft.title} onChange={e => change('title', e.target.value)} placeholder="What did you learn?" /></label>
                <label>Key insight<textarea required rows={4} value={draft.insight} onChange={e => change('insight', e.target.value)} placeholder="Explain the idea in your own words…" /></label>
                <div className="field-label">Visual reference <span>Optional</span></div>
                {draft.image && <Picture blob={draft.image} />}
                <div className="image-actions"><button type="button" className="secondary" onClick={() => imageRef.current?.click()}>＋ Attach image</button>
                  {draft.image && <button type="button" className="secondary" onClick={() => change('image', undefined)}>Remove</button>}
                  <span>or paste an image</span></div>
                <input hidden ref={imageRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={e => { attach(e.target.files?.[0]); e.target.value = '' }} />
                <label>Context<textarea rows={3} value={draft.context} onChange={e => change('context', e.target.value)} placeholder="Why does it matter? Add examples or questions." /></label>
                <label>Source<input value={draft.source} onChange={e => change('source', e.target.value)} placeholder="Link, book or lecture reference" /></label>
                <label>Tags<input value={tagText} onChange={e => { setTagText(e.target.value); setDirty(true) }} placeholder="e.g. learning, databases" /><small>Separate tags with commas.</small></label>
                <div className="actions"><button className="primary" type="submit" disabled={busy}>Save note</button>
                  {notes.some(n => n.id === draft.id) && <button className="danger" type="button" onClick={() => setConfirmDelete(true)}>Delete</button>}</div>
                {confirmDelete && <div className="notice">Delete this note permanently? <button type="button" onClick={remove} disabled={busy}>Delete</button>
                  <button type="button" onClick={() => setConfirmDelete(false)}>Cancel</button></div>}
                {notes.some(n => n.id === draft.id) && <div className="review-actions"><div className="field-label">Schedule next review</div>
                  {[1, 3, 7, 14].map(d => <button type="button" key={d} disabled={busy || dirty} onClick={() => review(d)}>{d}d</button>)}</div>}
              </form>}
          </section>
        </div>
      </main>
    </div>
  )
}

export default App
