import { useState, useRef, useEffect } from 'react'
import { Upload, CheckCircle, AlertCircle, Trash2, FileText, X } from 'lucide-react'
import { api, DOC_EXTS, extOf, errMsg } from '../utils/api'

const MAX_DOCS = 10

export default function UploadPage() {
  const [dragging, setDragging]   = useState(false)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress]   = useState('')
  const [docs, setDocs]           = useState([])      // documents stored on the server
  const [results, setResults]     = useState([])      // result of the latest batch
  const [error, setError]         = useState('')
  const inputRef = useRef()

  const loadDocs = async () => {
    try { const r = await api.documents(); setDocs(r.data.documents) } catch {}
  }
  useEffect(() => { loadDocs() }, [])

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || [])
    if (!files.length) return
    setError(''); setResults([])

    const valid = files.filter(f => DOC_EXTS.includes(extOf(f.name)))
    if (valid.length < files.length) setError('Some files were skipped — only PDF, DOCX, PPTX, TXT, MD and images (PNG/JPG/WEBP) are supported.')

    const room = MAX_DOCS - docs.length
    if (valid.length > room) {
      setError(`You can store max ${MAX_DOCS} documents. Only the first ${Math.max(room, 0)} file(s) will be uploaded.`)
    }
    const toUpload = valid.slice(0, Math.max(room, 0))
    if (!toUpload.length) return

    setUploading(true)
    const batch = []
    for (let i = 0; i < toUpload.length; i++) {
      const file = toUpload[i]
      setProgress(`Processing ${i + 1} of ${toUpload.length}: ${file.name}`)
      try {
        const res = await api.upload(file)
        batch.push({ name: file.name, chunks: res.data.chunks, status: 'success' })
      } catch (e) {
        batch.push({ name: file.name, status: 'error', msg: errMsg(e, 'Upload failed.') })
      }
      setResults([...batch])
    }
    setUploading(false); setProgress('')
    loadDocs()
  }

  const removeDoc = async (name) => {
    await api.deleteDocument(name)
    loadDocs()
  }

  const clearAll = async () => {
    await api.clearDocuments(); setResults([]); loadDocs()
  }

  const pct = Math.round((docs.length / MAX_DOCS) * 100)

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-display font-bold text-stone-100">Upload Documents</h1>
        <p className="text-stone-500 mt-1 text-sm">Upload up to {MAX_DOCS} study files at once — PDFs (even scanned), Word, PowerPoint, text and images. AI reads, chunks and indexes every word.</p>
      </div>

      {/* Drop zone */}
      <div
        className={`sheen-card rounded-2xl border-2 border-dashed transition-all duration-200 cursor-pointer p-14 text-center ${
          dragging ? 'border-orange-500/70 bg-orange-900/10' : 'border-orange-900/40 hover:border-orange-700/60'
        }`}
        onDragOver={e=>{e.preventDefault();setDragging(true)}}
        onDragLeave={()=>setDragging(false)}
        onDrop={e=>{e.preventDefault();setDragging(false);handleFiles(e.dataTransfer.files)}}
        onClick={()=>!uploading && inputRef.current.click()}
      >
        <input ref={inputRef} type="file" multiple className="hidden" accept=".pdf,.docx,.pptx,.txt,.md,.png,.jpg,.jpeg,.webp,.bmp"
          onChange={e=>{handleFiles(e.target.files); e.target.value=''}} />
        <div className={`w-16 h-16 rounded-2xl mx-auto mb-4 flex items-center justify-center transition-all ${
          dragging ? 'bg-orange-500/20 scale-110 shadow-lg shadow-orange-900/40' : 'bg-orange-900/20'
        }`}>
          <Upload size={28} className={dragging ? 'text-orange-400' : 'text-orange-700'} />
        </div>
        {uploading ? (
          <div className="space-y-3">
            <div className="text-orange-300 font-medium">{progress}</div>
            <div className="w-48 h-1.5 bg-black/40 rounded-full mx-auto overflow-hidden">
              <div className="h-full bg-gradient-to-r from-orange-600 to-amber-500 rounded-full animate-pulse w-3/4" />
            </div>
          </div>
        ) : (
          <>
            <p className="text-stone-300 font-medium mb-1">Drop multiple files here or click to browse</p>
            <p className="text-stone-600 text-sm">PDF · Word · PowerPoint · TXT · MD · Images (notes, textbook pages, question papers) — select many together</p>
          </>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-red-900/20 border border-red-800/40 text-red-400 text-sm">
          <AlertCircle size={15}/> {error}
        </div>
      )}

      {/* Latest batch result */}
      {results.length > 0 && (
        <div className="glass-card rounded-2xl p-5 space-y-2">
          <h2 className="font-display font-semibold text-stone-100 text-sm">Upload result</h2>
          {results.map((u,i) => (
            <div key={i} className={`flex items-center gap-3 p-2.5 rounded-xl border ${
              u.status==='success' ? 'bg-orange-900/10 border-orange-800/30' : 'bg-red-900/10 border-red-800/30'}`}>
              {u.status==='success'
                ? <CheckCircle size={15} className="text-orange-400"/>
                : <AlertCircle size={15} className="text-red-400"/>}
              <div className="flex-1 min-w-0">
                <div className="text-sm text-stone-200 truncate">{u.name}</div>
                {u.status==='success'
                  ? <div className="text-xs text-orange-500">{u.chunks} chunks indexed ✓</div>
                  : <div className="text-xs text-red-400">{u.msg}</div>}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Stored documents */}
      {docs.length > 0 && (
        <div className="glass-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-semibold text-stone-100">Your Documents</h2>
            <button onClick={clearAll}
              className="flex items-center gap-1.5 text-xs text-red-400 hover:text-red-300 px-2 py-1 rounded-lg hover:bg-red-900/20 transition-all">
              <Trash2 size={12}/> Clear All
            </button>
          </div>

          {/* capacity bar */}
          <div>
            <div className="flex justify-between text-xs text-stone-500 mb-1">
              <span>{docs.length} of {MAX_DOCS} documents</span><span>{pct}%</span>
            </div>
            <div className="h-1.5 bg-black/40 rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-orange-600 to-amber-500 rounded-full transition-all" style={{width: `${pct}%`}} />
            </div>
          </div>

          {docs.map(name => (
            <div key={name} className="flex items-center gap-3 p-2.5 rounded-xl border bg-orange-900/10 border-orange-800/30">
              <FileText size={15} className="text-orange-400 flex-shrink-0"/>
              <div className="flex-1 min-w-0 text-sm text-stone-200 truncate">{name}</div>
              <button onClick={()=>removeDoc(name)} title="Remove"
                className="text-stone-600 hover:text-red-400 p-1 rounded-lg hover:bg-red-900/20 transition-all">
                <X size={14}/>
              </button>
            </div>
          ))}
          <div className="p-3 rounded-xl bg-orange-900/10 border border-orange-800/20">
            <p className="text-xs text-orange-400">✅ Go to <strong>Generate</strong> for MCQ / fill-in-the-blank / short & long answer questions, <strong>Notes</strong> to make study notes, <strong>Chat</strong> to ask questions, or <strong>Predict</strong> to forecast exam questions.</p>
          </div>
        </div>
      )}

      {/* Pipeline steps */}
      <div className="glass-card rounded-2xl p-5">
        <h3 className="font-display font-semibold text-stone-100 mb-3 text-sm">How document processing works</h3>
        <div className="grid grid-cols-4 gap-2">
          {['📄 Extract','✂️ Chunk','🔢 Embed','🗄️ Store'].map((s,i)=>(
            <div key={i} className="bg-orange-900/10 border border-orange-900/20 rounded-xl p-2.5 text-center">
              <div className="text-xs text-stone-400">{s}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
