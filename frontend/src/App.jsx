import { useState, useEffect } from 'react'
import PixelBlastBackground from './components/PixelBlastBackground.jsx'

// Use the deployed backend URL in production (set via Vercel env var),
// fall back to localhost for local dev.
const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8000'

export default function App() {
  const [resumeText, setResumeText] = useState('')
  const [resumeFile, setResumeFile] = useState(null)
  const [jobDescription, setJobDescription] = useState('')
  const [loading, setLoading] = useState(false)
  const [loadingStage, setLoadingStage] = useState('')
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)
  const [openQuestion, setOpenQuestion] = useState(null)

  const canSubmit = (resumeText.trim() || resumeFile) && jobDescription.trim() && !loading

  // Fire a lightweight ping the moment the page loads, so free-tier hosts
  // like Render start waking the backend immediately -- by the time the
  // user finishes filling the form and clicks Run, it's likely already warm.
  useEffect(() => {
    fetch(`${API_BASE}/api/health`).catch(() => {
      // Ignore errors here -- this is just a best-effort warm-up ping.
    })
  }, [])

  async function callApplyEndpoint(formData) {
    const res = await fetch(`${API_BASE}/api/apply`, {
      method: 'POST',
      body: formData,
    })
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      throw new Error(body.detail || `Request failed (${res.status})`)
    }
    return res.json()
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)
    setResult(null)
    setLoading(true)
    setLoadingStage('Researching + drafting…')

    const formData = new FormData()
    formData.append('job_description', jobDescription)
    if (resumeText.trim()) {
      formData.append('resume_text', resumeText)
    } else if (resumeFile) {
      formData.append('resume_file', resumeFile)
    }

    try {
      const data = await callApplyEndpoint(formData)
      setResult(data)
    } catch (err) {
      // Free-tier backends spin down when idle -- the first request after
      // inactivity can be slow enough to fail. Retry once automatically
      // before showing the user an error, since the backend is likely
      // awake by the second attempt.
      setLoadingStage('First attempt timed out -- waking the server and retrying…')
      try {
        const data = await callApplyEndpoint(formData)
        setResult(data)
      } catch (retryErr) {
        setError(retryErr.message || 'Something went wrong. Please try again.')
      }
    } finally {
      setLoading(false)
      setLoadingStage('')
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
      <PixelBlastBackground />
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
                onChange={(e) => setResumeFile(e.target.files?.[0] || null)}
              />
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
            {loading ? loadingStage || 'Working…' : '🚀 Run agent'}
          </button>
        </form>

        {loading && (
          <div className="status-banner loading">
            {loadingStage} {loadingStage.includes('waking') ? '(free-tier hosting can take up to a minute to wake up on first use)' : ''}
          </div>
        )}
        {error && <div className="status-banner error">{error}</div>}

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
                <h2 className="section-title">✅ Genuine matches</h2>
                <ul className="tag-list match">
                  {(result.matches || []).map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h2 className="section-title">⚠️ Honest gaps</h2>
                <ul className="tag-list gap">
                  {(result.gaps || []).map((g, i) => (
                    <li key={i}>{g}</li>
                  ))}
                </ul>
              </div>
            </div>

            <section>
              <h2 className="section-title" style={{ marginTop: '32px' }}>
                🎤 Likely interview questions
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