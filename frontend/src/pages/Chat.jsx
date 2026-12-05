import { useState, useRef, useEffect } from 'react'
import { Send, Bot, User, Zap, BookOpen, MessageSquare, Trophy, Brain, Globe } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { api, errMsg } from '../utils/api'

const AGENT_INFO = {
  QA:      { label:'QA Agent',      icon:BookOpen,      color:'text-amber-400',  bg:'bg-amber-900/20 border-amber-800/30' },
  SUMMARY: { label:'Summary Agent', icon:Zap,           color:'text-orange-400', bg:'bg-orange-900/20 border-orange-800/30' },
  EXPLAIN: { label:'Explain Agent', icon:MessageSquare, color:'text-yellow-400', bg:'bg-yellow-900/20 border-yellow-800/30' },
  QUIZ:    { label:'Quiz Agent',    icon:Trophy,        color:'text-orange-300', bg:'bg-orange-900/20 border-orange-800/30' },
  system:  { label:'System',        icon:Brain,         color:'text-stone-400',  bg:'bg-stone-900/20 border-stone-700/30' },
}

const LANGS = [
  { value:'english', label:'🇬🇧 English' },
  { value:'hindi',   label:'🇮🇳 Hindi'   },
  { value:'telugu',  label:'🏳️ Telugu'  },
]

const isDetailedSummaryAsk = (q) =>
  /summar|topic[\s-]*wise/i.test(q) && !/\b(short|brief|quick|tl;?dr|one[- ]line|nutshell|few lines)\b/i.test(q)

const SUGGESTIONS = [
  'Summarize topic-wise from the document','What are the key concepts?',
  'Explain the main topic simply','Generate a quick quiz',
]

