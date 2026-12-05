import { useState } from 'react'
import { Brain, Mail, Lock, User, Eye, EyeOff, AlertCircle, RefreshCw, Wand2, NotebookPen, MessageSquare, Trophy, ShieldCheck } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { errMsg } from '../utils/api'

const PERKS = [
  { icon: MessageSquare, text: 'Chat with your notes in English, Hindi or Telugu' },
  { icon: Wand2,         text: 'Unlimited unique MCQs, fill-in-the-blanks, short & long answers' },
  { icon: NotebookPen,   text: 'Detailed topic-wise summaries and study notes from any file' },
  { icon: Trophy,        text: 'Quizzes and progress tracking, saved to your account' },
]

function Field({ icon: Icon, label, right, ...props }) {
  return (
    <label className="block">
      <span className="text-xs text-stone-500">{label}</span>
      <div className="mt-1 flex items-center gap-2 bg-black/30 border border-orange-900/30 focus-within:border-orange-600/70 rounded-xl px-3 transition-colors">
        <Icon size={15} className="text-orange-700 flex-shrink-0" />
        <input {...props} className="flex-1 bg-transparent py-2.5 text-sm text-stone-100 placeholder-stone-700 outline-none min-w-0" />
        {right}
      </div>
    </label>
  )
}

export default function Auth() {
  const { login, signup } = useAuth()
  const [mode, setMode]       = useState('login')            // login | signup
  const [name, setName]       = useState('')
  const [email, setEmail]     = useState('')
  const [password, setPass]   = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow]       = useState(false)
  const [error, setError]     = useState('')
  const [busy, setBusy]       = useState(false)

  const isSignup = mode === 'signup'
  const switchMode = (m) => { setMode(m); setError('') }

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (isSignup) {
      if (!name.trim()) return setError('Please enter your name.')
      if (password.length < 8) return setError('Password must be at least 8 characters.')
      if (password !== confirm) return setError('The two passwords do not match.')
    }
    setBusy(true)
    try {
      if (isSignup) await signup(name.trim(), email.trim(), password)
      else await login(email.trim(), password)
    } catch (err) {
      setError(errMsg(err, 'Something went wrong. Please try again.'))
    } finally { setBusy(false) }
  }

  const eye = (
    <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}
      className="text-stone-600 hover:text-orange-400 flex-shrink-0">
      {show ? <EyeOff size={15} /> : <Eye size={15} />}
    </button>
  )

  return (
    <div className="min-h-screen app-bg flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-4xl grid md:grid-cols-2 gap-8 items-center">

        {/* brand side */}
        <div className="hidden md:block pr-4">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center shadow-lg shadow-orange-900/40">
              <Brain size={24} className="text-white" />
            </div>
            <div>
              <div className="font-display font-bold text-2xl orange-gradient-text">StudyMind</div>
              <div className="text-xs text-orange-700/70 font-mono -mt-0.5">AI study assistant</div>
            </div>
          </div>
          <h1 className="text-3xl font-display font-bold text-stone-100 leading-tight">
            Study smarter with your <span className="orange-gradient-text">own notes</span>.
          </h1>
          <p className="text-stone-500 mt-3 text-sm">Create a free account to upload your material and keep your documents, questions and progress private to you.</p>
          <ul className="mt-6 space-y-3">
            {PERKS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3 text-sm text-stone-400">
                <span className="w-7 h-7 rounded-lg bg-orange-900/30 border border-orange-800/30 flex items-center justify-center flex-shrink-0"><Icon size={14} className="text-orange-400" /></span>
                <span className="pt-0.5">{text}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* form */}
        <div className="glass-card rounded-3xl p-6 sm:p-8 border border-orange-900/30">
          <div className="md:hidden flex items-center gap-2.5 mb-5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center"><Brain size={18} className="text-white" /></div>
            <span className="font-display font-bold text-lg orange-gradient-text">StudyMind AI</span>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black/30 border border-orange-900/30 mb-6">
            {[['login', 'Sign in'], ['signup', 'Create account']].map(([id, label]) => (
              <button key={id} type="button" onClick={() => switchMode(id)}
                className={`py-2 rounded-lg text-sm font-medium transition-all ${mode === id ? 'bg-orange-600/30 text-orange-200 border border-orange-600/40' : 'text-stone-500 hover:text-orange-300 border border-transparent'}`}>
                {label}
              </button>
            ))}
          </div>

          <h2 className="text-xl font-display font-bold text-stone-100">{isSignup ? 'Create your account' : 'Welcome back'}</h2>
          <p className="text-stone-500 text-sm mt-1 mb-5">{isSignup ? 'It only takes a few seconds.' : 'Sign in to continue studying.'}</p>

          <form onSubmit={submit} className="space-y-4" noValidate>
            {isSignup && <Field icon={User} label="Your name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Priya" autoComplete="name" maxLength={60} />}
            <Field icon={Mail} label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" />
            <Field icon={Lock} label="Password" type={show ? 'text' : 'password'} value={password} onChange={(e) => setPass(e.target.value)}
              placeholder={isSignup ? 'At least 8 characters' : 'Your password'} autoComplete={isSignup ? 'new-password' : 'current-password'} right={eye} />
            {isSignup && <Field icon={Lock} label="Confirm password" type={show ? 'text' : 'password'} value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Type it again" autoComplete="new-password" />}

            {error && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-red-900/20 border border-red-800/40 text-red-400 text-sm">
                <AlertCircle size={15} className="mt-0.5 flex-shrink-0" /> <span>{error}</span>
              </div>
            )}

            <button type="submit" disabled={busy || !email || !password}
              className="w-full btn-primary py-3 rounded-xl text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-60">
              {busy ? <><RefreshCw size={16} className="animate-spin" /> Please wait…</> : isSignup ? 'Create account' : 'Sign in'}
            </button>
          </form>

          <p className="text-center text-sm text-stone-600 mt-5">
            {isSignup ? 'Already have an account?' : 'New to StudyMind?'}{' '}
            <button type="button" onClick={() => switchMode(isSignup ? 'login' : 'signup')} className="text-orange-400 hover:text-orange-300 font-medium">
              {isSignup ? 'Sign in' : 'Create an account'}
            </button>
          </p>
          <p className="flex items-center justify-center gap-1.5 text-[11px] text-stone-700 mt-4">
            <ShieldCheck size={12} /> Passwords are stored securely hashed. Your documents are private to your account.
          </p>
        </div>
      </div>
    </div>
  )
}
