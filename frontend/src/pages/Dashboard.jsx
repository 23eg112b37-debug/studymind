import { Link } from 'react-router-dom'
import { Upload, MessageSquare, Trophy, BarChart2, BookOpen, ArrowRight, Brain, Zap, Globe, Sparkles, Wand2, NotebookPen } from 'lucide-react'

const features = [
  { icon: Wand2,        title: 'Question Generator', desc: 'MCQs, fill in the blanks, match the following, short & long answers — from documents, notes or images. Never the same question twice.', to: '/generate', grad: 'from-orange-500 to-red-600', glow: '234,88,12', tag: 'New ✨' },
  { icon: NotebookPen,  title: 'Notes Maker',        desc: 'Turn any PDF, Word file, slides, image or question paper into clean study notes. Export to Word.',  to: '/notes',    grad: 'from-amber-500 to-orange-600', glow: '245,158,11', tag: 'New ✨' },
  { icon: Upload,       title: 'Upload Documents',  desc: 'Up to 10 files — PDF, Word, PPTX, TXT and images — every word indexed into ChromaDB.',             to: '/upload',    grad: 'from-orange-600 to-red-700',    glow: '194,65,12',   tag: 'RAG' },
  { icon: MessageSquare,title: 'AI Chat',            desc: 'Ask anything. Router Agent picks QA, Summary, or Explain automatically.',   to: '/chat',      grad: 'from-amber-500 to-orange-700',  glow: '217,119,6',   tag: 'Multi-Agent' },
  { icon: BookOpen,     title: 'Question Bank',      desc: 'Auto-generates full Q&A banks from your PDF in English, Hindi or Telugu.',  to: '/qbank',     grad: 'from-orange-500 to-amber-700',  glow: '234,88,12',   tag: 'New ✨' },
  { icon: Sparkles,     title: 'Exam Predictor',     desc: 'Upload past question papers — AI finds the pattern and predicts likely questions.', to: '/predict', grad: 'from-amber-500 to-red-600', glow: '217,70,20', tag: 'New ✨' },
  { icon: Trophy,       title: 'Quiz & Rewards',     desc: 'MCQ quizzes from your notes. Earn XP and badges per correct answer.',       to: '/quiz',      grad: 'from-yellow-600 to-orange-700', glow: '202,138,4',   tag: 'Gamified' },
  { icon: BarChart2,    title: 'Skill Analytics',    desc: 'Radar chart of your topic strengths with a personal study roadmap.',        to: '/analytics', grad: 'from-red-700 to-orange-800',    glow: '185,28,28',   tag: 'Analytics' },
  { icon: Globe,        title: '3 Languages',        desc: 'All summaries, explanations and Q&A banks in English, Hindi, Telugu.',      to: '/chat',      grad: 'from-amber-600 to-yellow-700',  glow: '180,83,9',    tag: 'Multilingual' },
]

const steps = [
  { emoji: '📄', num: '01', label: 'Upload PDF' },
  { emoji: '✂️',  num: '02', label: 'Chunk & Embed' },
  { emoji: '🔍', num: '03', label: 'Vector Search' },
  { emoji: '🤖', num: '04', label: 'Agent Responds' },
]

const agents = [
  { name: 'Router',  color: '#fb923c', desc: 'Reads intent' },
  { name: 'QA',      color: '#fbbf24', desc: 'Answers Qs' },
  { name: 'Summary', color: '#f97316', desc: 'Key points' },
  { name: 'Explain', color: '#ea580c', desc: 'Simplifies' },
  { name: 'Quiz',    color: '#d97706', desc: 'MCQs' },
  { name: 'QBank',   color: '#b45309', desc: 'Q&A Bank' },
  { name: 'Predictor', color: '#f59e0b', desc: 'Exam forecast' },
  { name: 'Generator', color: '#fb923c', desc: 'MCQ · Fill · Match · Short · Long' },
  { name: 'Notes',     color: '#fbbf24', desc: 'Study notes' },
  { name: 'Vision',    color: '#ea580c', desc: 'Reads images' },
]

