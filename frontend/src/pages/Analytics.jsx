import { useState, useEffect } from 'react'
import { BarChart2, TrendingUp, Target, RefreshCw, AlertCircle, Zap, BookOpen, ArrowRight } from 'lucide-react'
import { api } from '../utils/api'

/* ══════════════════════════════════════════
   RADAR CHART — pure SVG, no library
══════════════════════════════════════════ */
function RadarChart({ topics }) {
  const SIZE = 320
  const CX = SIZE / 2
  const CY = SIZE / 2
  const R = 110
  const LEVELS = 5
  const n = topics.length
  if (n < 3) return null

  const angle = (i) => (2 * Math.PI * i) / n - Math.PI / 2
  const pt = (i, radius) => ({
    x: CX + radius * Math.cos(angle(i)),
    y: CY + radius * Math.sin(angle(i)),
  })

  const statusColor = { strong: '#34d399', needs_work: '#fbbf24', weak: '#f87171' }

  // grid rings
  const rings = Array.from({ length: LEVELS }, (_, lvl) => {
    const rad = (R / LEVELS) * (lvl + 1)
    return Array.from({ length: n }, (_, i) => {
      const p = pt(i, rad)
      return `${p.x},${p.y}`
    }).join(' ')
  })

  // data polygon
  const dataPoly = topics.map((t, i) => {
    const rad = (t.average / 100) * R
    const p = pt(i, rad)
    return `${p.x},${p.y}`
  }).join(' ')

  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="w-full max-w-sm mx-auto drop-shadow-lg">
      {/* rings */}
      {rings.map((pts, i) => (
        <polygon key={i} points={pts} fill="none"
          stroke="rgba(139,92,246,0.15)" strokeWidth="1" />
      ))}
      {/* % labels on rightmost axis */}
      {Array.from({ length: LEVELS }, (_, i) => {
        const rad = (R / LEVELS) * (i + 1)
        return (
          <text key={i} x={CX + rad + 3} y={CY + 4}
            fontSize="7" fill="rgba(139,92,246,0.5)" fontFamily="monospace">
            {((i + 1) * 20)}%
          </text>
        )
      })}
      {/* axes */}
      {topics.map((_, i) => {
        const p = pt(i, R)
        return <line key={i} x1={CX} y1={CY} x2={p.x} y2={p.y}
          stroke="rgba(139,92,246,0.2)" strokeWidth="1" />
      })}
      {/* data fill */}
      <polygon points={dataPoly}
        fill="rgba(139,92,246,0.18)"
        stroke="#a78bfa" strokeWidth="2.5" strokeLinejoin="round" />
      {/* dots */}
      {topics.map((t, i) => {
        const rad = (t.average / 100) * R
        const p = pt(i, rad)
        return (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r="6"
              fill={statusColor[t.status] || '#a78bfa'}
              stroke="#050814" strokeWidth="2" />
            <circle cx={p.x} cy={p.y} r="3" fill="white" opacity="0.6" />
          </g>
        )
      })}
      {/* labels */}
      {topics.map((t, i) => {
        const p = pt(i, R + 26)
        const col = statusColor[t.status] || '#94a3b8'
        return (
          <text key={i} x={p.x} y={p.y}
            textAnchor="middle" dominantBaseline="middle"
            fontSize="10" fill={col}
            fontFamily="Space Grotesk, sans-serif" fontWeight="700">
            {t.topic.length > 9 ? t.topic.slice(0, 8) + '…' : t.topic}
          </text>
        )
      })}
      {/* center */}
      <circle cx={CX} cy={CY} r="4" fill="#7c3aed"
        style={{ filter: 'drop-shadow(0 0 6px #7c3aed)' }} />
    </svg>
  )
}

