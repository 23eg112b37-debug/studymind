import { useState } from 'react'
import { BookOpen, Globe, ChevronDown, ChevronUp, RefreshCw, Download, Search, Filter, Lightbulb, HelpCircle, Zap, AlertCircle } from 'lucide-react'
import { api } from '../utils/api'

const LANGS = [
  { value: 'english', label: '🇬🇧 English' },
  { value: 'hindi',   label: '🇮🇳 Hindi'   },
  { value: 'telugu',  label: '🏳️ Telugu'  },
]

const TYPE_CONFIG = {
  factual:     { label: 'Factual',     color: 'text-amber-400',    bg: 'bg-amber-900/20 border-amber-800/30',    icon: HelpCircle },
  conceptual:  { label: 'Conceptual',  color: 'text-orange-400',  bg: 'bg-orange-900/20 border-orange-800/30',icon: Lightbulb  },
  application: { label: 'Application', color: 'text-orange-300', bg: 'bg-orange-900/10 border-orange-800/20',icon: Zap       },
}

const DIFF_CONFIG = {
  easy:   { label: 'Easy',   dot: 'bg-emerald-400', text: 'text-orange-300' },
  medium: { label: 'Medium', dot: 'bg-amber-400',   text: 'text-amber-400'   },
  hard:   { label: 'Hard',   dot: 'bg-red-400',     text: 'text-red-400'     },
}