function Particles() {
  const dots = [
    { size:6,  top:'8%',  left:'6%',  color:'#f97316', dur:'7s',  delay:'0s'   },
    { size:4,  top:'20%', left:'91%', color:'#fbbf24', dur:'9s',  delay:'1s'   },
    { size:8,  top:'55%', left:'4%',  color:'#ea580c', dur:'6s',  delay:'2s'   },
    { size:5,  top:'72%', left:'90%', color:'#f97316', dur:'8s',  delay:'0.5s' },
    { size:3,  top:'40%', left:'48%', color:'#d97706', dur:'10s', delay:'3s'   },
    { size:6,  top:'85%', left:'22%', color:'#fbbf24', dur:'7s',  delay:'1.5s' },
    { size:4,  top:'15%', left:'60%', color:'#c2410c', dur:'8s',  delay:'2.5s' },
    { size:5,  top:'65%', left:'75%', color:'#f59e0b', dur:'6s',  delay:'0.8s' },
  ]
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden">
      {dots.map((d,i) => (
        <div key={i} className="absolute rounded-full"
          style={{
            width: d.size, height: d.size,
            top: d.top, left: d.left,
            background: d.color,
            boxShadow: `0 0 ${d.size*3}px ${d.color}, 0 0 ${d.size*6}px ${d.color}44`,
            animation: `float ${d.dur} ease-in-out ${d.delay} infinite`,
            opacity: 0.7,
          }} />
      ))}
    </div>
  )
}