/* ══════════════════════════════════════════
   ANIMATED SKILL BAR
══════════════════════════════════════════ */
function SkillBar({ topic, average, status, attempts }) {
  const cfg = {
    strong:     { bar: 'from-emerald-500 to-emerald-400', text: 'text-emerald-400', badge: 'bg-emerald-900/30 border-emerald-700/40 text-emerald-400', emoji: '✅' },
    needs_work: { bar: 'from-amber-500 to-yellow-400',   text: 'text-amber-400',   badge: 'bg-amber-900/30 border-amber-700/40 text-amber-400',   emoji: '⚠️' },
    weak:       { bar: 'from-red-500 to-red-400',        text: 'text-red-400',      badge: 'bg-red-900/30 border-red-700/40 text-red-400',          emoji: '❌' },
  }
  const c = cfg[status] || cfg.needs_work
  const label = { strong: 'Strong', needs_work: 'Needs Work', weak: 'Weak' }
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm">{c.emoji}</span>
          <span className="text-sm font-medium text-slate-300">{topic}</span>
          <span className="text-xs text-slate-600">{attempts} quiz{attempts !== 1 ? 'zes' : ''}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className={`text-xs px-2 py-0.5 rounded-full border ${c.badge}`}>{label[status]}</span>
          <span className={`text-sm font-bold font-display ${c.text}`}>{average}%</span>
        </div>
      </div>
      <div className="h-2.5 bg-black/30 rounded-full overflow-hidden">
        <div className={`h-full bg-gradient-to-r ${c.bar} rounded-full transition-all duration-1000`}
          style={{ width: `${average}%` }} />
      </div>
    </div>
  )
}

/* ══════════════════════════════════════════
   IMPROVEMENT TIPS
══════════════════════════════════════════ */
function ImprovementTips({ topics }) {
  const weak = topics.filter(t => t.status === 'weak')
  const needsWork = topics.filter(t => t.status === 'needs_work')
  const strong = topics.filter(t => t.status === 'strong')
  if (weak.length === 0 && needsWork.length === 0) return null

  return (
    <div className="glass-card rounded-2xl p-5 space-y-3">
      <div className="flex items-center gap-2">
        <div className="w-7 h-7 rounded-lg bg-amber-900/40 flex items-center justify-center">
          <Target size={14} className="text-amber-400" />
        </div>
        <h3 className="font-display font-semibold text-white">Your Study Roadmap</h3>
      </div>

      {weak.length > 0 && (
        <div className="p-3 rounded-xl bg-red-900/10 border border-red-700/20 space-y-1">
          <div className="text-xs font-semibold text-red-400 uppercase tracking-wider">🚨 Priority — Needs Urgent Work</div>
          {weak.map(t => (
            <div key={t.topic} className="flex items-center gap-2 text-sm text-slate-300">
              <ArrowRight size={12} className="text-red-400 flex-shrink-0" />
              <span><strong className="text-red-300">{t.topic}</strong> — only {t.average}% avg. Upload more notes on this topic and retake the quiz.</span>
            </div>
          ))}
        </div>
      )}

      {needsWork.length > 0 && (
        <div className="p-3 rounded-xl bg-amber-900/10 border border-amber-700/20 space-y-1">
          <div className="text-xs font-semibold text-amber-400 uppercase tracking-wider">📚 Improve These Topics</div>
          {needsWork.map(t => (
            <div key={t.topic} className="flex items-center gap-2 text-sm text-slate-300">
              <ArrowRight size={12} className="text-amber-400 flex-shrink-0" />
              <span><strong className="text-amber-300">{t.topic}</strong> — at {t.average}%. Review the material and aim for 75%+.</span>
            </div>
          ))}
        </div>
      )}

      {strong.length > 0 && (
        <div className="p-3 rounded-xl bg-emerald-900/10 border border-emerald-700/20">
          <div className="text-xs font-semibold text-emerald-400 uppercase tracking-wider mb-1">🏆 You're Crushing These</div>
          <div className="text-sm text-slate-400">{strong.map(t => t.topic).join(', ')} — great work! Keep revising to maintain your score.</div>
        </div>
      )}
    </div>
  )
}

