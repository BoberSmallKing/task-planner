import { useEffect, useRef, useState } from 'react'
import { Check, Trash2 } from 'lucide-react'
import { dateKey } from '../utils/date.js'
import Mascot from './Mascot.jsx'

const dayName = new Intl.DateTimeFormat('ru-RU', { weekday: 'short' })
const monthName = new Intl.DateTimeFormat('ru-RU', { month: 'short' })
const encouragements = [
  'У тебя всё получится!',
  'Ты справишься!',
  'Шаг за шагом — и готово!',
  'Ты молодец!',
  'Ты ближе к цели, чем думаешь!',
  'Продолжай в своём темпе!',
]

export default function WeekCalendar({ days, tasks, sharedCheer, readOnly = false, onToggle, onEdit, onMove, onCheer, onDeleteTask }) {
  const today = dateKey(new Date())
  const [encouragement, setEncouragement] = useState('')
  const encouragementTimer = useRef(null)
  const dropHandled = useRef(false)
  const [draggedTaskId, setDraggedTaskId] = useState(null)
  const [deleteZoneHovered, setDeleteZoneHovered] = useState(false)
  useEffect(() => () => window.clearTimeout(encouragementTimer.current), [])
  useEffect(() => {
    if (!sharedCheer?.phrase) return
    setEncouragement(sharedCheer.phrase)
    window.clearTimeout(encouragementTimer.current)
    encouragementTimer.current = window.setTimeout(() => setEncouragement(''), 1900)
  }, [sharedCheer?.id])
  const cheerUp = () => {
    const choices = encouragements.filter(phrase => phrase !== encouragement)
    const phrase = choices[Math.floor(Math.random() * choices.length)]
    setEncouragement(phrase)
    onCheer?.(phrase)
    window.clearTimeout(encouragementTimer.current)
    encouragementTimer.current = window.setTimeout(() => setEncouragement(''), 1900)
  }
  return <>
    <section className="week-grid" aria-label="Календарь на неделю">
    {days.map((day, dayIndex) => {
      const key = dateKey(day)
      const dayTasks = tasks.flatMap(task => {
        const start = new Date(task.startAt)
        const startKey = dateKey(start)
        if (startKey === key) return [{ ...task, occurrenceDate: task.recurrence && task.recurrence !== 'never' ? key : undefined, done: task.recurrence && task.recurrence !== 'never' ? (task.completedOccurrences || []).includes(key) : task.done }]
        if (!task.recurrence || task.recurrence === 'never' || key < startKey) return []
        const daysApart = Math.floor((new Date(`${key}T12:00:00`) - new Date(`${startKey}T12:00:00`)) / 86400000)
        const repeats = task.recurrence === 'daily'
          || (task.recurrence === 'weekly' && daysApart % 7 === 0)
          || (task.recurrence === 'weekdays' && new Date(`${key}T12:00:00`).getDay() >= 1 && new Date(`${key}T12:00:00`).getDay() <= 5)
          || (task.recurrence === 'monthly' && new Date(`${key}T12:00:00`).getDate() === start.getDate())
        if (!repeats) return []
        return [{ ...task, occurrenceDate: key, done: (task.completedOccurrences || []).includes(key) }]
      }).sort((a, b) => new Date(a.startAt) - new Date(b.startAt))
      return <section className={`day-column ${key === today ? 'is-today' : ''}`} key={key} onDragOver={event => !readOnly && event.preventDefault()} onDrop={event => { if (readOnly) return; event.preventDefault(); const id = Number(event.dataTransfer.getData('text/plain')); const task = tasks.find(item => item.id === id); if (task && dateKey(new Date(task.startAt)) !== key) onMove(task, key) }}>
        <h2 className="day-heading"><strong>{monthName.format(day)} {day.getDate()}</strong><span className={key === today ? 'today-label' : ''}>{key === today ? <>
          {encouragement && <span key={encouragement} className={`encouragement-bubble ${dayIndex >= 4 ? 'align-right' : ''}`} role="status">{encouragement}</span>}
          <button type="button" className="today-mascot-button" onClick={cheerUp} aria-label="Получить слова поддержки"><Mascot className="calendar-mascot" /></button>
        </> : dayName.format(day).replace('.', '')}</span></h2>
        <div className="day-lines">
          {dayTasks.map(task => <article className={`task-row ${task.done ? 'is-done' : ''}`} style={{ '--task-color': task.color || '#fff' }} key={`${task.id}-${key}`} draggable={!readOnly} onDragStart={event => { if (readOnly) return; dropHandled.current = false; setDraggedTaskId(task.id); event.dataTransfer.setData('text/plain', String(task.id)); event.dataTransfer.effectAllowed = 'move' }} onDragEnd={event => {
            const outside = event.clientX <= 0 || event.clientY <= 0 || event.clientX >= window.innerWidth || event.clientY >= window.innerHeight
            if (outside && !dropHandled.current) onDeleteTask?.(task.id)
            dropHandled.current = false
            setDraggedTaskId(null); setDeleteZoneHovered(false)
          }} onClick={() => !readOnly && onEdit(task)} title={readOnly ? 'Только чтение' : 'Нажмите, чтобы изменить · перетащите, чтобы перенести'}>
            <div className="task-content"><span className="task-title">{task.title}</span><span className="task-time">{new Date(task.startAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</span></div>
            {!readOnly && <button className="task-check" onClick={event => { event.stopPropagation(); onToggle(task) }} aria-label={task.done ? 'Вернуть задачу' : 'Завершить задачу'}><Check size={12} /></button>}
          </article>)}
          {Array.from({ length: Math.max(8, 12 - dayTasks.length) }, (_, i) => <div className="ruled-row" key={`line-${i}`} />)}
        </div>
      </section>
    })}
    </section>
    {draggedTaskId !== null && <div className={`task-delete-dropzone ${deleteZoneHovered ? 'is-hovered' : ''}`} aria-label="Перетащите сюда, чтобы удалить задачу" onDragOver={event => { event.preventDefault(); setDeleteZoneHovered(true) }} onDragLeave={() => setDeleteZoneHovered(false)} onDrop={event => {
      event.preventDefault(); event.stopPropagation()
      const taskId = Number(event.dataTransfer.getData('text/plain')) || draggedTaskId
      dropHandled.current = true
      setDraggedTaskId(null); setDeleteZoneHovered(false); onDeleteTask?.(taskId)
    }}><Trash2 size={20}/></div>}
  </>
}
