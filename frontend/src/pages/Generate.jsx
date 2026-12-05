import { useState, useEffect, useRef, useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  Wand2, FileText, Image as ImageIcon, ClipboardPaste, Plus, Minus, RefreshCw, AlertCircle, Download,
  ChevronDown, CheckCircle, XCircle, Eye, EyeOff, Copy, Check, ListChecks, TextCursorInput, AlignLeft, ScrollText,
  Trash2, X, Globe, Sparkles, ArrowLeftRight,
} from 'lucide-react'
import { api, errMsg, IMAGE_EXTS, extOf } from '../utils/api'

/* ───────────── config ───────────── */
const LANGS = [
  { value: 'english', label: '🇬🇧 English' },
  { value: 'hindi',   label: '🇮🇳 Hindi' },
  { value: 'telugu',  label: '🏳️ Telugu' },
]
const DIFFS = [
  { value: 'mixed',  label: 'Mixed' },
  { value: 'easy',   label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard',   label: 'Hard' },
]
const KINDS = [
  { id: 'mcq',   label: 'Multiple choice',   short: 'MCQ',        icon: ListChecks,      desc: '4 options, 1 correct' },
  { id: 'fill',  label: 'Fill in the blank', short: 'Fill blank', icon: TextCursorInput, desc: 'Complete the sentence' },
  { id: 'match', label: 'Match the following', short: 'Match',   icon: ArrowLeftRight,  desc: 'Pair Column A with Column B' },
  { id: 'short', label: 'Short answer',      short: 'Short',      icon: AlignLeft,       desc: '2-4 sentence answers' },
  { id: 'long',  label: 'Long answer',       short: 'Long',       icon: ScrollText,      desc: 'Essay-style, with key points' },
]
const SOURCES = [
  { id: 'documents', label: 'My documents', icon: FileText },
  { id: 'image',     label: 'Image',        icon: ImageIcon },
  { id: 'text',      label: 'Paste text',   icon: ClipboardPaste },
]
const emptyResults = () => Object.fromEntries(KINDS.map((k) => [k.id, []]))
const LETTERS = 'ABCDEF'
const DIFF_DOT = { easy: 'bg-emerald-400', medium: 'bg-amber-400', hard: 'bg-red-400' }

const norm = (s) => (s || '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim()

/* ───────────── small pieces ───────────── */
function Meta({ q }) {
  return (
    <div className="flex flex-wrap items-center gap-2 mb-2 text-xs">
      {q.difficulty && (
        <span className="flex items-center gap-1 text-stone-500">
          <span className={`w-1.5 h-1.5 rounded-full ${DIFF_DOT[q.difficulty] || 'bg-amber-400'}`} />
          {q.difficulty}
        </span>
      )}
      {q.marks ? <span className="px-2 py-0.5 rounded-full bg-orange-900/20 border border-orange-800/30 text-orange-400">{q.marks} marks</span> : null}
      {q.topic ? <span className="text-stone-600 truncate max-w-[14rem]">{q.topic}</span> : null}
    </div>
  )
}

function Num({ n }) {
  return (
    <div className="w-8 h-8 rounded-lg bg-orange-900/40 border border-orange-700/40 flex items-center justify-center flex-shrink-0 mt-0.5">
      <span className="text-xs font-bold text-orange-300">{n}</span>
    </div>
  )
}

function MCQCard({ q, n, revealAll }) {
  const [sel, setSel] = useState(null)
  const shown = revealAll || sel !== null
  return (
    <div className="sheen-card rounded-2xl p-5">
      <div className="flex gap-4">
        <Num n={n} />
        <div className="flex-1 min-w-0">
          <Meta q={q} />
          <p className="text-sm font-medium text-stone-100 leading-relaxed mb-3">{q.question}</p>
          <div className="space-y-2">
            {q.options.map((opt, i) => {
              let cls = 'border-orange-900/30 text-stone-400 hover:border-orange-700/50 hover:bg-orange-900/10'
              if (shown) {
                if (i === q.correct) cls = 'border-orange-500/60 bg-orange-900/20 text-orange-200'
                else if (i === sel) cls = 'border-red-600/50 bg-red-900/20 text-red-300'
                else cls = 'border-orange-900/20 text-stone-600 opacity-50'
              }
              return (
                <button key={i} onClick={() => sel === null && setSel(i)}
                  className={`w-full text-left flex items-center gap-3 px-3.5 py-2.5 rounded-xl border transition-all ${cls}`}>
                  <span className="w-6 h-6 rounded-lg bg-black/30 flex items-center justify-center text-xs font-bold flex-shrink-0">{'ABCD'[i]}</span>
                  <span className="text-sm flex-1">{opt}</span>
                  {shown && i === q.correct && <CheckCircle size={15} className="text-orange-400 flex-shrink-0" />}
                  {shown && i === sel && i !== q.correct && <XCircle size={15} className="text-red-400 flex-shrink-0" />}
                </button>
              )
            })}
          </div>
          {shown && q.explanation && (
            <p className="mt-3 text-xs text-stone-400 p-3 rounded-xl bg-orange-900/10 border border-orange-800/20">
              <span className="text-orange-400 font-medium">Explanation: </span>{q.explanation}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

function FillCard({ q, n, revealAll }) {
  const [val, setVal] = useState('')
  const [checked, setChecked] = useState(false)
  const [reveal, setReveal] = useState(false)
  const correct = norm(val) !== '' && norm(val) === norm(q.answer)
  const show = revealAll || reveal
  const parts = q.question.split('_____')
  return (
    <div className="sheen-card rounded-2xl p-5">
      <div className="flex gap-4">
        <Num n={n} />
        <div className="flex-1 min-w-0">
          <Meta q={q} />
          <p className="text-sm font-medium text-stone-100 leading-loose mb-3">
            {parts.map((p, i) => (
              <span key={i}>
                {p}
                {i < parts.length - 1 && (
                  <span className={`inline-block min-w-[5rem] mx-1 px-2 border-b-2 text-center ${
                    show ? 'border-orange-400 text-orange-300' : 'border-stone-600 text-transparent'}`}>
                    {show ? q.answer : '\u00a0'}
                  </span>
                )}
              </span>
            ))}
          </p>
          <div className="flex flex-wrap gap-2">
            <input value={val} onChange={(e) => { setVal(e.target.value); setChecked(false) }}
              onKeyDown={(e) => e.key === 'Enter' && setChecked(true)}
              placeholder="Type your answer…"
              className="flex-1 min-w-[10rem] bg-black/30 border border-orange-900/30 rounded-xl px-3 py-2 text-sm text-stone-200 outline-none focus:border-orange-700/60 placeholder-stone-700" />
            <button onClick={() => setChecked(true)} className="btn-secondary px-3 py-2 rounded-xl text-xs text-orange-300">Check</button>
            <button onClick={() => setReveal(!reveal)} className="btn-secondary px-3 py-2 rounded-xl text-xs text-stone-400">
              {reveal ? 'Hide' : 'Show answer'}
            </button>
          </div>
          {checked && val.trim() && (
            <p className={`mt-2 text-xs flex items-center gap-1.5 ${correct ? 'text-emerald-400' : 'text-red-400'}`}>
              {correct ? <><CheckCircle size={13} /> Correct!</> : <><XCircle size={13} /> Not quite — try again or tap “Show answer”.</>}
            </p>
          )}
          {show && q.explanation && <p className="mt-2 text-xs text-stone-500">{q.explanation}</p>}
        </div>
      </div>
    </div>
  )
}

function MatchCard({ q, n, revealAll }) {
  const [ans, setAns] = useState(() => Array(q.left.length).fill(''))
  const [checked, setChecked] = useState(false)
  const [reveal, setReveal] = useState(false)
  const show = revealAll || reveal
  const right = (i) => ans[i] !== '' && Number(ans[i]) === q.answer[i]
  const score = ans.filter((_, i) => right(i)).length
  const setOne = (i, v) => { setAns((a) => a.map((x, k) => (k === i ? v : x))); setChecked(false) }
  return (
    <div className="sheen-card rounded-2xl p-5">
      <div className="flex gap-4">
        <Num n={n} />
        <div className="flex-1 min-w-0">
          <Meta q={q} />
          <p className="text-sm font-medium text-stone-100 mb-1">{q.title || 'Match the following'}</p>
          <p className="text-xs text-stone-500 mb-3">Match each item in Column A with the correct item in Column B.</p>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <div className="text-xs font-semibold text-orange-300 uppercase tracking-wider mb-2">Column A</div>
              <div className="space-y-2">
                {q.left.map((l, i) => (
                  <div key={i} className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-sm ${
                    checked && ans[i] !== '' ? (right(i) ? 'border-emerald-600/50 bg-emerald-900/10' : 'border-red-700/50 bg-red-900/10') : 'border-orange-900/30'}`}>
                    <span className="text-orange-500 font-semibold w-5 flex-shrink-0">{i + 1}.</span>
                    <span className="flex-1 min-w-0 text-stone-200">{l}</span>
                    {show && <span className="text-xs text-orange-300 font-semibold flex-shrink-0">→ {LETTERS[q.answer[i]]}</span>}
                    <select value={ans[i]} onChange={(e) => setOne(i, e.target.value)} aria-label={`Match for item ${i + 1}`}
                      className="bg-black/40 border border-orange-900/40 rounded-lg px-2 py-1 text-sm text-stone-200 outline-none focus:border-orange-600/70 flex-shrink-0">
                      <option value="">–</option>
                      {q.right.map((_, j) => <option key={j} value={j}>{LETTERS[j]}</option>)}
                    </select>
                    {checked && ans[i] !== '' && (right(i)
                      ? <CheckCircle size={15} className="text-emerald-400 flex-shrink-0" />
                      : <XCircle size={15} className="text-red-400 flex-shrink-0" />)}
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="text-xs font-semibold text-amber-400 uppercase tracking-wider mb-2">Column B</div>
              <div className="space-y-2">
                {q.right.map((r, j) => (
                  <div key={j} className="flex items-start gap-2 px-3 py-2 rounded-xl border border-orange-900/30 text-sm">
                    <span className="text-amber-500 font-semibold w-5 flex-shrink-0">{LETTERS[j]}.</span>
                    <span className="text-stone-300">{r}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 mt-4">
            <button onClick={() => setChecked(true)} disabled={ans.every((a) => a === '')}
              className="btn-secondary px-3 py-2 rounded-xl text-xs text-orange-300 disabled:opacity-40">Check answers</button>
            <button onClick={() => setReveal(!reveal)} className="btn-secondary px-3 py-2 rounded-xl text-xs text-stone-400">
              {reveal ? 'Hide answers' : 'Show answers'}
            </button>
            {checked && <span className={`text-xs ${score === q.left.length ? 'text-emerald-400' : 'text-stone-400'}`}>
              {score} / {q.left.length} correct{score === q.left.length ? ' 🎉' : ''}
            </span>}
          </div>
        </div>
      </div>
    </div>
  )
}

function AnswerCard({ q, n, revealAll, long }) {
  const [open, setOpen] = useState(false)
  const show = revealAll || open
  return (
    <div className="sheen-card rounded-2xl">
      <button onClick={() => setOpen(!open)} className="w-full text-left p-5 flex items-start gap-4">
        <Num n={n} />
        <div className="flex-1 min-w-0">
          <Meta q={q} />
          <p className="text-sm font-medium text-stone-100 leading-relaxed pr-4">{q.question}</p>
        </div>
        <ChevronDown size={16} className={`text-stone-500 mt-1 flex-shrink-0 transition-transform ${show ? 'rotate-180' : ''}`} />
      </button>
      {show && (
        <div className="px-5 pb-5">
          <div className="border-t border-orange-900/30 pt-4 ml-12">
            <div className="text-xs font-semibold text-orange-300 uppercase tracking-wider mb-2">Answer</div>
            <div className="text-sm text-stone-300 leading-relaxed whitespace-pre-line border-l-2 border-orange-700/40 pl-4">{q.answer}</div>
            {long && q.key_points?.length > 0 && (
              <div className="mt-3">
                <div className="text-xs font-semibold text-amber-400 uppercase tracking-wider mb-1.5">Key points for marks</div>
                <ul className="space-y-1">
                  {q.key_points.map((k, i) => (
                    <li key={i} className="text-xs text-stone-400 flex gap-2"><span className="text-orange-600">•</span>{k}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function Stepper({ value, onChange, max = 20 }) {
  return (
    <div className="flex items-center gap-1.5">
      <button onClick={() => onChange(Math.max(0, value - 1))} aria-label="fewer"
        className="w-7 h-7 rounded-lg border border-orange-900/40 text-stone-400 hover:border-orange-600/60 hover:text-orange-300 flex items-center justify-center"><Minus size={13} /></button>
      <span className="w-7 text-center text-sm font-semibold text-stone-100 tabular-nums">{value}</span>
      <button onClick={() => onChange(Math.min(max, value + 1))} aria-label="more"
        className="w-7 h-7 rounded-lg border border-orange-900/40 text-stone-400 hover:border-orange-600/60 hover:text-orange-300 flex items-center justify-center"><Plus size={13} /></button>
    </div>
  )
}

/* ───────────── page ───────────── */
export default function Generate() {
  const [source, setSource]       = useState('documents')
  const [docs, setDocs]           = useState([])
  const [selDocs, setSelDocs]     = useState([])           // empty = all documents
  const [pasted, setPasted]       = useState('')
  const [images, setImages]       = useState([])           // File[]
  const [extracted, setExtracted] = useState('')           // text read from the images (editable)
  const [counts, setCounts]       = useState({ mcq: 5, fill: 5, match: 2, short: 5, long: 2 })
  const [difficulty, setDiff]     = useState('mixed')
  const [language, setLanguage]   = useState('english')
  const [topic, setTopic]         = useState('')

  const [results, setResults]     = useState(emptyResults)
  const [status, setStatus]       = useState({})           // kind -> idle | loading | done | error
  const [warnings, setWarnings]   = useState([])
  const [error, setError]         = useState('')
  const [phase, setPhase]         = useState('')
  const [busy, setBusy]           = useState(false)
  const [tab, setTab]             = useState('mcq')
  const [revealAll, setRevealAll] = useState(false)
  const [copied, setCopied]       = useState(false)
  const [memory, setMemory]       = useState(null)
  const [dragging, setDragging]   = useState(false)
  const imgInput = useRef()

  const previews = useMemo(() => images.map((f) => URL.createObjectURL(f)), [images])
  useEffect(() => () => previews.forEach(URL.revokeObjectURL), [previews])

  const loadDocs = async () => { try { const r = await api.documents(); setDocs(r.data.documents) } catch {} }
  const loadMemory = async () => { try { const r = await api.generateHistory(); setMemory(r.data.counts) } catch {} }
  useEffect(() => { loadDocs(); loadMemory() }, [])

  const totalAsked = Object.values(counts).reduce((a, b) => a + b, 0)
  const totalMade  = Object.values(results).reduce((a, b) => a + b.length, 0)
  const memoryTotal = memory ? Object.values(memory).reduce((a, b) => a + b, 0) : 0

  const addImages = (list) => {
    const ok = Array.from(list || []).filter((f) => IMAGE_EXTS.includes(extOf(f.name)))
    if (!ok.length) { setError('Please choose image files (PNG, JPG, WEBP).'); return }
    setError(''); setExtracted('')
    setImages((prev) => [...prev, ...ok].slice(0, 3))
  }
  const removeImage = (i) => { setImages((p) => p.filter((_, k) => k !== i)); setExtracted('') }
  const toggleDoc = (name) => setSelDocs((p) => (p.includes(name) ? p.filter((d) => d !== name) : [...p, name]))

  const run = async (append) => {
    setError(''); setWarnings([])
    const kinds = KINDS.filter((k) => counts[k.id] > 0)
    if (!kinds.length) { setError('Choose at least one question type (set a number above 0).'); return }

    setBusy(true)
    try {
      // 1. get the material
      let text = ''
      let src = 'documents'
      if (source === 'documents') {
        if (!docs.length) throw new Error('NODOCS')
      } else if (source === 'text') {
        text = pasted; src = 'text'
        if (text.trim().length < 40) throw new Error('Paste at least a few sentences of notes.')
      } else {
        src = 'text'
        if (!images.length) throw new Error('Add at least one image first.')
        text = extracted
        if (!text.trim()) {
          setPhase('Reading your image with AI vision…')
          const r = await api.extract(images)
          text = r.data.text; setExtracted(text)
        }
      }

      // 2. make each type one after the other, so results show up as they finish
      if (!append) setResults(emptyResults())
      setStatus(Object.fromEntries(kinds.map((k) => [k.id, 'idle'])))
      let first = true
      const allWarn = []
      for (const k of kinds) {
        setStatus((s) => ({ ...s, [k.id]: 'loading' }))
        setPhase(`Writing ${k.label.toLowerCase()} questions…`)
        try {
          const r = await api.generate({
            kind: k.id, count: counts[k.id], difficulty, language, topic,
            source: src, doc_ids: src === 'documents' ? selDocs : [], text,
          })
          setResults((prev) => ({ ...prev, [k.id]: append ? [...prev[k.id], ...r.data.items] : r.data.items }))
          setStatus((s) => ({ ...s, [k.id]: 'done' }))
          allWarn.push(...(r.data.warnings || []))
          if (first && r.data.items.length) { setTab(k.id); first = false }
        } catch (e) {
          setStatus((s) => ({ ...s, [k.id]: 'error' }))
          allWarn.push(`${k.label}: ${errMsg(e, 'could not be generated.')}`)
        }
      }
      setWarnings(allWarn)
    } catch (e) {
      setError(e.message === 'NODOCS' ? 'NODOCS' : (e.isAxiosError ? errMsg(e) : e.message))
    } finally {
      setBusy(false); setPhase(''); loadMemory()
    }
  }

  const resetMemory = async () => {
    if (!window.confirm('Forget all previously generated questions? Future questions may then repeat old ones.')) return
    await api.clearGenerateHistory(); loadMemory()
  }

  /* ── export ── */
  const asText = () => {
    const out = [`GENERATED QUESTIONS — ${new Date().toLocaleString()}`, '═'.repeat(60), '']
    KINDS.forEach((k) => {
      const list = results[k.id]; if (!list.length) return
      out.push(`${k.label.toUpperCase()}`, '─'.repeat(60), '')
      list.forEach((q, i) => {
        if (k.id === 'match') {
          out.push(`Q${i + 1}. ${q.title || 'Match the following'}`)
          out.push('   Column A                         Column B')
          q.left.forEach((l, j) => out.push(`   ${j + 1}. ${l.padEnd(28)} ${LETTERS[j]}. ${q.right[j] || ''}`))
          q.right.slice(q.left.length).forEach((r, j) => out.push(`   ${' '.repeat(31)} ${LETTERS[q.left.length + j]}. ${r}`))
          out.push(`   Answer: ${q.left.map((_, j) => `${j + 1}-${LETTERS[q.answer[j]]}`).join(', ')}`)
          out.push('')
          return
        }
        out.push(`Q${i + 1}. ${q.question}${q.marks ? `  [${q.marks} marks]` : ''}`)
        if (k.id === 'mcq') {
          q.options.forEach((o, j) => out.push(`   ${'ABCD'[j]}) ${o}`))
          out.push(`   Answer: ${'ABCD'[q.correct]}) ${q.options[q.correct]}`)
          if (q.explanation) out.push(`   Why: ${q.explanation}`)
        } else {
          out.push(`   Answer: ${q.answer}`)
          if (q.key_points?.length) out.push(`   Key points: ${q.key_points.join('; ')}`)
        }
        out.push('')
      })
      out.push('')
    })
    return out.join('\n')
  }
  const download = () => {
    const url = URL.createObjectURL(new Blob([asText()], { type: 'text/plain' }))
    const a = document.createElement('a'); a.href = url; a.download = 'questions.txt'; a.click(); URL.revokeObjectURL(url)
  }
  const copy = async () => { try { await navigator.clipboard.writeText(asText()); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch {} }

  const noDocs = error === 'NODOCS' || (source === 'documents' && docs.length === 0)

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-display font-bold text-stone-100">Question Generator</h1>
        <p className="text-stone-500 mt-1 text-sm">
          Make multiple-choice, fill-in-the-blank, match-the-following, short and long answer questions from your documents, notes or images.
          Every click brings <span className="text-orange-400">new, unique</span> questions.
        </p>
      </div>

      {/* ── 1. material ── */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <div className="text-xs font-semibold text-stone-500 uppercase tracking-wider">1 · Where should the questions come from?</div>
        <div className="grid grid-cols-3 gap-2">
          {SOURCES.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => { setSource(id); setError('') }}
              className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border text-sm transition-all ${
                source === id ? 'bg-orange-700/30 border-orange-600/60 text-orange-200' : 'border-orange-900/30 text-stone-500 hover:border-orange-800/50'}`}>
              <Icon size={15} /> {label}
            </button>
          ))}
        </div>

        {source === 'documents' && (
          noDocs ? (
            <div className="p-4 rounded-xl bg-orange-900/10 border border-orange-800/20 text-sm text-stone-400">
              No documents yet. <Link to="/upload" className="text-orange-400 underline">Upload a PDF, Word file, notes or question paper</Link> first.
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-stone-500">
                {selDocs.length === 0 ? 'Using all uploaded documents. Tap to use only some:' : `Using ${selDocs.length} selected document(s):`}
              </p>
              <div className="flex flex-wrap gap-2">
                {docs.map((d) => (
                  <button key={d} onClick={() => toggleDoc(d)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs max-w-full transition-all ${
                      selDocs.includes(d) ? 'bg-orange-700/30 border-orange-600/60 text-orange-200' : 'border-orange-900/30 text-stone-400 hover:border-orange-800/50'}`}>
                    <FileText size={12} className="flex-shrink-0" /> <span className="truncate">{d}</span>
                  </button>
                ))}
              </div>
            </div>
          )
        )}

        {source === 'image' && (
          <div className="space-y-3">
            <div
              onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); addImages(e.dataTransfer.files) }}
              onClick={() => imgInput.current.click()}
              className={`rounded-xl border-2 border-dashed p-6 text-center cursor-pointer transition-all ${
                dragging ? 'border-orange-500/70 bg-orange-900/10' : 'border-orange-900/40 hover:border-orange-700/60'}`}>
              <input ref={imgInput} type="file" accept="image/*" multiple className="hidden"
                onChange={(e) => { addImages(e.target.files); e.target.value = '' }} />
              <ImageIcon size={24} className="mx-auto text-orange-700 mb-2" />
              <p className="text-sm text-stone-300">Drop up to 3 images or click to browse</p>
              <p className="text-xs text-stone-600 mt-1">Textbook pages, handwritten notes, diagrams, slides, question papers</p>
            </div>
            {images.length > 0 && (
              <div className="flex flex-wrap gap-3">
                {images.map((f, i) => (
                  <div key={i} className="relative w-24 h-24 rounded-xl overflow-hidden border border-orange-800/40">
                    <img src={previews[i]} alt={f.name} className="w-full h-full object-cover" />
                    <button onClick={() => removeImage(i)} aria-label="remove image"
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-stone-300 hover:text-red-400 flex items-center justify-center"><X size={11} /></button>
                  </div>
                ))}
              </div>
            )}
            {extracted && (
              <details className="rounded-xl border border-orange-900/30 bg-black/20">
                <summary className="px-3 py-2 text-xs text-orange-400 cursor-pointer">What the AI read from your image (you can edit it)</summary>
                <textarea value={extracted} onChange={(e) => setExtracted(e.target.value)} rows={7}
                  className="w-full bg-transparent px-3 pb-3 text-xs text-stone-300 outline-none resize-y" />
              </details>
            )}
          </div>
        )}

        {source === 'text' && (
          <textarea value={pasted} onChange={(e) => setPasted(e.target.value)} rows={7}
            placeholder="Paste your notes, a chapter, or any study text here…"
            className="w-full bg-black/30 border border-orange-900/30 rounded-xl px-4 py-3 text-sm text-stone-200 outline-none focus:border-orange-700/60 placeholder-stone-700 resize-y" />
        )}

        <div className="space-y-1.5">
          <label className="text-xs text-stone-500">Focus on a topic (optional)</label>
          <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Process scheduling, Photosynthesis…"
            className="w-full bg-black/30 border border-orange-900/30 rounded-xl px-4 py-2.5 text-sm text-stone-200 outline-none focus:border-orange-700/60 placeholder-stone-700" />
        </div>
      </div>

      {/* ── 2. types ── */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <div className="text-xs font-semibold text-stone-500 uppercase tracking-wider">2 · What kind of questions, and how many?</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {KINDS.map(({ id, label, icon: Icon, desc }, idx) => (
            <div key={id} className={`flex items-center gap-3 p-3 rounded-xl border transition-all ${idx === KINDS.length - 1 && KINDS.length % 2 ? 'sm:col-span-2' : ''} ${
              counts[id] > 0 ? 'border-orange-700/50 bg-orange-900/15' : 'border-orange-900/20 opacity-70'}`}>
              <div className="w-9 h-9 rounded-lg bg-orange-900/30 flex items-center justify-center flex-shrink-0"><Icon size={16} className="text-orange-400" /></div>
              <div className="flex-1 min-w-0">
                <div className="text-sm text-stone-200 font-medium truncate">{label}</div>
                <div className="text-xs text-stone-600 truncate">{desc}</div>
              </div>
              <Stepper value={counts[id]} onChange={(v) => setCounts((c) => ({ ...c, [id]: v }))} />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div className="space-y-2">
            <label className="text-xs text-stone-500">Difficulty</label>
            <div className="grid grid-cols-4 gap-1.5">
              {DIFFS.map((d) => (
                <button key={d.value} onClick={() => setDiff(d.value)}
                  className={`py-2 rounded-lg text-xs border transition-all ${
                    difficulty === d.value ? 'bg-orange-700/30 border-orange-600/60 text-orange-200' : 'border-orange-900/30 text-stone-500 hover:border-orange-800/50'}`}>{d.label}</button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-xs text-stone-500 flex items-center gap-1"><Globe size={11} /> Language</label>
            <div className="grid grid-cols-3 gap-1.5">
              {LANGS.map((l) => (
                <button key={l.value} onClick={() => setLanguage(l.value)}
                  className={`py-2 rounded-lg text-xs border transition-all ${
                    language === l.value ? 'bg-orange-700/30 border-orange-600/60 text-orange-200' : 'border-orange-900/30 text-stone-500 hover:border-orange-800/50'}`}>{l.label}</button>
              ))}
            </div>
          </div>
        </div>

        {error && error !== 'NODOCS' && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-red-900/20 border border-red-800/40 text-red-400 text-sm">
            <AlertCircle size={15} className="mt-0.5 flex-shrink-0" /> <span>{error}</span>
          </div>
        )}

        <button onClick={() => run(false)} disabled={busy || totalAsked === 0}
          className="w-full btn-primary py-3 rounded-xl text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-60">
          {busy
            ? <><RefreshCw size={16} className="animate-spin" /> {phase || 'Working…'}</>
            : <><Wand2 size={16} /> Generate {totalAsked} question{totalAsked === 1 ? '' : 's'}</>}
        </button>
        {busy && <p className="text-xs text-stone-600 text-center">Each type is written separately, so this can take up to a minute. Results appear below as they finish.</p>}
      </div>

      {/* ── results ── */}
      {(totalMade > 0 || Object.values(status).some((s) => s === 'loading')) && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex gap-1.5 flex-1 min-w-0 overflow-x-auto pb-1">
              {KINDS.filter((k) => status[k.id] || results[k.id].length).map((k) => (
                <button key={k.id} onClick={() => setTab(k.id)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm border whitespace-nowrap transition-all ${
                    tab === k.id ? 'bg-orange-500/20 border-orange-500/40 text-orange-200' : 'border-orange-900/30 text-stone-500 hover:text-orange-300'}`}>
                  <k.icon size={13} /> {k.short}
                  <span className="text-xs opacity-70">
                    {status[k.id] === 'loading' ? <RefreshCw size={11} className="animate-spin" /> : results[k.id].length}
                  </span>
                </button>
              ))}
            </div>
            <button onClick={() => setRevealAll(!revealAll)} className="btn-secondary px-3 py-2 rounded-xl text-xs text-stone-400 flex items-center gap-1.5">
              {revealAll ? <EyeOff size={13} /> : <Eye size={13} />} {revealAll ? 'Hide answers' : 'Show all answers'}
            </button>
            <button onClick={copy} className="btn-secondary px-3 py-2 rounded-xl text-xs text-stone-400 flex items-center gap-1.5">
              {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />} Copy
            </button>
            <button onClick={download} className="btn-secondary px-3 py-2 rounded-xl text-xs text-stone-400 flex items-center gap-1.5">
              <Download size={13} /> Save
            </button>
          </div>

          {warnings.map((w, i) => (
            <div key={i} className="flex items-start gap-2 p-3 rounded-xl bg-amber-900/15 border border-amber-800/30 text-amber-300 text-xs">
              <AlertCircle size={14} className="mt-0.5 flex-shrink-0" /> <span>{w}</span>
            </div>
          ))}

          <div className="space-y-3">
            {status[tab] === 'loading' && results[tab].length === 0 && (
              <div className="glass-card rounded-2xl p-8 text-center text-stone-500 text-sm flex items-center justify-center gap-2">
                <RefreshCw size={15} className="animate-spin" /> Writing questions…
              </div>
            )}
            {results[tab].map((q, i) => (
              tab === 'mcq'  ? <MCQCard  key={q.id || i} q={q} n={i + 1} revealAll={revealAll} /> :
              tab === 'fill' ? <FillCard key={q.id || i} q={q} n={i + 1} revealAll={revealAll} /> :
              tab === 'match' ? <MatchCard key={q.id || i} q={q} n={i + 1} revealAll={revealAll} /> :
                               <AnswerCard key={q.id || i} q={q} n={i + 1} revealAll={revealAll} long={tab === 'long'} />
            ))}
            {status[tab] === 'done' && results[tab].length === 0 && (
              <div className="glass-card rounded-2xl p-8 text-center text-stone-500 text-sm">
                No new unique questions could be made for this type. Try a different topic, add more material, or reset the question memory below.
              </div>
            )}
          </div>

          {!busy && totalMade > 0 && (
            <button onClick={() => run(true)}
              className="w-full btn-secondary py-3 rounded-xl text-orange-300 font-medium flex items-center justify-center gap-2">
              <Sparkles size={15} /> Generate more — new questions, no repeats
            </button>
          )}
        </div>
      )}

      {/* memory */}
      <div className="flex items-center justify-between gap-3 p-4 rounded-xl bg-orange-900/10 border border-orange-800/20 text-xs text-stone-500">
        <span>🧠 The app remembers <strong className="text-orange-400">{memoryTotal}</strong> questions it already made and will not repeat them.</span>
        {memoryTotal > 0 && (
          <button onClick={resetMemory} className="flex items-center gap-1 text-stone-500 hover:text-red-400 whitespace-nowrap">
            <Trash2 size={12} /> Reset memory
          </button>
        )}
      </div>
    </div>
  )
}