/* ══════════════════════════════════════════
   MAIN PAGE
══════════════════════════════════════════ */
export default function Analytics() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true); setError('')
    try {
      const res = await api.analytics()
      setData(res.data)
    } catch {
      setError('Could not load analytics. Make sure the backend is running.')
    } finally { setLoading(false) }
  }

  useEffect(() => { load() }, [])

  const tp = data?.topic_performance || []
  const strong    = tp.filter(t => t.status === 'strong').length
  const weak      = tp.filter(t => t.status === 'weak').length
  const needsWork = tp.filter(t => t.status === 'needs_work').length

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-display font-bold text-white">Skill Analytics</h1>
          <p className="text-slate-400 mt-1 text-sm">Your personal study radar — know exactly where you stand.</p>
        </div>
        <button onClick={load} className="btn-secondary p-2 rounded-xl text-slate-400 hover:text-slate-200">
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-red-900/20 border border-red-700/40 text-red-400 text-sm">
          <AlertCircle size={16} /> {error}
        </div>
      )}

      {loading && !data && (
        <div className="glass-card rounded-2xl p-12 text-center text-slate-500">
          <RefreshCw size={24} className="animate-spin mx-auto mb-3" />
          Loading your skill data...
        </div>
      )}

      {/* Empty state */}
      {data && data.total_quizzes === 0 && (
        <div className="glass-card rounded-2xl p-14 text-center space-y-4">
          <div className="text-6xl animate-float">📊</div>
          <div className="font-display font-bold text-xl text-white">Your radar is empty</div>
          <div className="text-slate-500 text-sm max-w-xs mx-auto">
            Take quizzes on different topics and your skill radar chart will appear here automatically.
          </div>
          <a href="/quiz" className="inline-block btn-primary px-6 py-2.5 rounded-xl text-white text-sm font-medium mt-2">
            Take Your First Quiz
          </a>
        </div>
      )}

      {data && data.total_quizzes > 0 && (
        <>
          {/* Stats row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Overall Avg',    value: `${data.overall_average}%`, icon: Target,     color: 'text-orange-400', glow: 'from-violet-900/40 to-transparent' },
              { label: 'Quizzes Taken',  value: data.total_quizzes,         icon: BarChart2,  color: 'text-cyan-400',   glow: 'from-cyan-900/40 to-transparent' },
              { label: 'Strong Topics',  value: strong,                     icon: TrendingUp, color: 'text-emerald-400',glow: 'from-emerald-900/40 to-transparent' },
              { label: 'Need Attention', value: weak + needsWork,           icon: Zap,        color: 'text-amber-400',  glow: 'from-amber-900/40 to-transparent' },
            ].map(({ label, value, icon: Icon, color, glow }) => (
              <div key={label} className={`glass-card rounded-xl p-4 bg-gradient-to-br ${glow}`}>
                <Icon size={18} className={`${color} mb-2`} />
                <div className={`text-2xl font-display font-bold ${color}`}>{value}</div>
                <div className="text-xs text-slate-500 mt-0.5">{label}</div>
              </div>
            ))}
          </div>

          {/* Radar + bars */}
          {tp.length > 0 && (
            <div className="glass-card rounded-2xl p-6 space-y-6">
              <div className="flex items-center gap-2">
                <BookOpen size={16} className="text-orange-400" />
                <h2 className="font-display font-semibold text-white">Skill Radar</h2>
                {tp.length < 3 && (
                  <span className="text-xs text-slate-500 ml-auto">
                    Quiz {3 - tp.length} more topic{3 - tp.length !== 1 ? 's' : ''} to unlock radar chart
                  </span>
                )}
              </div>

              {tp.length >= 3 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-center">
                  <div>
                    <RadarChart topics={tp} />
                    <div className="flex justify-center gap-5 mt-3">
                      {[['#34d399', 'Strong'], ['#fbbf24', 'Needs Work'], ['#f87171', 'Weak']].map(([c, l]) => (
                        <div key={l} className="flex items-center gap-1.5 text-xs text-slate-500">
                          <div className="w-2.5 h-2.5 rounded-full" style={{ background: c, boxShadow: `0 0 6px ${c}` }} />
                          {l}
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-4">
                    {tp.map(t => <SkillBar key={t.topic} {...t} />)}
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {tp.map(t => <SkillBar key={t.topic} {...t} />)}
                </div>
              )}
            </div>
          )}

          {/* Improvement tips */}
          {tp.length > 0 && <ImprovementTips topics={tp} />}

          {/* Recent history */}
          {data.recent_quizzes?.length > 0 && (
            <div className="glass-card rounded-2xl p-6 space-y-3">
              <h2 className="font-display font-semibold text-white">Recent Quiz History</h2>
              <div className="space-y-2">
                {data.recent_quizzes.map((q, i) => {
                  const pct = q.percentage
                  const col = pct >= 75 ? 'text-emerald-400' : pct >= 50 ? 'text-amber-400' : 'text-red-400'
                  const date = new Date(q.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
                  return (
                    <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-black/30 border border-orange-900/20">
                      <div className={`text-xl font-display font-bold ${col} w-12 text-center`}>{pct}%</div>
                      <div className="flex-1">
                        <div className="text-sm font-medium text-slate-300">{q.topic}</div>
                        <div className="text-xs text-slate-500">{q.score}/{q.total} correct · {date}</div>
                      </div>
                      <div className="text-xl">{pct >= 75 ? '🏆' : pct >= 50 ? '⭐' : '💪'}</div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
