import axios from 'axios'

// Local development talks to the backend on port 8000. When deployed (built site) the API lives under /api on the same address.
const BASE = import.meta.env.VITE_API_URL ?? (import.meta.env.PROD ? '/api' : 'http://localhost:8000')

// ── login session (token is kept in this browser) ──
const TOKEN_KEY = 'studymind_token'
const USER_KEY  = 'studymind_user'
export const session = {
  token: () => localStorage.getItem(TOKEN_KEY),
  user:  () => { try { return JSON.parse(localStorage.getItem(USER_KEY)) } catch { return null } },
  save:  (token, user) => { localStorage.setItem(TOKEN_KEY, token); localStorage.setItem(USER_KEY, JSON.stringify(user)) },
  clear: () => { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY) },
}
axios.interceptors.request.use((cfg) => {
  const t = session.token()
  if (t) cfg.headers.Authorization = `Bearer ${t}`
  return cfg
})
axios.interceptors.response.use((r) => r, (e) => {
  const isAuthCall = (e.config?.url || '').includes('/auth/')
  if (e.response?.status === 401 && !isAuthCall) {     // session expired / invalid -> back to the sign-in page
    session.clear()
    window.dispatchEvent(new Event('auth-expired'))
  }
  return Promise.reject(e)
})

export const api = {
  signup:           (name, email, password)           => axios.post(`${BASE}/auth/signup`, { name, email, password }),
  login:            (email, password)                 => axios.post(`${BASE}/auth/login`, { email, password }),
  me:               ()                                => axios.get(`${BASE}/auth/me`),

  health:           ()                                => axios.get(`${BASE}/health`),
  upload:           (file)                            => { const f = new FormData(); f.append('file', file); return axios.post(`${BASE}/upload`, f) },
  chat:             (query, language='english')       => axios.post(`${BASE}/chat`,    { query, language }),
  summary:          (language='english')              => axios.post(`${BASE}/summary`, { language }),
  summaryPrepare:   ()                                => axios.post(`${BASE}/summary/prepare`, {}),
  summarySection:   (payload)                         => axios.post(`${BASE}/summary/section`, payload),
  quiz:             (num_questions=5, topic='General')=> axios.post(`${BASE}/quiz`,    { num_questions, topic }),
  explain:          (query, language='english')       => axios.post(`${BASE}/explain`, { query, language }),
  qbank:            (num_questions=10, language='english') => axios.post(`${BASE}/qbank`, { num_questions, language }),
  submitQuizResult: (score, total, topic)             => axios.post(`${BASE}/quiz/result`, { score, total, topic }),
  analytics:        ()                                => axios.get(`${BASE}/analytics`),
  documents:        ()                                => axios.get(`${BASE}/documents`),
  clearDocuments:   ()                                => axios.delete(`${BASE}/documents`),
  deleteDocument:   (name)                            => axios.delete(`${BASE}/documents/${encodeURIComponent(name)}`),
  uploadPaper:      (file)                            => { const f = new FormData(); f.append('file', file); return axios.post(`${BASE}/papers/upload`, f) },
  papers:           ()                                => axios.get(`${BASE}/papers`),
  deletePaper:      (name)                            => axios.delete(`${BASE}/papers/${encodeURIComponent(name)}`),
  predict:          (num_questions=10, language='english') => axios.post(`${BASE}/predict`, { num_questions, language }),

  // ── Question generator (mcq / fill / short / long) ──
  generate:         (payload)                         => axios.post(`${BASE}/generate`, payload),
  extract:          (files)                           => { const f = new FormData(); files.forEach(x => f.append('files', x)); return axios.post(`${BASE}/extract`, f) },
  generateHistory:  ()                                => axios.get(`${BASE}/generate/history`),
  clearGenerateHistory: ()                            => axios.delete(`${BASE}/generate/history`),

  // ── Notes generator ──
  notesPrepare:     ({ source, docIds = [], file })   => { const f = new FormData(); f.append('source', source); f.append('doc_ids', JSON.stringify(docIds)); if (file) f.append('file', file); return axios.post(`${BASE}/notes/prepare`, f) },
  notesSection:     (payload)                         => axios.post(`${BASE}/notes/section`, payload),
  notesDocx:        (title, markdown)                 => axios.post(`${BASE}/notes/docx`, { title, markdown }, { responseType: 'blob' }),
}

export const errMsg = (e, fallback = 'Something went wrong.') => e?.response?.data?.detail || (e?.code === 'ERR_NETWORK' ? 'Could not reach the backend. Is it running on port 8000?' : fallback)

// file types the backend can read
export const DOC_EXTS = ['.pdf', '.docx', '.pptx', '.txt', '.md', '.png', '.jpg', '.jpeg', '.webp', '.bmp']
export const IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.webp', '.bmp']
export const extOf = (name) => '.' + (name.split('.').pop() || '').toLowerCase()
