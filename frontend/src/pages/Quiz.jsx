import { useState } from 'react'
import { Trophy, Star, Zap, RefreshCw, ChevronRight, CheckCircle, XCircle, Award } from 'lucide-react'
import { api } from '../utils/api'

const BADGES = [
  { threshold:100, emoji:'🏆', label:'Perfect Score!',  color:'text-yellow-400' },
  { threshold:80,  emoji:'⭐', label:'Excellent!',       color:'text-amber-400'  },
  { threshold:60,  emoji:'👍', label:'Good Job!',        color:'text-orange-400' },
  { threshold:40,  emoji:'📚', label:'Keep Studying!',   color:'text-orange-500' },
  { threshold:0,   emoji:'💪', label:'Try Again!',       color:'text-stone-400'  },
]
const getBadge = pct => BADGES.find(b=>pct>=b.threshold)

export default function Quiz() {
  const [step, setStep]         = useState('setup')
  const [numQ, setNumQ]         = useState(5)
  const [topic, setTopic]       = useState('General')
  const [questions, setQs]      = useState([])
  const [current, setCurrent]   = useState(0)
  const [answers, setAnswers]   = useState([])
  const [selected, setSelected] = useState(null)
  const [revealed, setRevealed] = useState(false)
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState('')
  const [xp, setXp]             = useState(0)

  const startQuiz = async () => {
    setError(''); setLoading(true)
    try {
      const res = await api.quiz(numQ, topic)
      setQs(res.data.questions); setAnswers([]); setCurrent(0)
      setSelected(null); setRevealed(false); setXp(0); setStep('quiz')
    } catch(e) { setError(e.response?.data?.detail||'Upload a document first.') }
    finally { setLoading(false) }
  }

  const selectOption = (idx) => {
    if (revealed) return
    setSelected(idx); setRevealed(true)
    const correct = questions[current].correct
    setXp(prev=>prev+(idx===correct?20:0))
    setAnswers(prev=>[...prev,{selected:idx,correct,isCorrect:idx===correct}])
  }

  const next = () => {
    if (current+1<questions.length) { setCurrent(p=>p+1); setSelected(null); setRevealed(false) }
    else {
      const score = answers.filter(a=>a.isCorrect).length
      api.submitQuizResult(score, questions.length, topic).catch(()=>{})
      setStep('result')
    }
  }

  if (step==='setup') return (
    <div className="max-w-xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-display font-bold text-stone-100">Quiz Generator</h1>
        <p className="text-stone-500 mt-1 text-sm">Generate MCQs from your uploaded documents. Earn XP!</p>
      </div>
      <div className="glass-card rounded-2xl p-6 space-y-5 border border-orange-900/30">
        <div className="space-y-2">
          <label className="text-xs font-semibold text-stone-500 uppercase tracking-wider">Number of Questions</label>
          <div className="flex gap-2">
            {[3,5,10].map(n=>(
              <button key={n} onClick={()=>setNumQ(n)}
                className={`flex-1 py-2 rounded-xl text-sm font-medium border transition-all ${
                  numQ===n?'bg-orange-700/30 border-orange-600/60 text-orange-300':'border-orange-900/30 text-stone-500 hover:border-orange-800/50'}`}>
                {n} Qs
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-2">
          <label className="text-xs font-semibold text-stone-500 uppercase tracking-wider">Topic Label</label>
          <input value={topic} onChange={e=>setTopic(e.target.value)}
            placeholder="e.g. Networks, OS, DBMS..."
            className="w-full bg-black/30 border border-orange-900/30 rounded-xl px-4 py-2.5 text-stone-200 text-sm outline-none focus:border-orange-700/60 placeholder-stone-700"/>
        </div>
        {error && <div className="p-3 rounded-xl bg-red-900/20 border border-red-800/30 text-red-400 text-sm">{error}</div>}
        <button onClick={startQuiz} disabled={loading}
          className="w-full btn-primary py-3 rounded-xl text-white font-semibold flex items-center justify-center gap-2">
          {loading?<><RefreshCw size={15} className="animate-spin"/>Generating...</>:<><Zap size={15}/>Generate Quiz</>}
        </button>
      </div>
      <div className="grid grid-cols-3 gap-3 text-center">
        {[['🎯','20 XP','per correct'],['⭐','Badges','for high scores'],['📊','Analytics','track progress']].map(([e,t,d])=>(
          <div key={t} className="glass-card rounded-xl p-3 border border-orange-900/20">
            <div className="text-2xl mb-1">{e}</div>
            <div className="text-xs font-medium text-orange-400">{t}</div>
            <div className="text-xs text-stone-600">{d}</div>
          </div>
        ))}
      </div>
    </div>
  )

  if (step==='quiz') {
    const q = questions[current]
    return (
      <div className="max-w-xl mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <div className="text-sm text-stone-600">Q {current+1} / {questions.length}</div>
          <div className="flex items-center gap-1.5 text-amber-400 text-sm font-medium">
            <Star size={14} fill="currentColor"/> {xp} XP
          </div>
        </div>
        <div className="h-1.5 bg-black/40 rounded-full overflow-hidden">
          <div className="h-full bg-gradient-to-r from-orange-600 to-amber-500 rounded-full transition-all duration-500"
            style={{width:`${(current/questions.length)*100}%`}}/>
        </div>
        <div className="glass-card rounded-2xl p-6 space-y-4 border border-orange-900/30">
          <h2 className="text-lg font-display font-semibold text-stone-100 leading-snug">{q.question}</h2>
          <div className="space-y-2.5">
            {q.options.map((opt,i)=>{
              const letter='ABCD'[i]
              let cls='border-orange-900/30 text-stone-400 hover:border-orange-700/50 hover:bg-orange-900/10'
              if(revealed){
                if(i===q.correct) cls='border-orange-500/60 bg-orange-900/20 text-orange-300'
                else if(i===selected&&i!==q.correct) cls='border-red-600/50 bg-red-900/20 text-red-300'
                else cls='border-orange-900/20 text-stone-600 opacity-40'
              }
              return (
                <button key={i} onClick={()=>selectOption(i)}
                  className={`w-full text-left flex items-center gap-3 px-4 py-3 rounded-xl border transition-all ${cls}`}>
                  <span className="w-6 h-6 rounded-lg bg-black/30 flex items-center justify-center text-xs font-bold flex-shrink-0">{letter}</span>
                  <span className="text-sm">{opt}</span>
                  {revealed&&i===q.correct&&<CheckCircle size={15} className="text-orange-400 ml-auto flex-shrink-0"/>}
                  {revealed&&i===selected&&i!==q.correct&&<XCircle size={15} className="text-red-400 ml-auto flex-shrink-0"/>}
                </button>
              )
            })}
          </div>
          {revealed&&(
            <div className="p-3 rounded-xl bg-orange-900/10 border border-orange-800/20">
              <p className="text-xs text-stone-400"><span className="text-orange-400 font-medium">Explanation: </span>{q.explanation}</p>
            </div>
          )}
        </div>
        {revealed&&(
          <button onClick={next} className="w-full btn-primary py-3 rounded-xl text-white font-semibold flex items-center justify-center gap-2">
            {current+1<questions.length?'Next Question':'See Results'}<ChevronRight size={15}/>
          </button>
        )}
      </div>
    )
  }

  if (step==='result') {
    const score=answers.filter(a=>a.isCorrect).length
    const pct=Math.round((score/questions.length)*100)
    const badge=getBadge(pct)
    return (
      <div className="max-w-xl mx-auto space-y-6 text-center">
        <div className="glass-card rounded-2xl p-8 space-y-4 border border-orange-900/30">
          <div className="text-6xl animate-float">{badge.emoji}</div>
          <div className={`text-2xl font-display font-bold ${badge.color}`}>{badge.label}</div>
          <div className="text-5xl font-display font-bold orange-gradient-text">{pct}%</div>
          <div className="text-stone-500 text-sm">{score} of {questions.length} correct</div>
          <div className="flex items-center justify-center gap-2 text-amber-400 font-medium">
            <Star size={16} fill="currentColor"/> {score*20} XP earned
          </div>
          <div className="grid grid-cols-3 gap-3 pt-2">
            {[[score,'Correct','text-orange-400','bg-orange-900/20 border-orange-800/30'],
              [questions.length-score,'Wrong','text-red-400','bg-red-900/20 border-red-800/30'],
              [`${pct}%`,'Score','text-amber-400','bg-amber-900/20 border-amber-800/30']].map(([v,l,tc,bg])=>(
              <div key={l} className={`${bg} border rounded-xl p-3`}>
                <div className={`text-xl font-bold ${tc}`}>{v}</div>
                <div className="text-xs text-stone-600">{l}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="flex gap-3">
          <button onClick={()=>setStep('setup')} className="flex-1 btn-primary py-3 rounded-xl text-white font-semibold">Try Again</button>
          <a href="/analytics" className="flex-1 btn-secondary py-3 rounded-xl text-stone-300 font-semibold flex items-center justify-center gap-2">
            <Award size={15}/> View Progress
          </a>
        </div>
      </div>
    )
  }
}
