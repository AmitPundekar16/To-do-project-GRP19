import { useState } from 'react'
import type { ReactNode } from 'react'
import { Sparkles, Timer } from 'lucide-react'
import { api } from '../lib/api'
import type { AiProvider, AiAssistantResponse } from '../lib/api'

type Props = {
  onNotify: (message: string) => void
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const segments = text.split(/(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*]+\*)/g)
  return segments.map((segment, index) => {
    const key = `${keyPrefix}-${index}`
    if (segment.startsWith('**') && segment.endsWith('**')) {
      return <strong key={key}>{segment.slice(2, -2)}</strong>
    }
    if (segment.startsWith('__') && segment.endsWith('__')) {
      return <strong key={key}>{segment.slice(2, -2)}</strong>
    }
    if (segment.startsWith('`') && segment.endsWith('`')) {
      return <code key={key}>{segment.slice(1, -1)}</code>
    }
    if (segment.startsWith('*') && segment.endsWith('*')) {
      return <em key={key}>{segment.slice(1, -1)}</em>
    }
    return segment
  })
}

function FormattedAiResponse({ text }: { text: string }) {
  const blocks: ReactNode[] = []
  let paragraph: string[] = []
  let listItems: string[] = []
  let listType: 'ordered' | 'unordered' | null = null

  function flushParagraph() {
    if (!paragraph.length) return
    const content = paragraph.join(' ')
    blocks.push(<p key={`paragraph-${blocks.length}`}>{renderInline(content, `paragraph-${blocks.length}`)}</p>)
    paragraph = []
  }

  function flushList() {
    if (!listItems.length || !listType) return
    const items = listItems
    const key = `list-${blocks.length}`
    const children = items.map((item, index) => (
      <li key={`${key}-${index}`}>{renderInline(item, `${key}-${index}`)}</li>
    ))
    blocks.push(listType === 'ordered' ? <ol key={key}>{children}</ol> : <ul key={key}>{children}</ul>)
    listItems = []
    listType = null
  }

  text.split(/\r?\n/).forEach((rawLine, index) => {
    const line = rawLine.trim()
    if (!line) {
      flushParagraph()
      flushList()
      return
    }

    const heading = line.match(/^#{1,3}\s+(.+)$/)
    if (heading) {
      flushParagraph()
      flushList()
      blocks.push(<h3 key={`heading-${index}`}>{renderInline(heading[1], `heading-${index}`)}</h3>)
      return
    }

    const unorderedItem = line.match(/^[-*•]\s+(.+)$/)
    const orderedItem = line.match(/^\d+[.)]\s+(.+)$/)
    const item = unorderedItem?.[1] ?? orderedItem?.[1]
    if (item) {
      flushParagraph()
      const nextType = orderedItem ? 'ordered' : 'unordered'
      if (listType && listType !== nextType) flushList()
      listType = nextType
      listItems.push(item)
      return
    }

    flushList()
    paragraph.push(line)
  })

  flushParagraph()
  flushList()

  return <div className="ai-response-content">{blocks}</div>
}

export default function AiAssistantPage({ onNotify }: Props) {
  const [provider, setProvider] = useState<AiProvider>('gemini')
  const [goal, setGoal] = useState('')
  const [response, setResponse] = useState<AiAssistantResponse | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit() {
    setLoading(true)
    setError('')
    setResponse(null)
    try {
      const generated = await api.aiAssistant({ goal: goal.trim(), provider })
      setResponse(generated)
      onNotify(`${provider === 'gemini' ? 'Gemini' : 'Groq'} task suggestions are ready.`)
    } catch (requestError) {
      console.error('AI task suggestion request failed:', requestError)
      setError(requestError instanceof Error ? requestError.message : 'Unable to get task suggestions.')
    } finally {
      setLoading(false)
    }
  }

  function changeProvider(value: string) {
    if (value !== 'gemini' && value !== 'groq') return
    setProvider(value)
    setResponse(null)
    setError('')
  }

  return (
    <div className="page-container">
      <header className="page-header dashboard-header">
        <div>
          <div className="eyebrow">YOUR AI WORKSPACE</div>
          <h1>Suggest tasks</h1>
          <p>Turn your goal into clear, actionable tasks with the AI model you choose.</p>
        </div>
      </header>

      <div className="assistant-layout">
        <section className="dashboard-card assistant-card">
          <div className="assistant-input-area">
            <h2>Get task suggestions</h2>
            <p>Describe what you want to accomplish and get 3 to 5 task ideas.</p>
            <label className="assistant-field">
              What goal are you working toward?
              <textarea
                value={goal}
                onChange={event => setGoal(event.target.value)}
                maxLength={1000}
                placeholder="For example: prepare for my biology exam"
                rows={5}
              />
            </label>
            <label className="assistant-field">
              Choose a model
              <select value={provider} onChange={event => changeProvider(event.target.value)} disabled={loading}>
                <option value="gemini">Google Gemini</option>
                <option value="groq">Groq (GPT-OSS 120B)</option>
              </select>
            </label>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button
              className="primary-btn assistant-submit"
              onClick={() => void submit()}
              disabled={loading || !goal.trim()}
            >
              <Sparkles size={17} />
              {loading ? 'Generating suggestions...' : 'Suggest tasks'}
            </button>
            <p className="assistant-privacy-note">
              Your goal is sent to the selected provider. The API key stays on the backend.
            </p>
          </div>
        </section>

        <section className="dashboard-card assistant-result" aria-live="polite">
          <div className="section-heading">
            <div>
              <h2>Suggested tasks</h2>
              <p>Review and add the ideas you want to keep.</p>
            </div>
            <span className="ai-response-badge">
              <Sparkles size={14} /> {response ? `${response.provider === 'gemini' ? 'Gemini' : 'Groq'} · ${response.model}` : 'AI suggestions'}
            </span>
          </div>
          {response ? (
            <>
              <FormattedAiResponse text={response.result} />
              <div className="ai-response-metrics" aria-label="Model response metrics">
                <div><span>Speed</span><strong><Timer size={14} /> {response.elapsed_ms} ms</strong></div>
              </div>
            </>
          ) : loading ? (
            <div className="ai-response-loading" role="status">
              <span className="ai-response-spinner" />
              <div><strong>Generating task suggestions</strong><span>This may take a few seconds.</span></div>
            </div>
          ) : (
            <div className="admin-empty-state">Enter a goal and choose a model to get started.</div>
          )}
        </section>
      </div>
    </div>
  )
}
