import { useState } from 'react'
import PrismBackground from './components/PrismBackground.jsx'


const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8000'
console.log('API_BASE:', API_BASE)
const MAX_RESUME_FILE_BYTES = 8 * 1024 * 1024
const REQUEST_TIMEOUT_MS = 120000

const LOADING_MESSAGES = [
  'Researching the company…',
  'Comparing your resume against the role…',
  'Drafting your cover letter…',
  'Still working — first request after idle time can take a bit longer…',
]

export default function App() {
  const [resumeText, setResumeText] = useState('')
  const [resumeFile, setResumeFile] = useState(null)
  const [fileError, setFileError] = useState(null)
  const [jobDescription, setJobDescription] = useState('')
  const [loading, setLoading] = useState(false)
  const [loadingMessageIndex, setLoadingMessageIndex] = useState(0)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)
  const [openQuestion, setOpenQuestion] = useState(null)


  const canSubmit = (resumeText.trim() || resumeFile) && jobDescription.trim() && !loading && !fileError

  function handleFileChange(e) {
    const file = e.target.files?.[0] || null
    if (file && file.size > MAX_RESUME_FILE_BYTES) {
      setFileError('That PDF is too large (max 8MB). Try a smaller file or paste the text instead.')
      setResumeFile(null)
      e.target.value = ''
      return
    }
    setFileError(null)
    setResumeFile(file)
  }

  async function handleSubmit(e) {
  e.preventDefault()

  setError(null)
  setResult(null)
  setLoading(true)
  setLoadingMessageIndex(0)

  const messageInterval = setInterval(() => {
    setLoadingMessageIndex((i) =>
      Math.min(i + 1, LOADING_MESSAGES.length - 1)
    )
  }, 12000)

  const controller = new AbortController()
  const timeoutId = setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT_MS
  )

  const formData = new FormData()
  formData.append('job_description', jobDescription)

  if (resumeText.trim()) {
    formData.append('resume_text', resumeText)
  } else if (resumeFile) {
    formData.append('resume_file', resumeFile)
  }

  try {
    const res = await fetch(`${API_BASE}/api/apply`, {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    })

    const body = await res.json().catch(() => ({}))

    // -----------------------------
    // Handle API errors
    // -----------------------------
    if (!res.ok) {

      // Gemini quota / rate limit
      if (res.status === 429) {
        throw new Error(
          body?.detail?.message ||
          "ApplyBot's AI usage limit has been reached. Please try again later."
        )
      }

      // Backend validation errors
      if (res.status === 400) {
        throw new Error(
          typeof body?.detail === 'string'
            ? body.detail
            : body?.detail?.message ||
              'Please check your resume and job description.'
        )
      }

      // Backend timeout
      if (res.status === 504) {
        throw new Error(
          body?.detail?.message ||
          'The AI agent took too long to respond. Please try again.'
        )
      }

      // Generic backend error
      throw new Error(
        typeof body?.detail === 'string'
          ? body.detail
          : body?.detail?.message ||
            `Request failed (${res.status})`
      )
    }

    // -----------------------------
    // Successful response
    // -----------------------------
    const data = body
    setResult(data)

  } catch (err) {

    if (err.name === 'AbortError') {

      setError(
        'The request timed out. If this is the first run in a while, ' +
        'the server may still be waking up. Please try again.'
      )

    } else if (err instanceof TypeError) {

      setError(
        "Couldn't reach the server. Check your internet connection, " +
        'or the backend may be temporarily down. Try again in a moment.'
      )

    } else {

      setError(
        err.message || 'Something went wrong. Please try again.'
      )
    }

  } finally {

    clearTimeout(timeoutId)
    clearInterval(messageInterval)
    setLoading(false)
  }
}

  function downloadCoverLetter() {
    const blob = new Blob([result.cover_letter], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'cover_letter.txt'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <PrismBackground/>
      <div className="app-shell">
        <header className="header">
          <span className="eyebrow">Autonomous agent</span>
          <h1>ApplyBot</h1>
          <p>
            Upload your resume, paste a job description, and the agent researches
            the company, compares your background against the role, and drafts a
            tailored cover letter with an interview-prep brief.
          </p>
        </header>

        <form onSubmit={handleSubmit}>
          <div className="grid-two">
            <div className="panel">
              <span className="panel-label">01 · Your resume</span>
            
              <input
                type="file"
                accept="application/pdf"
                onChange={handleFileChange}
              />
              {fileError && <p className="file-hint" style={{ color: '#ff8a8a' }}>{fileError}</p>}
              <p className="file-hint">...or paste resume text directly below</p>
              <textarea
                rows={7}
                placeholder="Paste your resume text here if you'd rather not upload a PDF"
                value={resumeText}
                onChange={(e) => setResumeText(e.target.value)}
              />
            </div>

            <div className="panel">
              <span className="panel-label">02 · Job description</span>
              <textarea
                rows={12}
                placeholder="Paste the job description here"
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
              />
            </div>
          </div>

          <button className="run-button" type="submit" disabled={!canSubmit}>
            {loading ? 'Researching + drafting…' : ' Run agent'}
          </button>
        </form>

      
        {loading && (
          <div className="status-banner loading">
            {LOADING_MESSAGES[loadingMessageIndex]}
          </div>
        )}
        {error && (
          <div className="status-banner error">
            {error}
          </div>
        )}

        {result && !result.parse_error && (
          <div className="results">
            <section>
              <h2 className="section-title">📄 Tailored cover letter</h2>
              <div className="panel cover-letter-panel">{result.cover_letter}</div>
              <a
                className="download-link"
                href="#"
                onClick={(e) => {
                  e.preventDefault()
                  downloadCoverLetter()
                }}
              >
                ⬇ Download .txt
              </a>
            </section>

            <div className="match-gap-grid">
              <div>
                <h2 className="section-title"> Genuine matches</h2>
                <ul className="tag-list match">
                  {(result.matches || []).map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h2 className="section-title">Honest gaps</h2>
                <ul className="tag-list gap">
                  {(result.gaps || []).map((g, i) => (
                    <li key={i}>{g}</li>
                  ))}
                </ul>
              </div>
            </div>

            <section>
              <h2 className="section-title" style={{ marginTop: '32px' }}>
                  Likely interview questions
              </h2>
              <div className="qa-list">
                {(result.interview_questions || []).map((q, i) => (
                  <div className="qa-item" key={i}>
                    <button
                      className="qa-question"
                      onClick={() => setOpenQuestion(openQuestion === i ? null : i)}
                    >
                      <span>
                        <span className="qa-number">{String(i + 1).padStart(2, '0')}</span>
                        {q.question}
                      </span>
                      <span>{openQuestion === i ? '−' : '+'}</span>
                    </button>
                    {openQuestion === i && (
                      <div className="qa-answer">{q.talking_point}</div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {result && result.parse_error && (
          <div className="status-banner error">
            Model output wasn't valid JSON -- raw output below.
            <pre style={{ whiteSpace: 'pre-wrap', marginTop: 10 }}>{result.raw_output}</pre>
          </div>
        )}

        <p className="footer-note">
          Built with Gemini function-calling + FastAPI + React. Web search is
          stubbed by default -- see backend/agent.py to wire up Tavily/SerpAPI.
        </p>
      </div>
    </>
  )
}
