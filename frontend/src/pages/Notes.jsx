import { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  NotebookPen, FileText, Upload as UploadIcon, RefreshCw, AlertCircle, Download, Copy, Check, Globe, X,
  FileType2, Sparkles, Printer,
} from 'lucide-react'
import { api, errMsg, DOC_EXTS, extOf } from '../utils/api'

const LANGS = [
  { value: 'english', label: '🇬🇧 English' },
  { value: 'hindi',   label: '🇮🇳 Hindi' },
  { value: 'telugu',  label: '🏳️ Telugu' },
]
const STYLES = [
  { id: 'auto',     label: 'Auto',       desc: 'Picks the best style' },
  { id: 'concise',  label: 'Concise',    desc: 'Short bullet points' },
  { id: 'detailed', label: 'Detailed',   desc: 'Full explanations + tables' },
  { id: 'exam',     label: 'Exam focus', desc: 'Definitions, tips, ⭐ key lines' },
  { id: 'paper',    label: 'Question paper', desc: 'Answer notes for each question' },
]

const download = (blob, name) => {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url)
}

export default function Notes() {
  const [source, setSource]   = useState('documents')       // documents | file
  const [docs, setDocs]       = useState([])
  const [selDocs, setSelDocs] = useState([])
  const [file, setFile]       = useState(null)
  const [style, setStyle]     = useState('auto')
  const [language, setLang]   = useState('english')
  const [topic, setTopic]     = useState('')
  const [revision, setRevision] = useState(true)

  const [busy, setBusy]       = useState(false)
  const [phase, setPhase]     = useState('')
  const [error, setError]     = useState('')
  const [info, setInfo]       = useState('')
  const [title, setTitle]     = useState('')
  const [notes, setNotes]     = useState('')
  const [copied, setCopied]   = useState(false)
  const [dragging, setDragging] = useState(false)
  const input = useRef()
  const resultRef = useRef()

  useEffect(() => { (async () => { try { const r = await api.documents(); setDocs(r.data.documents) } catch {} })() }, [])

  const pickFile = (list) => {
    const f = Array.from(list || [])[0]
    if (!f) return
    if (!DOC_EXTS.includes(extOf(f.name))) { setError('Unsupported file. Use PDF, Word (.docx), PowerPoint, TXT, MD or an image.'); return }
    setError(''); setFile(f)
  }
  const toggleDoc = (n) => setSelDocs((p) => (p.includes(n) ? p.filter((d) => d !== n) : [...p, n]))

  const generate = async () => {
    setError(''); setInfo(''); setNotes('')
    if (source === 'file' && !file) { setError('Choose a file first.'); return }
    if (source === 'documents' && !docs.length) { setError('No documents uploaded yet.'); return }

    setBusy(true)
    let parts = []
    let docTitle = ''
    try {
      setPhase('Reading your document…')
      const prep = (await api.notesPrepare({ source, docIds: selDocs, file: source === 'file' ? file : null })).data
      docTitle = prep.title; setTitle(prep.title)
      const useStyle = style === 'auto' ? (prep.is_question_paper ? 'paper' : 'detailed') : style
      const total = prep.segments.length
      const notes_ = []
      if (style === 'auto' && prep.is_question_paper) setInfo('This looks like a question paper — making answer notes for each question.')
      if (prep.truncated) setInfo((i) => (i ? i + ' ' : '') + 'The document is very long, so evenly spaced sections were used.')

      for (let i = 0; i < total; i++) {
        setPhase(total > 1 ? `Writing notes — section ${i + 1} of ${total}…` : 'Writing notes…')
        const r = await api.notesSection({
          text: prep.segments[i], style: useStyle, language, index: i + 1, total, title: prep.title, topic, mode: 'notes',
        })
        notes_.push(r.data.notes)
        parts = [...notes_]
        setNotes(`# ${docTitle}\n\n` + parts.join('\n\n'))
      }

      if (revision) {
        setPhase('Adding quick-revision sheet…')
        try {
          const r = await api.notesSection({ text: parts.join('\n\n'), style: useStyle, language, mode: 'revision' })
          parts = [...parts, '---', r.data.notes]
          setNotes(`# ${docTitle}\n\n` + parts.join('\n\n'))
        } catch { /* the notes themselves are fine without it */ }
      }
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100)
    } catch (e) {
      const msg = e.isAxiosError ? errMsg(e) : e.message
      setError(parts.length ? `${msg} (showing the notes finished so far)` : msg)
    } finally {
      setBusy(false); setPhase('')
    }
  }

  const copy = async () => { try { await navigator.clipboard.writeText(notes); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch {} }
  const saveMd = () => download(new Blob([notes], { type: 'text/markdown' }), `${title || 'notes'}.md`)
  const saveDocx = async () => {
    try {
      const r = await api.notesDocx(title || 'Study Notes', notes.replace(/^# .*\n+/, ''))
      download(r.data, `${title || 'notes'}.docx`)
    } catch (e) { setError(errMsg(e, 'Could not create the Word file.')) }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-display font-bold text-stone-100">Notes Maker</h1>
        <p className="text-stone-500 mt-1 text-sm">
          Turn any PDF, Word file, slides, image or question paper into clean, organised study notes.
        </p>
      </div>

      <div className="glass-card rounded-2xl p-5 space-y-5">
        {/* source */}
        <div className="space-y-3">
          <div className="text-xs font-semibold text-stone-500 uppercase tracking-wider">1 · Choose the material</div>
          <div className="grid grid-cols-2 gap-2">
            {[{ id: 'documents', label: 'From my uploaded documents', icon: FileText }, { id: 'file', label: 'Upload a file now', icon: UploadIcon }].map(({ id, label, icon: Icon }) => (
              <button key={id} onClick={() => { setSource(id); setError('') }}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border text-sm transition-all ${
                  source === id ? 'bg-orange-700/30 border-orange-600/60 text-orange-200' : 'border-orange-900/30 text-stone-500 hover:border-orange-800/50'}`}>
                <Icon size={15} /> {label}
              </button>
            ))}
          </div>

          {source === 'documents' && (docs.length === 0 ? (
            <div className="p-4 rounded-xl bg-orange-900/10 border border-orange-800/20 text-sm text-stone-400">
              No documents yet. <Link to="/upload" className="text-orange-400 underline">Upload some</Link>, or switch to “Upload a file now”.
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-stone-500">{selDocs.length === 0 ? 'Using all uploaded documents. Tap to choose specific ones:' : `Using ${selDocs.length} selected document(s):`}</p>
              <div className="flex flex-wrap gap-2">
                {docs.map((d) => (
                  <button key={d} onClick={() => toggleDoc(d)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs transition-all max-w-full ${
                      selDocs.includes(d) ? 'bg-orange-700/30 border-orange-600/60 text-orange-200' : 'border-orange-900/30 text-stone-400 hover:border-orange-800/50'}`}>
                    <FileText size={12} className="flex-shrink-0" /> <span className="truncate">{d}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}

          {source === 'file' && (
            <div
              onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); pickFile(e.dataTransfer.files) }}
              onClick={() => input.current.click()}
              className={`rounded-xl border-2 border-dashed p-7 text-center cursor-pointer transition-all ${
                dragging ? 'border-orange-500/70 bg-orange-900/10' : 'border-orange-900/40 hover:border-orange-700/60'}`}>
              <input ref={input} type="file" className="hidden" accept={DOC_EXTS.join(',')}
                onChange={(e) => { pickFile(e.target.files); e.target.value = '' }} />
              {file ? (
                <div className="flex items-center justify-center gap-2 text-sm text-stone-200">
                  <FileType2 size={18} className="text-orange-400" /> <span className="truncate max-w-xs">{file.name}</span>
                  <button onClick={(e) => { e.stopPropagation(); setFile(null) }} aria-label="remove file"
                    className="text-stone-500 hover:text-red-400"><X size={15} /></button>
                </div>
              ) : (
                <>
                  <UploadIcon size={24} className="mx-auto text-orange-700 mb-2" />
                  <p className="text-sm text-stone-300">Drop a file or click to browse</p>
                  <p className="text-xs text-stone-600 mt-1">PDF · Word · PowerPoint · TXT · Image · Question paper</p>
                  <p className="text-xs text-stone-700 mt-0.5">This file is used only for the notes — it is not added to your documents.</p>
                </>
              )}
            </div>
          )}
        </div>

        {/* style */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-stone-500 uppercase tracking-wider">2 · Notes style</div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {STYLES.map((s) => (
              <button key={s.id} onClick={() => setStyle(s.id)}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  style === s.id ? 'bg-orange-700/30 border-orange-600/60' : 'border-orange-900/30 hover:border-orange-800/50'}`}>
                <div className={`text-sm font-medium ${style === s.id ? 'text-orange-200' : 'text-stone-300'}`}>{s.label}</div>
                <div className="text-[11px] text-stone-600 leading-tight mt-0.5">{s.desc}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs text-stone-500 flex items-center gap-1"><Globe size={11} /> Language</label>
            <div className="grid grid-cols-3 gap-1.5">
              {LANGS.map((l) => (
                <button key={l.value} onClick={() => setLang(l.value)}
                  className={`py-2 rounded-lg text-xs border transition-all ${
                    language === l.value ? 'bg-orange-700/30 border-orange-600/60 text-orange-200' : 'border-orange-900/30 text-stone-500 hover:border-orange-800/50'}`}>{l.label}</button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs text-stone-500">Only this topic (optional)</label>
            <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Chapter 3, Deadlocks…"
              className="w-full bg-black/30 border border-orange-900/30 rounded-lg px-3 py-2 text-sm text-stone-200 outline-none focus:border-orange-700/60 placeholder-stone-700" />
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm text-stone-400 cursor-pointer select-none">
          <input type="checkbox" checked={revision} onChange={(e) => setRevision(e.target.checked)} className="accent-orange-600 w-4 h-4" />
          <Sparkles size={13} className="text-orange-500" /> Add a quick-revision sheet at the end
        </label>

        {error && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-red-900/20 border border-red-800/40 text-red-400 text-sm">
            <AlertCircle size={15} className="mt-0.5 flex-shrink-0" /> <span>{error}</span>
          </div>
        )}

        <button onClick={generate} disabled={busy}
          className="w-full btn-primary py-3 rounded-xl text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-60">
          {busy ? <><RefreshCw size={16} className="animate-spin" /> {phase || 'Working…'}</> : <><NotebookPen size={16} /> Generate notes</>}
        </button>
        {busy && <p className="text-xs text-stone-600 text-center">Long documents are done section by section — notes appear below as each part finishes.</p>}
      </div>

      {info && <div className="p-3 rounded-xl bg-orange-900/10 border border-orange-800/20 text-xs text-orange-300">ℹ️ {info}</div>}

      {notes && (
        <div ref={resultRef} className="space-y-3 scroll-mt-24">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display font-semibold text-stone-100 flex-1 min-w-0 truncate">Your notes</h2>
            <button onClick={copy} className="btn-secondary px-3 py-2 rounded-xl text-xs text-stone-400 flex items-center gap-1.5">
              {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />} Copy
            </button>
            <button onClick={saveMd} className="btn-secondary px-3 py-2 rounded-xl text-xs text-stone-400 flex items-center gap-1.5"><Download size={13} /> .md</button>
            <button onClick={saveDocx} disabled={busy} className="btn-secondary px-3 py-2 rounded-xl text-xs text-orange-300 flex items-center gap-1.5"><Download size={13} /> Word</button>
            <button onClick={() => window.print()} className="btn-secondary px-3 py-2 rounded-xl text-xs text-stone-400 flex items-center gap-1.5"><Printer size={13} /> Print / PDF</button>
          </div>
          <div className="glass-card rounded-2xl p-6 md-notes">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{ table: ({ node, ...p }) => <div className="table-wrap"><table {...p} /></div> }}>
              {notes}
            </ReactMarkdown>
          </div>
        </div>
      )}
    </div>
  )
}
