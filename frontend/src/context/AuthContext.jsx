import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { api, session } from '../utils/api'

const AuthCtx = createContext(null)
export const useAuth = () => useContext(AuthCtx)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => (session.token() ? session.user() : null))
  const [checking, setChecking] = useState(!!session.token())

  // On start: if a token is saved, make sure it is still valid
  useEffect(() => {
    if (!session.token()) { setChecking(false); return }
    api.me()
      .then((r) => { setUser(r.data.user); session.save(session.token(), r.data.user) })
      .catch((e) => { if (e.response?.status === 401) { session.clear(); setUser(null) } })   // offline backend: keep the session
      .finally(() => setChecking(false))
  }, [])

  // The API told us the session is no longer valid
  useEffect(() => {
    const onExpired = () => setUser(null)
    window.addEventListener('auth-expired', onExpired)
    return () => window.removeEventListener('auth-expired', onExpired)
  }, [])

  const finish = (res) => { session.save(res.data.token, res.data.user); setUser(res.data.user) }
  const login  = useCallback(async (email, password) => finish(await api.login(email, password)), [])
  const signup = useCallback(async (name, email, password) => finish(await api.signup(name, email, password)), [])
  const logout = useCallback(() => { session.clear(); setUser(null) }, [])

  return <AuthCtx.Provider value={{ user, checking, login, signup, logout }}>{children}</AuthCtx.Provider>
}
