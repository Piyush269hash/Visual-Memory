import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { extractAnswer, makeNotebook, retrieve } from './notebook'
import type { Citation, Exchange, Notebook, Source } from './notebook'
import { eraseNotebook, loadNotebooks, putNotebook } from './notebookStore'
import { readSource, textSource } from './ingest'
import { download } from './export'
import './Notebook.css'

type Modal = 'source' | 'notebook' | 'citation' | 'delete-book' | null

function App() {
  const [books, setBooks] = useState<Notebook[]>([])
  const [active, setActive] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [modal, setModal] = useState<Modal>(null)
  const [citation, setCitation] = useState<Citation | null>(null)
  const [name, setName] = useState('')
  const [sourceText, setSourceText] = useState('')
  const [question, setQuestion] = useState('')
  const [model, setModel] = useState('')
  const [useAI, setUseAI] = useState(false)
  const book = books.find(b => b.id === active)

  useEffect(() => {
    loadNotebooks().then(b => { setBooks(b); setActive(b[0]?.id ?? '') })
      .catch(() => setError('Could not open browser storage.')).finally(() => setLoaded(true))
    fetch('/api/model').then(r => r.json()).then(d => {
      if (d.configured && typeof d.model === 'string') { setModel(d.model); setUseAI(true) }
    }).catch(() => {})
  }, [])
  useEffect(() => {
    if (!modal) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setModal(null) }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [modal])

  async function task(fn: () => Promise<void>) {
    setBusy(true); setError('')
    try { await fn() } catch (e) { setError(e instanceof Error ? e.message : 'Operation failed.') }
    finally { setBusy(false) }
  }
  async function persist(next: Notebook) {
    const updated = { ...next, updatedAt: new Date().toISOString() }
    await putNotebook(updated)
    setBooks(old => [updated, ...old.filter(b => b.id !== updated.id)])
  }
  function openModal(m: Modal) { setName(''); setSourceText(''); setError(''); setModal(m) }
  function createBook(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    void task(async () => {
      const next = makeNotebook(name)
      await persist(next); setActive(next.id); setModal(null)
    })
  }
  function addText(e: FormEvent) {
    e.preventDefault()
    if (!book || !name.trim() || !sourceText.trim()) return
    void task(async () => {
      await persist({ ...book, sources: [...book.sources, textSource(name, sourceText)] })
      setModal(null)
    })
  }
  function upload(files: FileList | null) {
    if (!book || !files?.length) return
    const list = Array.from(files)
    void task(async () => {
      const added: Source[] = []
      for (const file of list) added.push(await readSource(file))
      await persist({ ...book, sources: [...book.sources, ...added] })
    })
  }
  function toggleSource(id: string) {
    if (book) void task(() => persist({ ...book, sources: book.sources.map(s => s.id === id ? { ...s, enabled: !s.enabled } : s) }))
  }
  function removeSource(id: string) {
    if (book && window.confirm('Remove this source from the notebook?')) {
      void task(() => persist({ ...book, sources: book.sources.filter(s => s.id !== id) }))
    }
  }
  function ask(value: string, replaceId?: string) {
    if (!book || !value.trim() || busy) return
    const q = value.trim()
      const citations = retrieve(book.sources, q, 8)
    void task(async () => {
      let answer = extractAnswer(citations)
      let mode: Exchange['mode'] = 'extractive'
      if (useAI && model && citations.length) {
        const response = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question: q, passages: citations.map(c => c.text) }) })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error ?? 'Local AI failed.')
        answer = data.answer; mode = 'local-ai'
      }
        const exchange: Exchange = { id: replaceId ?? crypto.randomUUID(), question: q, answer, citations, mode }
        const chat = replaceId ? book.chat.map(x => x.id === replaceId ? exchange : x) : [...book.chat, exchange]
        await persist({ ...book, chat })
        if (!replaceId) setQuestion('')
    })
  }
  function saveAnswer(exchange: Exchange) {
    if (!book) return
    void task(() => persist({ ...book, notes: [...book.notes, { id: crypto.randomUUID(),
      title: exchange.question, body: exchange.answer, citations: exchange.citations }] }))
  }
  function exportBook() {
    if (!book) return
    const content = '# ' + book.title + '\n\n' + book.notes.map(n => '## ' + n.title + '\n\n' + n.body +
      '\n\n' + n.citations.map((c, i) => '[' + (i + 1) + '] ' + c.name + ', page ' + c.page).join('\n')).join('\n\n')
    download(new Blob([content], { type: 'text/markdown' }), 'notebook-notes.md')
  }
  function showCitation(c: Citation) { setCitation(c); setModal('citation') }

  return <div className="nb">
    <header className="nb-bar">
      <div className="nb-brand"><span className="nb-logo">◈</span><div>Visual Memory<small>Source notebook</small></div></div>
      <div className="nb-switch">
        <select aria-label="Select notebook" value={active} disabled={busy || !books.length} onChange={e => { setActive(e.target.value); setQuestion(''); setError('') }}>
          {!books.length && <option value="">No notebooks</option>}
          {books.map(b => <option value={b.id} key={b.id}>{b.title}</option>)}
        </select>
        <button onClick={() => openModal('notebook')} disabled={busy}>＋ Notebook</button>
      </div>
    </header>
    {error && <div className="nb-error" role="alert">{error}<button onClick={() => setError('')}>×</button></div>}
    {!loaded ? <p className="nb-loading">Loading notebooks…</p> : !book ?
      <div className="nb-welcome"><span className="nb-logo">◈</span><h1>Your source workspace</h1>
        <p>Create a notebook, add documents, and ask questions with citations.</p>
        <button className="nb-primary" onClick={() => openModal('notebook')}>Create notebook</button></div> :
      <div className="nb-grid">
        <aside className="nb-sources">
          <div className="nb-heading"><div><div className="nb-kicker">NOTEBOOK</div><h2>Sources</h2></div><span className="nb-count">{book.sources.length}</span></div>
          <div className="nb-upload">
            <label className="nb-primary">↑ Add files<input type="file" multiple accept=".pdf,.txt,.md,.markdown,.csv" disabled={busy}
              onChange={e => { upload(e.target.files); e.target.value = '' }} /></label>
            <button disabled={busy} onClick={() => openModal('source')}>Paste text</button>
          </div>
          <p className="nb-hint">PDF, TXT, Markdown or CSV · 20 MB max</p>
          {book.sources.map(s => <div className="nb-source" key={s.id}>
            <input type="checkbox" aria-label={'Include ' + s.name} checked={s.enabled} disabled={busy} onChange={() => toggleSource(s.id)} />
            <div><strong>{s.name}</strong><small>{s.kind} · {s.passages.length} passages</small></div>
            <button aria-label={'Remove ' + s.name} disabled={busy} onClick={() => removeSource(s.id)}>×</button>
          </div>)}
          {!book.sources.length && <div className="nb-empty">Add a document or paste text to begin. Selected sources will be used in chat.</div>}
          <button className="nb-subtle" onClick={() => openModal('delete-book')} disabled={busy}>Delete notebook</button>
        </aside>
        <main className="nb-chat">
          <div className="nb-chat-head"><div><div className="nb-kicker">SOURCE-GROUNDED CHAT</div><h1>{book.title}</h1></div>
            <span className="nb-status">{useAI && model ? 'Local AI' : 'Passage search'}</span></div>
          {model && <label className="nb-ai"><input type="checkbox" checked={useAI} onChange={e => setUseAI(e.target.checked)} /> Generate with {model}</label>}
          <div className="nb-conversation">
            {!book.chat.length && <div className="nb-intro"><span className="nb-logo">◈</span><h2>Explore your sources</h2>
              <p>Ask a question about the selected documents. Open citations to inspect the supporting passages.</p>
              <div className="nb-suggestions">{['Summarize the main points', 'What are the key ideas?', 'What evidence is provided?'].map(q =>
                <button key={q} disabled={!book.sources.some(s => s.enabled) || busy} onClick={() => setQuestion(q)}>{q} ↗</button>)}</div></div>}
            {book.chat.map(x => <article className="nb-exchange" key={x.id}>
              <div className="nb-question">{x.question}</div>
              <div className="nb-answer"><div className="nb-kicker">{x.mode === 'local-ai' ? 'LOCAL AI ANSWER' : 'MATCHING PASSAGES'}</div>
                <p>{x.answer}</p>
                <div className="nb-cites">{x.citations.map((c, i) => <button key={c.passageId} onClick={() => showCitation(c)}>[{i + 1}] {c.name} · p.{c.page}</button>)}</div>
                <button className="nb-subtle" disabled={busy} onClick={() => saveAnswer(x)}>＋ Save to notes</button>
                {model && useAI && <button className="nb-subtle" disabled={busy} onClick={() => ask(x.question, x.id)}>Regenerate answer</button>}
              </div>
            </article>)}
          </div>
          <form className="nb-ask" onSubmit={e => { e.preventDefault(); ask(question) }}>
            <textarea aria-label="Question" placeholder="Ask a question about your sources…" value={question} maxLength={2000}
              onChange={e => setQuestion(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(question) } }} />
            <div><small>{book.sources.filter(s => s.enabled).length} sources selected · Shift + Enter for a new line</small>
              <button className="nb-primary" disabled={busy || !question.trim() || !book.sources.some(s => s.enabled)}>{busy ? 'Working…' : 'Ask →'}</button></div>
          </form>
        </main>
        <aside className="nb-notes">
          <div className="nb-heading"><div><div className="nb-kicker">STUDIO</div><h2>Saved notes</h2></div><span className="nb-count">{book.notes.length}</span></div>
          {!book.notes.length && <div className="nb-empty">Save answers from chat to collect them here.</div>}
          {book.notes.map(n => <div className="nb-saved" key={n.id}><strong>{n.title}</strong><p>{n.body.slice(0, 180)}{n.body.length > 180 ? '…' : ''}</p>
            <div className="nb-cites">{n.citations.map((c, i) => <button key={c.passageId} onClick={() => showCitation(c)}>[{i + 1}]</button>)}</div>
            <button className="nb-subtle" disabled={busy} onClick={() => void task(() => persist({ ...book, notes: book.notes.filter(v => v.id !== n.id) }))}>Remove</button></div>)}
          <button disabled={!book.notes.length} onClick={exportBook}>↓ Export notes</button>
          <a className="nb-subtle" href="/legacy.html">Previous visual notes</a>
        </aside>
      </div>}
    {modal && <div className="nb-overlay"><section className="nb-dialog" role="dialog" aria-modal="true" aria-label={modal}>
      <button className="nb-close" onClick={() => setModal(null)} aria-label="Close">×</button>
      {modal === 'notebook' && <form onSubmit={createBook}><h2>Create notebook</h2><label>Notebook name<input autoFocus required maxLength={120} value={name} onChange={e => setName(e.target.value)} /></label>
        <button className="nb-primary" disabled={busy}>Create</button></form>}
      {modal === 'source' && <form onSubmit={addText}><h2>Add text source</h2><label>Source title<input autoFocus required maxLength={160} value={name} onChange={e => setName(e.target.value)} /></label>
        <label>Source text<textarea required rows={10} maxLength={2000000} value={sourceText} onChange={e => setSourceText(e.target.value)} /></label>
        <button className="nb-primary" disabled={busy}>Add source</button></form>}
      {modal === 'citation' && citation && <><div className="nb-kicker">SOURCE PASSAGE</div><h2>{citation.name}</h2>
        <p className="nb-hint">Page {citation.page}</p><blockquote>{citation.text}</blockquote></>}
      {modal === 'delete-book' && book && <><h2>Delete notebook?</h2><p>This permanently removes its sources, chat and saved notes from this browser.</p>
        <button className="nb-danger" disabled={busy} onClick={() => void task(async () => {
          await eraseNotebook(book.id); const remaining = books.filter(b => b.id !== book.id)
          setBooks(remaining); setActive(remaining[0]?.id ?? ''); setModal(null)
        })}>Delete notebook</button></>}
    </section></div>}
  </div>
}

export default App