function QCard({ q, index, open, toggle }) {
  const type = TYPE_CONFIG[q.type] || TYPE_CONFIG.factual
  const diff = DIFF_CONFIG[q.difficulty] || DIFF_CONFIG.medium
  const TypeIcon = type.icon

  return (
    <div className={`sheen-card rounded-2xl border transition-all duration-200 ${open ? 'border-violet-500/40' : 'border-violet-900/20'}`}>
      {/* Question row */}
      <button
        onClick={() => toggle(index)}
        className="w-full text-left p-5 flex items-start gap-4"
      >
        {/* Number badge */}
        <div className="w-8 h-8 rounded-lg bg-orange-900/40 border border-orange-700/40 flex items-center justify-center flex-shrink-0 mt-0.5">
          <span className="text-xs font-bold text-orange-300">{index + 1}</span>
        </div>

        <div className="flex-1 min-w-0">
          {/* Tags */}
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border ${type.bg} ${type.color}`}>
              <TypeIcon size={10} /> {type.label}
            </span>
            <span className="flex items-center gap-1 text-xs text-slate-500">
              <span className={`w-1.5 h-1.5 rounded-full ${diff.dot}`} />
              <span className={diff.text}>{diff.label}</span>
            </span>
          </div>
          {/* Question text */}
          <p className="text-sm font-medium text-slate-200 leading-relaxed pr-4">{q.question}</p>
        </div>

        {/* Toggle icon */}
        <div className={`flex-shrink-0 mt-1 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}>
          <ChevronDown size={16} className="text-slate-500" />
        </div>
      </button>

      {/* Answer panel */}
      {open && (
        <div className="px-5 pb-5">
          <div className="border-t border-violet-900/30 pt-4">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-4 h-4 rounded bg-emerald-900/50 flex items-center justify-center">
                <span className="text-xs text-orange-300">A</span>
              </div>
              <span className="text-xs font-semibold text-orange-300 uppercase tracking-wider">Answer</span>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed pl-6 border-l-2 border-orange-700/40">
              {q.answer}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}

export default function QuestionBank() {
  const [language, setLanguage]   = useState('english')
  const [numQ, setNumQ]           = useState(10)
  const [questions, setQuestions] = useState([])
  const [openIndex, setOpenIndex] = useState(null)
  const [loading, setLoading]     = useState(false)
  const [error, setError]         = useState('')
  const [search, setSearch]       = useState('')
  const [filterType, setFilterType] = useState('all')
  const [filterDiff, setFilterDiff] = useState('all')
  const [generated, setGenerated] = useState(false)

  const generate = async () => {
    setError(''); setLoading(true); setOpenIndex(null)
    try {
      const res = await api.qbank(numQ, language)
      setQuestions(res.data.questions)
      setGenerated(true)
    } catch (e) {
      setError(e.response?.data?.detail || 'Could not generate questions. Make sure you uploaded a document first.')
    } finally { setLoading(false) }
  }

  const toggle = (i) => setOpenIndex(openIndex === i ? null : i)

  const expandAll  = () => setOpenIndex('all')
  const collapseAll= () => setOpenIndex(null)

  const filtered = questions.filter(q => {
    const matchSearch = search === '' || q.question.toLowerCase().includes(search.toLowerCase()) || q.answer.toLowerCase().includes(search.toLowerCase())
    const matchType   = filterType === 'all' || q.type === filterType
    const matchDiff   = filterDiff === 'all' || q.difficulty === filterDiff
    return matchSearch && matchType && matchDiff
  })

  const isOpen = (i) => openIndex === 'all' || openIndex === i

  // download as text file
  const download = () => {
    const lines = questions.map((q, i) =>
      `Q${i+1}. [${q.type?.toUpperCase()} | ${q.difficulty?.toUpperCase()}]\n${q.question}\n\nAnswer:\n${q.answer}\n\n${'─'.repeat(60)}\n`
    ).join('\n')
    const blob = new Blob([`QUESTION BANK\nLanguage: ${language}\nGenerated: ${new Date().toLocaleString()}\n${'═'.repeat(60)}\n\n${lines}`], { type: 'text/plain' })
    const url  = URL.createObjectURL(blob)
    const a    = document.createElement('a'); a.href = url; a.download = `question-bank-${language}.txt`; a.click()
    URL.revokeObjectURL(url)
  }

  const counts = {
    factual:     questions.filter(q => q.type === 'factual').length,
    conceptual:  questions.filter(q => q.type === 'conceptual').length,
    application: questions.filter(q => q.type === 'application').length,
    easy:        questions.filter(q => q.difficulty === 'easy').length,
    medium:      questions.filter(q => q.difficulty === 'medium').length,
    hard:        questions.filter(q => q.difficulty === 'hard').length,
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">

      {/* Header */}
      <div>
        <h1 className="text-3xl font-display font-bold text-white">Question Bank</h1>
        <p className="text-slate-400 mt-1 text-sm">
          AI reads your uploaded PDF and auto-generates a full Q&A bank — in your language.
        </p>
      </div>

      {/* Setup card */}
      <div className="glass-card rounded-2xl p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">

          {/* Language */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Globe size={12} /> Language
            </label>
            <div className="flex flex-col gap-1.5">
              {LANGS.map(l => (
                <button key={l.value} onClick={() => setLanguage(l.value)}
                  className={`px-3 py-2 rounded-xl text-sm text-left border transition-all ${
                    language === l.value
                      ? 'bg-violet-600/30 border-violet-500/60 text-violet-200'
                      : 'border-violet-900/30 text-slate-400 hover:border-violet-700/50'
                  }`}>
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          {/* Number of questions */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <BookOpen size={12} /> No. of Questions
            </label>
            <div className="flex flex-col gap-1.5">
              {[5, 10, 15, 20].map(n => (
                <button key={n} onClick={() => setNumQ(n)}
                  className={`px-3 py-2 rounded-xl text-sm border transition-all ${
                    numQ === n
                      ? 'bg-violet-600/30 border-violet-500/60 text-violet-200'
                      : 'border-violet-900/30 text-slate-400 hover:border-violet-700/50'
                  }`}>
                  {n} Questions
                </button>
              ))}
            </div>
          </div>

          {/* Info box */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">What You Get</label>
            <div className="space-y-2">
              {[
                { icon: HelpCircle, color: 'text-amber-400',    label: 'Factual Qs',     desc: 'What, who, when' },
                { icon: Lightbulb,  color: 'text-orange-400',  label: 'Conceptual Qs',  desc: 'Why & how' },
                { icon: Zap,        color: 'text-orange-300', label: 'Application Qs', desc: 'Real examples' },
              ].map(({ icon: Icon, color, label, desc }) => (
                <div key={label} className="flex items-center gap-2 p-2 rounded-lg bg-navy-800/50">
                  <Icon size={13} className={color} />
                  <div>
                    <div className="text-xs font-medium text-slate-300">{label}</div>
                    <div className="text-xs text-slate-600">{desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-red-900/20 border border-red-700/40 text-red-400 text-sm">
            <AlertCircle size={15} /> {error}
          </div>
        )}

        <button onClick={generate} disabled={loading}
          className="w-full btn-primary py-3 rounded-xl text-white font-semibold flex items-center justify-center gap-2">
          {loading
            ? <><RefreshCw size={16} className="animate-spin" /> Analyzing PDF & Generating Questions...</>
            : <><BookOpen size={16} /> Generate Question Bank</>}
        </button>
      </div>

      {/* Results */}
      {generated && questions.length > 0 && (
        <div className="space-y-4">

          {/* Stats row */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {[
              { label: 'Factual',     count: counts.factual,     color: 'text-amber-400'    },
              { label: 'Conceptual',  count: counts.conceptual,  color: 'text-orange-400'  },
              { label: 'Application', count: counts.application, color: 'text-orange-300' },
              { label: 'Easy',        count: counts.easy,        color: 'text-orange-300' },
              { label: 'Medium',      count: counts.medium,      color: 'text-amber-400'   },
              { label: 'Hard',        count: counts.hard,        color: 'text-red-400'     },
            ].map(s => (
              <div key={s.label} className="glass-card rounded-xl p-3 text-center">
                <div className={`text-xl font-display font-bold ${s.color}`}>{s.count}</div>
                <div className="text-xs text-slate-600 mt-0.5">{s.label}</div>
              </div>
            ))}
          </div>

          {/* Toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Search */}
            <div className="flex items-center gap-2 glass-card rounded-xl px-3 py-2 flex-1 min-w-48">
              <Search size={13} className="text-slate-500" />
              <input value={search} onChange={e => setSearch(e.target.value)}
                placeholder="Search questions..."
                className="bg-transparent text-sm text-slate-300 placeholder-slate-600 outline-none flex-1" />
            </div>
            {/* Type filter */}
            <select value={filterType} onChange={e => setFilterType(e.target.value)}
              className="glass-card rounded-xl px-3 py-2 text-sm text-slate-300 outline-none border border-violet-900/30 bg-navy-900">
              <option value="all">All Types</option>
              <option value="factual">Factual</option>
              <option value="conceptual">Conceptual</option>
              <option value="application">Application</option>
            </select>
            {/* Difficulty filter */}
            <select value={filterDiff} onChange={e => setFilterDiff(e.target.value)}
              className="glass-card rounded-xl px-3 py-2 text-sm text-slate-300 outline-none border border-violet-900/30 bg-navy-900">
              <option value="all">All Levels</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
            {/* Expand/Collapse */}
            <button onClick={expandAll}
              className="btn-secondary px-3 py-2 rounded-xl text-xs text-slate-400 flex items-center gap-1">
              <ChevronDown size={13} /> All
            </button>
            <button onClick={collapseAll}
              className="btn-secondary px-3 py-2 rounded-xl text-xs text-slate-400 flex items-center gap-1">
              <ChevronUp size={13} /> Close
            </button>
            {/* Download */}
            <button onClick={download}
              className="btn-secondary px-3 py-2 rounded-xl text-xs text-slate-400 flex items-center gap-1 hover:text-orange-300">
              <Download size={13} /> Save
            </button>
          </div>

          {/* Count */}
          <p className="text-xs text-slate-600">
            Showing {filtered.length} of {questions.length} questions
            {search && ` matching "${search}"`}
          </p>

          {/* Question cards */}
          <div className="space-y-3">
            {filtered.length > 0
              ? filtered.map((q, i) => (
                  <QCard key={i} q={q} index={i} open={isOpen(i)} toggle={toggle} />
                ))
              : (
                <div className="glass-card rounded-2xl p-8 text-center text-slate-500 text-sm">
                  No questions match your filter. Try clearing the search or filter.
                </div>
              )
            }
          </div>

          {/* Tip */}
          <div className="p-4 rounded-xl bg-violet-900/10 border border-violet-700/20 text-xs text-slate-500">
            💡 <strong className="text-orange-400">Tip:</strong> Click any question to reveal the answer. Use the Save button to download the full question bank as a text file.
          </div>
        </div>
      )}

      {/* Empty state before generation */}
      {!generated && (
        <div className="glass-card rounded-2xl p-12 text-center space-y-3">
          <div className="text-5xl animate-float">📖</div>
          <div className="font-display font-semibold text-white">Ready to generate</div>
          <div className="text-slate-500 text-sm max-w-xs mx-auto">
            Upload a PDF first, pick your language and number of questions, then hit Generate.
          </div>
          <a href="/upload" className="inline-block mt-2 btn-primary px-6 py-2.5 rounded-xl text-white text-sm font-medium">
            Upload a Document
          </a>
        </div>
      )}
    </div>
  )
}
