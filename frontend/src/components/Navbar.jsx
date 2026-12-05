import { Link, useLocation } from 'react-router-dom'
import { Brain, Upload, MessageSquare, Trophy, BarChart2, BookOpen, Sparkles, Wand2, NotebookPen, LogOut } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

const links = [
  { to: '/',          label: 'Home',     icon: Brain },
  { to: '/upload',    label: 'Upload',   icon: Upload },
  { to: '/chat',      label: 'Chat',     icon: MessageSquare },
  { to: '/generate',  label: 'Generate', icon: Wand2 },
  { to: '/notes',     label: 'Notes',    icon: NotebookPen },
  { to: '/quiz',      label: 'Quiz',     icon: Trophy },
  { to: '/qbank',     label: 'Q-Bank',   icon: BookOpen },
  { to: '/predict',   label: 'Predict',  icon: Sparkles },
  { to: '/analytics', label: 'Progress', icon: BarChart2 },
]

export default function Navbar() {
  const loc = useLocation()
  const { user, logout } = useAuth()
  return (
    <nav className="navbar-glass sticky top-0 z-50 border-b border-orange-900/30">
      <div className="max-w-6xl mx-auto px-4 flex items-center justify-between gap-2 h-16">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center shadow-lg shadow-orange-900/40">
            <Brain size={18} className="text-white" />
          </div>
          <div>
            <span className="font-display font-bold text-lg orange-gradient-text">StudyMind</span>
            <span className="text-xs text-orange-700/70 block -mt-1 font-mono">AI</span>
          </div>
        </Link>
        <div className="flex items-center gap-0.5">
          {links.map(({ to, label, icon: Icon }) => {
            const active = loc.pathname === to
            return (
              <Link key={to} to={to} title={label}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-sm font-medium transition-all duration-200 ${
                  active
                    ? 'bg-orange-500/20 text-orange-300 border border-orange-500/40 shadow-sm shadow-orange-900/30'
                    : 'text-slate-500 hover:text-orange-300 hover:bg-orange-900/20'
                }`}>
                <Icon size={15} title={label} />
                <span className="hidden xl:inline">{label}</span>
              </Link>
            )
          })}
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <div className="flex items-center gap-2" title={user?.email}>
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center text-white text-sm font-bold">
              {(user?.name || '?').trim().charAt(0).toUpperCase()}
            </div>
            <span className="hidden md:block text-sm text-stone-400 max-w-[7rem] truncate">{user?.name}</span>
          </div>
          <button onClick={logout} title="Sign out" aria-label="Sign out"
            className="p-2 rounded-xl text-stone-500 hover:text-red-400 hover:bg-red-900/20 transition-all">
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </nav>
  )
}
