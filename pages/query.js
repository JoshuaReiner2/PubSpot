import { useState, useEffect } from 'react'
import Head from 'next/head'
import Nav from '../components/Nav'
import { useUser } from '@clerk/nextjs'
import { draftLinks } from '../lib/emailDraft'
import styles from '../styles/Query.module.css'

export default function Query() {
  const { user } = useUser()
  const isAdmin = user?.publicMetadata?.role === 'admin'
  const userPlan = user?.publicMetadata?.plan
  const canQuery = isAdmin || userPlan === 'querying' || userPlan === 'pro'

  const [step, setStep] = useState('setup')
  const [proposal, setProposal] = useState(null)
  const [genre, setGenre] = useState('')
  const [audience, setAudience] = useState('')
  const [bookTitle, setBookTitle] = useState('')
  const [agents, setAgents] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [sentQueries, setSentQueries] = useState([])
  const [activeAgent, setActiveAgent] = useState(null)
  const [subject, setSubject] = useState('')
  const [editedLetter, setEditedLetter] = useState('')
  const [copied, setCopied] = useState(false)
  const [generating, setGenerating] = useState(false)

  useEffect(() => {
    const saved = localStorage.getItem('pubspot_proposal')
    if (saved) {
      try {
        const p = JSON.parse(saved)
        setProposal(p)
        if (p.genre) setGenre(p.genre)
        if (p.audience) setAudience(p.audience)
      } catch(e) {}
    }
  }, [])

  const handleMatch = async () => {
    if (!canQuery) {
      setError('Querying agents requires a paid plan. Upgrade at /pricing to get started.')
      return
    }
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/match-agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          genre,
          audience,
          overview: proposal?.overview,
          compTitles: proposal?.compTitles,
        }),
      })
      const data = await res.json()
      if (data.error) { setError(data.error); return }
      setAgents(data.agents)
      setStep('agents')
    } catch (e) {
      setError('Could not match agents. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handlePreview = async (agent) => {
    setActiveAgent(agent)
    setGenerating(true)
    setError('')
    try {
      const res = await fetch('/api/generate-query-letter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agent,
          proposal,
          authorName: user?.fullName || 'Author',
          bookTitle: bookTitle.trim(),
        }),
      })
      const data = await res.json()
      if (data.error) { setError(data.error); return }
      setSubject(`Query: ${[bookTitle.trim(), genre.trim()].filter(Boolean).join(' - ')}`)
      setEditedLetter(data.queryLetter)
      setStep('preview')
    } catch (e) {
      setError('Could not generate query letter. Please try again.')
    } finally {
      setGenerating(false)
    }
  }

  const isEmailAgent = activeAgent?.submissionMethod === 'email'
  const links = isEmailAgent
    ? draftLinks({ to: activeAgent.email, subject, body: editedLetter })
    : null

  const recordQuery = (status) => {
    setSentQueries(prev => [
      ...prev.filter(q => q.agent.id !== activeAgent.id),
      { agent: activeAgent, status },
    ])
  }

  // PubSpot can't see the author's inbox, so they tell us when a query went out
  const handleMarkSent = () => {
    recordQuery('Sent')
    setStep('sent')
  }

  const handleFormSubmit = () => {
    recordQuery('Ready to submit')
    setStep('form-submit')
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(editedLetter)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (e) {
      setError('Could not copy. Please select the letter and copy it manually.')
    }
  }

  return (
    <>
      <Head>
        <title>Query Agents - PubSpot</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <Nav />
      <main className={styles.main}>

        {step === 'setup' && (
          <div className={styles.container}>
            <div className={styles.stepHeader}>
              <div className={styles.eyebrow}>Agent matching</div>
              <h1>Find your agents</h1>
              <p>Tell us about your book and we'll match you with the agents most likely to be interested.</p>
            </div>

            {!canQuery && (
              <div className={styles.upgradePrompt}>
                Querying agents requires a paid plan.{' '}
                <a href="/pricing">Upgrade to get started</a>
              </div>
            )}

            {!proposal && (
              <div className={styles.warning}>
                No proposal found. <a href="/generate">Generate your proposal first</a>
              </div>
            )}

            <div className={styles.form}>
              <div className={styles.field}>
                <label>Genre / category</label>
                <input type="text" value={genre} onChange={e => setGenre(e.target.value)}
                  placeholder="e.g. Narrative nonfiction, Memoir, Business" />
              </div>
              <div className={styles.field}>
                <label>Target audience</label>
                <input type="text" value={audience} onChange={e => setAudience(e.target.value)}
                  placeholder="e.g. General readers interested in psychology and culture" />
              </div>
              <div className={styles.field}>
                <label>Book title (used in your query and its subject line)</label>
                <input type="text" value={bookTitle} onChange={e => setBookTitle(e.target.value)}
                  placeholder="Your working title" />
              </div>
            </div>

            {error && <p className={styles.error}>{error}</p>}

            <button className={styles.primaryBtn} onClick={handleMatch}
              disabled={loading || !genre}>
              {loading ? 'Finding matches...' : 'Find matching agents'}
            </button>
          </div>
        )}

        {step === 'agents' && (
          <div className={styles.container}>
            <div className={styles.stepHeader}>
              <div className={styles.eyebrow}>{agents.length} agents matched</div>
              <h1>Your agent matches</h1>
              <p>Ranked by fit. Click an agent to preview and edit your personalized query before sending.</p>
            </div>

            {sentQueries.length > 0 && (
              <div className={styles.sentBanner}>
                {sentQueries.length} {sentQueries.length === 1 ? 'query' : 'queries'} sent or ready to submit
              </div>
            )}

            <div className={styles.agentList}>
              {agents.map(agent => {
                const alreadySent = sentQueries.find(q => q.agent.id === agent.id)
                return (
                  <div key={agent.id} className={styles.agentCard}>
                    <div className={styles.agentHeader}>
                      <div>
                        <div className={styles.agentName}>{agent.name}</div>
                        <div className={styles.agentAgency}>{agent.agency}</div>
                      </div>
                      <div className={styles.agentScore}>
                        <div className={styles.scoreNum}>{agent.score}</div>
                        <div className={styles.scoreLabel}>match</div>
                      </div>
                    </div>
                    <p className={styles.agentReason}>{agent.reason}</p>
                    <div className={styles.agentMeta}>
                      <span className={styles.genreTags}>
                        {agent.genres.slice(0, 3).map(g => (
                          <span key={g} className={styles.tag}>{g}</span>
                        ))}
                      </span>
                      <span className={`${styles.methodBadge} ${agent.submissionMethod === 'email' ? styles.emailBadge : styles.formBadge}`}>
                        {agent.submissionMethod === 'email' ? 'Email' : 'Website'}
                      </span>
                    </div>
                    <p className={styles.guidelines}>{agent.queryGuidelines}</p>
                    {alreadySent ? (
                      <div className={styles.sentTag}>Done - {alreadySent.status}</div>
                    ) : (
                      <button className={styles.sendBtn}
                        onClick={() => handlePreview(agent)}
                        disabled={generating}>
                        {generating && activeAgent?.id === agent.id ? 'Generating letter...' : 'Preview query letter'}
                      </button>
                    )}
                  </div>
                )
              })}
            </div>

            {error && <p className={styles.error}>{error}</p>}

            <button className={styles.backLink} onClick={() => setStep('setup')}>
              Back to search
            </button>
          </div>
        )}

        {step === 'preview' && (
          <div className={styles.container}>
            <div className={styles.stepHeader}>
              <div className={styles.eyebrow}>Review your query</div>
              <h1>Query to {activeAgent?.name}</h1>
              <p>Review and edit your personalized query letter before sending. {activeAgent?.submissionMethod === 'email' ? `Then open it as a draft to ${activeAgent?.email} and send it from your own inbox.` : `This agent doesn't take email queries. You'll copy this letter and submit it through ${activeAgent?.agency}'s website.`}</p>
            </div>

            <div className={styles.previewMeta}>
              <div className={styles.previewMetaItem}>
                <span className={styles.previewMetaLabel}>Agent</span>
                <span>{activeAgent?.name}, {activeAgent?.agency}</span>
              </div>
              <div className={styles.previewMetaItem}>
                <span className={styles.previewMetaLabel}>Method</span>
                <span className={`${styles.methodBadge} ${activeAgent?.submissionMethod === 'email' ? styles.emailBadge : styles.formBadge}`}>
                  {activeAgent?.submissionMethod === 'email' ? 'Email' : 'Website'}
                </span>
              </div>
              <div className={styles.previewMetaItem}>
                <span className={styles.previewMetaLabel}>Send to</span>
                <span>{isEmailAgent ? activeAgent.email : `${activeAgent?.agency} website`}</span>
              </div>
            </div>

            {isEmailAgent && (
              <div className={`${styles.field} ${styles.subjectField}`}>
                <label htmlFor="subject">Subject line</label>
                <input id="subject" type="text" value={subject} onChange={e => setSubject(e.target.value)} />
              </div>
            )}

            <div className={styles.letterEditor}>
              <div className={styles.letterEditorLabel}>Your query letter — edit freely</div>
              <textarea
                className={styles.letterTextarea}
                value={editedLetter}
                onChange={e => setEditedLetter(e.target.value)}
                rows={20}
              />
            </div>

            {error && <p className={styles.error}>{error}</p>}

            {isEmailAgent && (
              <div className={styles.draftBox}>
                <div className={styles.letterEditorLabel}>Open the draft in your email</div>
                <p className={styles.draftNote}>
                  <strong>{activeAgent.name} asks for:</strong> {activeAgent.queryGuidelines} Attachments can't be added
                  for you, so add anything they ask for before you send.
                </p>
                <div className={styles.draftActions}>
                  <a href={links.gmail} target="_blank" rel="noopener noreferrer" className={styles.draftBtn}>Open in Gmail</a>
                  <a href={links.outlook} target="_blank" rel="noopener noreferrer" className={styles.draftBtn}>Open in Outlook</a>
                  <a href={links.mailto} className={styles.draftBtn}>Open in email app</a>
                </div>
                <p className={styles.draftHint}>
                  Letter missing or cut off in the draft?{' '}
                  <button type="button" className={styles.inlineBtn} onClick={handleCopy}>
                    {copied ? 'Copied!' : 'Copy letter'}
                  </button>{' '}
                  and paste it in.
                </p>
              </div>
            )}

            <div className={styles.previewActions}>
              <button className={styles.backLink} onClick={() => setStep('agents')}>
                Back to agents
              </button>
              {isEmailAgent ? (
                <button className={styles.primaryBtn} onClick={handleMarkSent}>
                  I sent it: mark as sent
                </button>
              ) : (
                <button className={styles.primaryBtn} onClick={handleFormSubmit}>
                  Get letter to copy and submit
                </button>
              )}
            </div>
          </div>
        )}

        {step === 'sent' && (
          <div className={styles.container}>
            <div className={styles.successBox}>
              <div className={styles.successIcon}>✓</div>
              <h2>{activeAgent?.name} marked as sent</h2>
              <p>You'll find the email in your own Sent folder, and any reply will come straight to your inbox.</p>
            </div>
            <div className={styles.letterPreview}>
              <div className={styles.letterLabel}>Your query letter</div>
              <pre className={styles.letterText}>{editedLetter}</pre>
            </div>
            <button className={styles.primaryBtn} onClick={() => setStep('agents')}>
              Back to agents
            </button>
          </div>
        )}

        {step === 'form-submit' && (
          <div className={styles.container}>
            <div className={styles.successBox}>
              <div className={styles.successIcon}>✦</div>
              <h2>Your query letter is ready</h2>
              <p>{activeAgent?.name} at {activeAgent?.agency} accepts queries through the agency's website, not by email. Copy your letter below, then open their website and look for a submission or contact page. Check their current guidelines first, since agents change what they accept.</p>
              {activeAgent?.submissionUrl ? (
                <a href={activeAgent.submissionUrl} target="_blank" rel="noopener noreferrer"
                  className={styles.formLink}>
                  Open agency website
                </a>
              ) : (
                <p>Search for "{activeAgent?.agency} submissions" to find their guidelines.</p>
              )}
            </div>
            <div className={styles.letterPreview}>
              <div className={styles.letterLabel}>Your query letter - copy and paste into their submission form or email</div>
              <pre className={styles.letterText}>{editedLetter}</pre>
              <button className={styles.copyBtn}
                onClick={handleCopy}>
                {copied ? 'Copied!' : 'Copy to clipboard'}
              </button>
            </div>
            <button className={styles.primaryBtn} onClick={() => setStep('agents')}>
              Back to agents
            </button>
          </div>
        )}

      </main>
    </>
  )
}