function AgentBadge({ agent }) {
  const info = AGENT_INFO[agent] || AGENT_INFO.system
  const Icon = info.icon
  return (
    <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border ${info.bg} ${info.color}`}>
      <Icon size={10}/> {info.label}
    </span>
  )
}

function Bubble({ msg }) {
  const isUser = msg.role === 'user'
  return (
    <div className={`flex gap-3 ${isUser?'justify-end':'justify-start'}`}>
      {!isUser && (
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-orange-600 to-amber-700 flex items-center justify-center flex-shrink-0 mt-0.5 shadow-lg shadow-orange-900/40">
          <Bot size={15} className="text-white"/>
        </div>
      )}
      <div className={`max-w-[88%] min-w-0 flex flex-col gap-1 ${isUser?'items-end':'items-start'}`}>
        {msg.agent && <AgentBadge agent={msg.agent}/>}
        <div className={`px-4 py-3 rounded-2xl text-sm leading-relaxed min-w-0 max-w-full ${
          isUser
            ? 'whitespace-pre-wrap bg-gradient-to-br from-orange-700 to-orange-800 text-white rounded-tr-sm shadow-lg shadow-orange-900/30'
            : 'glass-card text-stone-200 rounded-tl-sm md-notes md-chat'
        }`}>
          {isUser ? msg.content : (
            <ReactMarkdown remarkPlugins={[remarkGfm]}
              components={{ table: ({ node, ...p }) => <div className="table-wrap"><table {...p} /></div> }}>
              {msg.content}
            </ReactMarkdown>
          )}
        </div>
      </div>
      {isUser && (
        <div className="w-8 h-8 rounded-lg bg-stone-800 flex items-center justify-center flex-shrink-0 mt-0.5">
          <User size={15} className="text-stone-400"/>
        </div>
      )}
    </div>
  )
}

export default function Chat() {
  const [messages, setMessages] = useState([{
    role:'assistant',
    content:'👋 Hi! Upload a document first, then ask me anything.\n\nTry: "Summarize topic-wise from the document", "Explain [topic] simply", or "Generate a quiz".\n\n🌐 Switch language below — I respond in English, Hindi, or Telugu!',
    agent:null
  }])
  const [input, setInput]       = useState('')
  const [loading, setLoading]   = useState(false)
  const [language, setLanguage] = useState('english')
  const [streaming, setStreaming] = useState(false)
  const bottomRef = useRef()
  useEffect(()=>{ bottomRef.current?.scrollIntoView({behavior:'smooth'}) },[messages])

  // Detailed topic-wise summary: one section at a time, so the answer grows on screen and no request runs too long
  const runSummary = async (query) => {
    const plan = (await api.summaryPrepare()).data
    const secs = plan.sections
    const id = `sum-${Date.now()}`
    let acc = ''
    setStreaming(true)
    setMessages(prev=>[...prev,{id,role:'assistant',agent:'SUMMARY',content:`_Reading your document… writing section 1 of ${secs.length}…_`}])
    const show = (text) => setMessages(prev=>prev.map(m=>m.id===id?{...m,content:text}:m))
    try {
      for (let i = 0; i < secs.length; i++) {
        const sec = secs[i]
        const r = await api.summarySection({ text: sec.text, doc: sec.doc, index: sec.index, total: sec.total, language, request: query })
        const multiDoc = new Set(secs.map(x=>x.doc)).size > 1
        acc += (sec.first ? `${acc ? (multiDoc ? '\n\n---\n\n' : '\n\n') : ''}# 📘 ${sec.doc}\n\n` : '\n\n') + r.data.summary
        show(i < secs.length - 1 ? `${acc}\n\n_Writing section ${i + 2} of ${secs.length}…_` : acc)
      }
      if (plan.note) show(`${acc}\n\n${plan.note}`)
    } catch (e) {
      show(`${acc}${acc ? '\n\n' : ''}> ⚠️ ${errMsg(e, 'The summary stopped early.')} Wait a minute and ask again to continue.`)
    } finally { setStreaming(false) }
  }

  const send = async (text) => {
    const query = text || input.trim()
    if (!query || loading) return
    setInput('')
    setMessages(prev=>[...prev,{role:'user',content:query}])
    setLoading(true)
    try {
      if (isDetailedSummaryAsk(query)) { await runSummary(query); return }
      const res = await api.chat(query, language)
      setMessages(prev=>[...prev,{role:'assistant',content:res.data.answer,agent:res.data.agent}])
    } catch(e) {
      setMessages(prev=>[...prev,{role:'assistant',content:`⚠️ ${errMsg(e, 'Something went wrong. Please try again.')}`,agent:'system'}])
    } finally { setLoading(false) }
  }

  return (
    <div className="max-w-3xl mx-auto flex flex-col" style={{height:'calc(100vh - 120px)'}}>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-stone-100">AI Chat</h1>
          <p className="text-stone-600 text-xs mt-0.5">Router Agent picks the best specialist for your query</p>
        </div>
        <div className="flex items-center gap-2 glass-card rounded-xl px-3 py-1.5 border border-orange-900/30">
          <Globe size={13} className="text-orange-500"/>
          <select value={language} onChange={e=>setLanguage(e.target.value)}
            className="bg-transparent text-sm text-stone-300 outline-none cursor-pointer">
            {LANGS.map(l=>(
              <option key={l.value} value={l.value} className="bg-stone-900">{l.label}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto space-y-4 pr-1 pb-4">
        {messages.map((msg,i)=><Bubble key={i} msg={msg}/>)}
        {loading && !streaming && (
          <div className="flex gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-orange-600 to-amber-700 flex items-center justify-center flex-shrink-0">
              <Bot size={15} className="text-white"/>
            </div>
            <div className="glass-card px-4 py-3 rounded-2xl rounded-tl-sm">
              <div className="flex gap-1.5 items-center h-5">
                {[0,150,300].map(d=>(
                  <span key={d} className="w-2 h-2 rounded-full bg-orange-500 animate-bounce"
                    style={{animationDelay:`${d}ms`}}/>
                ))}
              </div>
            </div>
          </div>
        )}
        <div ref={bottomRef}/>
      </div>

      {messages.length<=1 && (
        <div className="flex flex-wrap gap-2 mb-3">
          {SUGGESTIONS.map(s=>(
            <button key={s} onClick={()=>send(s)}
              className="text-xs px-3 py-1.5 rounded-full bg-orange-900/20 border border-orange-800/30 text-stone-500 hover:text-orange-300 hover:border-orange-700/50 transition-all">
              {s}
            </button>
          ))}
        </div>
      )}

      <div className="glass-card rounded-2xl p-3 flex gap-2 items-end border border-orange-900/30">
        <textarea value={input} onChange={e=>setInput(e.target.value)}
          onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send()}}}
          placeholder={`Ask anything... (${LANGS.find(l=>l.value===language)?.label})`}
          rows={1} className="flex-1 bg-transparent text-stone-200 placeholder-stone-700 text-sm resize-none outline-none py-1"
          style={{maxHeight:'120px'}}/>
        <button onClick={()=>send()} disabled={!input.trim()||loading}
          className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-600 to-orange-800 flex items-center justify-center flex-shrink-0 disabled:opacity-30 hover:from-orange-500 hover:to-orange-700 transition-all shadow-lg shadow-orange-900/40">
          <Send size={15} className="text-white"/>
        </button>
      </div>
    </div>
  )
}
