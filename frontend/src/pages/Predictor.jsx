import { useState, useRef, useEffect } from 'react'
import { Sparkles, Upload, FileText, X, Globe, RefreshCw, AlertCircle, ChevronDown, Download, TrendingUp, Target } from 'lucide-react'
import { api } from '../utils/api'

const LANGS = [
  { value: 'english', label: '🇬🇧 English' },
  { value: 'hindi',   label: '🇮🇳 Hindi'   },
  { value: 'telugu',  label: '🏳️ Telugu'  },
]

const likelihoodStyle = (n) =>
  n >= 75 ? { bar: 'from-red-500 to-orange-500',  text: 'text-red-400',   label: 'Very likely' } :
  n >= 50 ? { bar: 'from-orange-500 to-amber-500', text: 'text-orange-400', label: 'Likely' } :
            { bar: 'from-amber-500 to-yellow-500', text: 'text-amber-400',  label: 'Possible' }

function PredCard({ p, index, open, toggle }) {
  const st = likelihoodStyle(p.likelihood || 0)
  return (
    <div className={`sheen-card rounded-2xl border transition-all ${open ? 'border-orange-500/40' : 'border-orange-900/20'}`}>
      <button onClick={() => toggle(index)} className="w-full text-left p-5 flex items-start gap-4">
        <div className="w-8 h-8 rounded-lg bg-orange-900/40 border border-orange-700/40 flex items-center justify-center flex-shrink-0 mt-0.5">
          <span className="text-xs font-bold text-orange-300">{index + 1}</span>
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className="text-xs px-2 py-0.5 rounded-full border bg-orange-900/20 border-orange-800/30 text-orange-300">{p.topic}</span>
            {p.marks > 0 && <span className="text-xs text-stone-500">{p.marks} marks</span>}
            <span className={`text-xs font-semibold ${st.text}`}>{st.label}</span>
          </div>
          <p className="text-sm font-medium text-stone-200 leading-relaxed pr-4">{p.question}</p>
          <div className="mt-3 flex items-center gap-2">
            <div className="flex-1 h-1.5 bg-black/40 rounded-full overflow-hidden">
              <div className={`h-full bg-gradient-to-r ${st.bar} rounded-full`} style={{ width: `${p.likelihood || 0}%` }} />
            </div>
            <span className={`text-xs font-bold ${st.text}`}>{p.likelihood}%</span>
          </div>
        </div>
        <ChevronDown size={16} className={`text-stone-500 mt-1 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="px-5 pb-5 space-y-3">
          <div className="border-t border-orange-900/30 pt-4 space-y-3">
            <div>
              <div className="text-xs font-semibold text-amber-400 uppercase tracking-wider mb-1">Why it may come</div>
              <p className="text-sm text-stone-400 leading-relaxed">{p.reason}</p>
            </div>
            <div>
              <div className="text-xs font-semibold text-orange-300 uppercase tracking-wider mb-1">Answer hints</div>
              <p className="text-sm text-stone-300 leading-relaxed pl-3 border-l-2 border-orange-700/40 whitespace-pre-line">{p.answer_hint}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function Predictor() {
  const [papers, setPapers]       = useState([])
  const [maxPapers, setMaxPapers] = useState(5)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress]   = useState('')
  const [language, setLanguage]   = useState('english')
  const [numQ, setNumQ]           = useState(10)
  const [loading, setLoading]     = useState(false)
  const [error, setError]         = useState('')
  const [result, setResult]       = useState(null)
  const [openIndex, setOpenIndex] = useState(null)
  const inputRef = useRef()

  const loadPapers = async () => {
    try { const r = await api.papers(); setPapers(r.data.papers); setMaxPapers(r.data.max_papers) } catch {}
  }
  useEffect(() => { loadPapers() }, [])

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || [])
    if (!files.length) return
    setError('')
    const room = maxPapers - papers.length
    if (room <= 0) { setError(`Max ${maxPapers} question papers. Remove one first.`); return }
    setUploading(true)
    for (let i = 0; i < Math.min(files.length, room); i++) {
      setProgress(`Analysing paper ${i + 1}: ${files[i].name}`)
      try { await api.uploadPaper(files[i]) }
      catch (e) { setError(e.response?.data?.detail || `Could not analyse ${files[i].name}`) }
    }
    setUploading(false); setProgress(''); loadPapers()
  }

  const removePaper = async (name) => { await api.deletePaper(name); loadPapers() }

  const generate = async () => {
    setError(''); setLoading(true); setOpenIndex(null)
    try {
      const res = await api.predict(numQ, language)
      setResult(res.data)
    } catch (e) {
      setError(e.response?.data?.detail || 'Prediction failed. Is the backend running?')
    } finally { setLoading(false) }
  }

  const download = () => {
    if (!result) return
    const lines = result.predictions.map((p, i) =>
      `Q${i + 1}. [${p.topic} | ${p.marks} marks | ${p.likelihood}% likely]\n${p.question}\n\nWhy: ${p.reason}\nAnswer hints: ${p.answer_hint}\n\n${'─'.repeat(60)}\n`).join('\n')
    const blob = new Blob([`PREDICTED QUESTIONS - ${result.subject}\n${result.pattern_summary}\n${'═'.repeat(60)}\n\n${lines}`], { type: 'text/plain' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob)
    a.download = `predicted-questions.txt`; a.click(); URL.revokeObjectURL(a.href)
  }

  const maxFreq = result?.topic_frequency?.[0]?.count || 1

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-display font-bold text-stone-100">Exam Predictor</h1>
        <p className="text-stone-500 mt-1 text-sm">
          Upload previous question papers — AI detects the subject, studies the pattern and predicts the questions most likely to come.
        </p>
      </div>

      {/* Upload papers */}
      <div className="glass-card rounded-2xl p-6 space-y-4">
        <div
          className="sheen-card rounded-2xl border-2 border-dashed border-orange-900/40 hover:border-orange-700/60 cursor-pointer p-8 text-center transition-all"
          onDragOver={e => e.preventDefault()}
          onDrop={e => { e.preventDefault(); handleFiles(e.dataTransfer.files) }}
          onClick={() => !uploading && inputRef.current.click()}>
          <input ref={inputRef} type="file" multiple accept=".pdf,.txt,.md" className="hidden"
            onChange={e => { handleFiles(e.target.files); e.target.value = '' }} />
          <Upload size={24} className="mx-auto mb-2 text-orange-700" />
          {uploading
            ? <div className="text-orange-300 text-sm font-medium">{progress}</div>
            : <>
                <p className="text-stone-300 font-medium text-sm">Drop question paper(s) here or click to browse</p>
                <p className="text-stone-600 text-xs mt-1">Up to {maxPapers} papers · more papers = better prediction</p>
              </>}
        </div>

        {papers.length > 0 && (
          <div className="space-y-2">
            {papers.map(p => (
              <div key={p.filename} className="flex items-center gap-3 p-2.5 rounded-xl border bg-orange-900/10 border-orange-800/30">
                <FileText size={15} className="text-orange-400 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm text-stone-200 truncate">{p.filename}</div>
                  <div className="text-xs text-orange-500">{p.subject} · {p.year} · {p.questions_found} questions found</div>
                </div>
                <button onClick={() => removePaper(p.filename)}
                  className="text-stone-600 hover:text-red-400 p-1 rounded-lg hover:bg-red-900/20"><X size={14} /></button>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="text-xs font-semibold text-stone-400 uppercase tracking-wider flex items-center gap-1.5"><Globe size={12} /> Language</label>
            <div className="flex gap-1.5">
              {LANGS.map(l => (
                <button key={l.value} onClick={() => setLanguage(l.value)}
                  className={`flex-1 px-2 py-2 rounded-xl text-xs border transition-all ${
                    language === l.value ? 'bg-orange-600/30 border-orange-500/60 text-orange-200' : 'border-orange-900/30 text-stone-400 hover:border-orange-700/50'}`}>
                  {l.label}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-xs font-semibold text-stone-400 uppercase tracking-wider flex items-center gap-1.5"><Target size={12} /> Predictions</label>
            <div className="flex gap-1.5">
              {[5, 10, 15, 20].map(n => (
                <button key={n} onClick={() => setNumQ(n)}
                  className={`flex-1 px-2 py-2 rounded-xl text-xs border transition-all ${
                    numQ === n ? 'bg-orange-600/30 border-orange-500/60 text-orange-200' : 'border-orange-900/30 text-stone-400 hover:border-orange-700/50'}`}>
                  {n}
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-red-900/20 border border-red-700/40 text-red-400 text-sm">
            <AlertCircle size={15} /> {error}
          </div>
        )}

        <button onClick={generate} disabled={loading || uploading || papers.length === 0}
          className="w-full btn-primary py-3 rounded-xl text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-50">
          {loading
            ? <><RefreshCw size={16} className="animate-spin" /> Studying the pattern & predicting...</>
            : <><Sparkles size={16} /> Predict Exam Questions</>}
        </button>
        <p className="text-xs text-stone-600 text-center">
          Tip: if you also uploaded study notes on the Upload page, the AI uses them to find topics not asked yet.
        </p>
      </div>

      {/* Results */}
      {result && result.predictions?.length > 0 && (
        <div className="space-y-4">
          <div className="sheen-card rounded-2xl p-5 space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <div className="text-xs text-stone-500 uppercase tracking-wider">Detected subject</div>
                <div className="text-xl font-display font-bold orange-gradient-text">{result.subject}</div>
              </div>
              <button onClick={download} className="btn-secondary px-3 py-2 rounded-xl text-xs text-stone-400 flex items-center gap-1 hover:text-orange-300">
                <Download size={13} /> Save
              </button>
            </div>
            <p className="text-sm text-stone-400 leading-relaxed">{result.pattern_summary}</p>
          </div>

          {result.topic_frequency?.length > 0 && (
            <div className="glass-card rounded-2xl p-5 space-y-3">
              <h3 className="font-display font-semibold text-stone-100 text-sm flex items-center gap-2">
                <TrendingUp size={14} className="text-orange-400" /> Topic frequency in your papers
              </h3>
              {result.topic_frequency.map(t => (
                <div key={t.topic} className="flex items-center gap-3">
                  <div className="w-40 text-xs text-stone-400 truncate">{t.topic}</div>
                  <div className="flex-1 h-2 bg-black/40 rounded-full overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-orange-600 to-amber-500 rounded-full" style={{ width: `${(t.count / maxFreq) * 100}%` }} />
                  </div>
                  <div className="text-xs text-orange-400 w-6 text-right">{t.count}</div>
                </div>
              ))}
            </div>
          )}

          {result.important_topics?.length > 0 && (
            <div className="glass-card rounded-2xl p-5 space-y-2">
              <h3 className="font-display font-semibold text-stone-100 text-sm">🎯 Must-study topics</h3>
              {result.important_topics.map((t, i) => (
                <div key={i} className="text-sm"><span className="text-orange-300 font-medium">{t.topic}</span>
                  <span className="text-stone-500"> — {t.reason}</span></div>
              ))}
            </div>
          )}

          <h3 className="font-display font-semibold text-stone-100">Predicted questions</h3>
          <div className="space-y-3">
            {result.predictions.map((p, i) => (
              <PredCard key={i} p={p} index={i} open={openIndex === i} toggle={(k) => setOpenIndex(openIndex === k ? null : k)} />
            ))}
          </div>
          <p className="text-xs text-stone-600 text-center">
            ⚠️ These are AI predictions based on patterns — use them to prioritise revision, not as a guarantee.
          </p>
        </div>
      )}

      {result && result.predictions?.length === 0 && (
        <div className="glass-card rounded-2xl p-8 text-center text-stone-500 text-sm">{result.pattern_summary}</div>
      )}
    </div>
  )
}