export default function Dashboard() {
  return (
    <div className="space-y-20">

      {/* ══ HERO ══ */}
      <section className="relative text-center py-20 overflow-hidden grid-pattern rounded-3xl">
        <Particles />
        {/* Glow blobs */}
        <div className="absolute top-10 left-1/3 w-96 h-96 rounded-full bg-orange-700/8 blur-3xl animate-pulse-slow pointer-events-none" />
        <div className="absolute bottom-0 right-1/3 w-80 h-80 rounded-full bg-amber-700/8 blur-3xl animate-pulse-slow pointer-events-none" style={{animationDelay:'2.5s'}} />

        <div className="relative z-10 space-y-7 px-4">
          {/* Badge */}
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-orange-700/40 bg-orange-900/20 text-orange-400 text-xs font-medium">
            <Zap size={11} className="animate-pulse" />
            Multi-Agent AI · RAG Pipeline · Vector Search
          </div>

          {/* Headline */}
          <div>
            <h1 className="text-6xl sm:text-7xl font-display font-extrabold leading-none">
              <span className="orange-gradient-text">Study Smarter</span>
            </h1>
            <h1 className="text-5xl sm:text-6xl font-display font-bold text-stone-300 mt-2">
              with AI Agents
            </h1>
          </div>

          <p className="text-stone-400 text-lg max-w-md mx-auto leading-relaxed">
            Upload notes, PDFs, Word files or images. Ten AI agents read, summarize, make notes, generate unique questions and explain —
            in <span className="text-orange-400 font-semibold">English, Hindi & Telugu</span>.
          </p>

          {/* CTAs */}
          <div className="flex flex-wrap gap-3 justify-center">
            <Link to="/upload" className="btn-primary px-8 py-3.5 rounded-2xl text-white font-bold flex items-center gap-2 text-sm">
              <Upload size={16}/> Upload Document
            </Link>
            <Link to="/generate" className="btn-secondary px-8 py-3.5 rounded-2xl text-orange-300 font-bold flex items-center gap-2 text-sm">
              <Wand2 size={16}/> Generate Questions
            </Link>
            <Link to="/notes" className="btn-secondary px-8 py-3.5 rounded-2xl text-orange-300 font-bold flex items-center gap-2 text-sm">
              <NotebookPen size={16}/> Make Notes
            </Link>
          </div>

          {/* Stats */}
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            {[['10','AI Agents'],['RAG','Pipeline'],['ChromaDB','Vector DB'],['3','Languages'],['XP','Rewards']].map(([v,l]) => (
              <div key={l} className="glass-card px-4 py-2 rounded-full flex items-center gap-2">
                <span className="text-sm font-display font-bold orange-gradient-text">{v}</span>
                <span className="text-xs text-stone-500">{l}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══ FEATURES ══ */}
      <section className="space-y-5">
        <div className="flex items-center gap-3">
          <div className="h-px flex-1 bg-gradient-to-r from-transparent to-orange-900/50" />
          <span className="text-xs text-stone-600 font-mono tracking-widest">FEATURES</span>
          <div className="h-px flex-1 bg-gradient-to-l from-transparent to-orange-900/50" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {features.map(({ icon: Icon, title, desc, to, grad, glow, tag }) => (
            <Link key={to+title} to={to}
              className="sheen-card rounded-2xl p-5 group transition-all duration-300 hover:-translate-y-1.5 block"
              onMouseEnter={e => e.currentTarget.style.boxShadow = `0 8px 40px rgba(${glow},0.25), 0 2px 12px rgba(${glow},0.15)`}
              onMouseLeave={e => e.currentTarget.style.boxShadow = ''}>
              <div className="flex items-start justify-between mb-4">
                <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${grad} flex items-center justify-center shadow-lg`}
                  style={{boxShadow:`0 4px 16px rgba(${glow},0.4)`}}>
                  <Icon size={19} className="text-white" />
                </div>
                <span className="text-xs px-2 py-1 rounded-full bg-orange-900/20 border border-orange-800/30 text-orange-500">{tag}</span>
              </div>
              <h3 className="font-display font-semibold text-stone-100 mb-1.5 group-hover:orange-gradient-text transition-all">{title}</h3>
              <p className="text-stone-500 text-sm leading-relaxed">{desc}</p>
              <div className="mt-4 flex items-center gap-1 text-xs text-stone-600 group-hover:text-orange-400 transition-colors">
                Open <ArrowRight size={11} className="group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* ══ HOW IT WORKS ══ */}
      <section className="sheen-card rounded-2xl p-8 space-y-8">
        <div className="text-center">
          <h2 className="text-xl font-display font-bold text-stone-100">How It Works</h2>
          <p className="text-stone-500 text-sm mt-1">From your document to an AI answer in seconds</p>
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          {steps.map((s, i) => (
            <div key={s.num} className="flex items-center gap-3">
              <div className="text-center">
                <div className="w-14 h-14 rounded-2xl bg-orange-900/20 border border-orange-800/30 flex items-center justify-center text-2xl mx-auto mb-2 hover:border-orange-600/50 transition-all hover:shadow-lg hover:shadow-orange-900/30">
                  {s.emoji}
                </div>
                <div className="text-xs font-mono text-orange-700">{s.num}</div>
                <div className="text-xs text-stone-400 mt-0.5 font-medium">{s.label}</div>
              </div>
              {i < steps.length-1 && <div className="text-orange-900 text-xl hidden sm:block mb-4">→</div>}
            </div>
          ))}
        </div>

        {/* Agents */}
        <div className="border-t border-orange-900/30 pt-6">
          <p className="text-center text-xs text-stone-600 mb-4 font-mono tracking-widest">AGENT NETWORK</p>
          <div className="flex flex-wrap justify-center gap-2.5">
            {agents.map(a => (
              <div key={a.name} className="flex items-center gap-2 px-3 py-2 rounded-xl bg-black/30 border border-orange-900/20 hover:border-orange-700/40 transition-colors">
                <div className="w-2 h-2 rounded-full"
                  style={{ background: a.color, boxShadow: `0 0 8px ${a.color}, 0 0 16px ${a.color}44` }} />
                <span className="text-xs font-semibold text-stone-300">{a.name}</span>
                <span className="text-xs text-stone-600">· {a.desc}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <div className="text-center pb-6">
        <p className="text-xs text-stone-700 font-mono tracking-widest">
          RETRIEVAL-AUGMENTED GENERATION · VECTOR EMBEDDINGS · SEMANTIC SEARCH · MULTI-AGENT · DOCUMENT GROUNDING
        </p>
      </div>
    </div>
  )
}
