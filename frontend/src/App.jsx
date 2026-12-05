import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Navbar from './components/Navbar'
import Dashboard from './pages/Dashboard'
import Upload from './pages/Upload'
import Chat from './pages/Chat'
import Quiz from './pages/Quiz'
import Analytics from './pages/Analytics'
import QuestionBank from './pages/QuestionBank'
import Predictor from './pages/Predictor'
import Generate from './pages/Generate'
import Notes from './pages/Notes'
import Auth from './pages/Auth'
import { AuthProvider, useAuth } from './context/AuthContext'

function Shell() {
  const { user, checking } = useAuth()
  if (checking) {
    return <div className="min-h-screen app-bg flex items-center justify-center text-orange-500/70 text-sm">Loading…</div>
  }
  if (!user) return <Auth />          // not signed in -> sign in / create account first
  return (
    <BrowserRouter>
      <div className="min-h-screen app-bg">
        <Navbar />
        <main className="max-w-5xl mx-auto px-4 py-8">
          <Routes>
            <Route path="/"           element={<Dashboard />} />
            <Route path="/upload"     element={<Upload />} />
            <Route path="/chat"       element={<Chat />} />
            <Route path="/quiz"       element={<Quiz />} />
            <Route path="/analytics"  element={<Analytics />} />
            <Route path="/qbank"      element={<QuestionBank />} />
            <Route path="/predict"    element={<Predictor />} />
            <Route path="/generate"   element={<Generate />} />
            <Route path="/notes"      element={<Notes />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  )
}

export default function App() {
  return <AuthProvider><Shell /></AuthProvider>
}
