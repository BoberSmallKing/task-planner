import { useEffect, useRef, useState } from 'react'
import { Search } from 'lucide-react'

function highlight(text, query) {
  if (!query) return text
  const index = text.toLocaleLowerCase().indexOf(query.toLocaleLowerCase())
  if (index < 0) return text
  return <>{text.slice(0, index)}<mark>{text.slice(index, index + query.length)}</mark>{text.slice(index + query.length)}</>
}

export default function SearchModal({ tasks, onClose, onSelect }) {
  const [query, setQuery] = useState('')
  const inputRef = useRef(null)

  useEffect(() => {
    inputRef.current?.focus()
    const onKeyDown = event => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const normalizedQuery = query.trim().toLocaleLowerCase()
  const results = tasks
    .filter(task => !normalizedQuery || `${task.title} ${task.description || ''}`.toLocaleLowerCase().includes(normalizedQuery))
    .sort((a, b) => new Date(b.startAt) - new Date(a.startAt))
    .slice(0, 20)

  return <div className="notes-search-overlay" onMouseDown={event => event.target === event.currentTarget && onClose()}>
    <section className="notes-search-panel" aria-label="Поиск по заметкам">
      <label className="notes-search-field"><Search size={17}/><input ref={inputRef} value={query} onChange={event => setQuery(event.target.value)} placeholder="Поиск..." /></label>
      {normalizedQuery && <div className="notes-search-results">
        {results.length ? results.map(task => {
          const date = new Date(task.startAt)
          const time = date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
          const dateLabel = date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', '')
          const descriptionMatches = normalizedQuery && task.description?.toLocaleLowerCase().includes(normalizedQuery) && !task.title.toLocaleLowerCase().includes(normalizedQuery)
          return <button type="button" className="notes-search-result" key={task.id} onClick={() => onSelect(task)}>
            <span className="notes-search-result-title">{time} {highlight(task.title, normalizedQuery)}</span>
            <time>{dateLabel}</time>
            {descriptionMatches && <small>{highlight(task.description, normalizedQuery)}</small>}
          </button>
        }) : <p className="notes-search-empty">Ничего не найдено</p>}
      </div>}
    </section>
  </div>
}
