import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, CalendarDays, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Clock3, Copy, Droplet, Expand, ListTodo, MoreVertical, Plus, RotateCcw, Trash2, X } from 'lucide-react'
import { dateKey } from '../utils/date.js'

const monthLabel = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' })
const monthShort = new Intl.DateTimeFormat('ru-RU', { month: 'short' })
const clockDateLabel = new Intl.DateTimeFormat('ru-RU', { weekday: 'short', day: 'numeric', month: 'long' })
const colors = ['#d52d58', '#ffeb4d', '#aeb8ff', '#9de8d4', '#f0a8d8', '#ffd0a5', '#ffffff']

export default function TaskModal({ task, initialDate, onClose, onDelete, onSave, onMove, onCopy, onSetTaskDone }) {
  const initial = task ? new Date(task.startAt) : null
  const initialTime = initial ? `${String(initial.getHours()).padStart(2, '0')}:${String(initial.getMinutes()).padStart(2, '0')}` : '09:00'
  const [form, setForm] = useState({ title: task?.title || '', description: task?.description || '', date: task?.occurrenceDate || (initial ? dateKey(initial) : initialDate), time: initialTime, color: task?.color || '#ffffff', recurrence: task?.recurrence || 'never', subtasks: task?.subtasks || [], done: task?.done || false })
  const [subtaskDraft, setSubtaskDraft] = useState('')
  const [hourInput, setHourInput] = useState(initialTime.slice(0, 2))
  const [minuteInput, setMinuteInput] = useState(initialTime.slice(3, 5))
  const [error, setError] = useState('')
  const [expanded, setExpanded] = useState(false)
  const [picker, setPicker] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuSection, setMenuSection] = useState('')
  const [menuDate, setMenuDate] = useState(task?.occurrenceDate || (initial ? dateKey(initial) : initialDate))
  const [editingSubtaskId, setEditingSubtaskId] = useState(null)
  const [titleStrikeWidth, setTitleStrikeWidth] = useState(0)
  const recurrenceOptions = [['never', 'Никогда'], ['daily', 'Ежедневно'], ['weekly', 'Еженедельно'], ['weekdays', 'Будни'], ['monthly', 'Ежемесячно']]
  const timePickerRef = useRef(null)
  const subtaskInputRef = useRef(null)
  const titleWrapRef = useRef(null)
  const titleMeasureRef = useRef(null)
  useLayoutEffect(() => {
    const measureTitle = () => {
      const textWidth = titleMeasureRef.current?.getBoundingClientRect().width || 0
      const availableWidth = titleWrapRef.current?.clientWidth || 0
      setTitleStrikeWidth(Math.min(textWidth, availableWidth))
    }
    measureTitle()
    const observer = new ResizeObserver(measureTitle)
    if (titleWrapRef.current) observer.observe(titleWrapRef.current)
    return () => observer.disconnect()
  }, [form.title, expanded])
  const [visibleMonth, setVisibleMonth] = useState(() => { const d = new Date(`${form.date}T12:00:00`); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const calendarDays = useMemo(() => {
    const first = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1)
    const start = new Date(first)
    start.setDate(1 - ((first.getDay() + 6) % 7))
    return Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d })
  }, [visibleMonth])
  const selectedDate = new Date(`${form.date}T12:00:00`)
  const today = new Date()
  const dateText = `${form.date === dateKey(today) ? 'Сегодня, ' : ''}${monthShort.format(selectedDate)} ${selectedDate.getDate()}`
  const update = (name, value) => setForm(prev => ({ ...prev, [name]: value }))
  const togglePicker = name => { setMenuOpen(false); setMenuSection(''); setPicker(current => current === name ? '' : name) }
  const [selectedHour, selectedMinute] = form.time.split(':').map(Number)
  const commitTime = (hour, minute) => {
    const nextHour = String(hour).padStart(2, '0')
    const nextMinute = String(minute).padStart(2, '0')
    setHourInput(nextHour)
    setMinuteInput(nextMinute)
    update('time', `${nextHour}:${nextMinute}`)
  }
  const editTimePart = (unit, value) => {
    const digits = value.replace(/\D/g, '').slice(0, 2)
    if (unit === 'hour') {
      setHourInput(digits)
      if (digits) update('time', `${String(Math.min(23, Number(digits))).padStart(2, '0')}:${String(selectedMinute).padStart(2, '0')}`)
    } else {
      setMinuteInput(digits)
      if (digits) update('time', `${String(selectedHour).padStart(2, '0')}:${String(Math.min(59, Number(digits))).padStart(2, '0')}`)
    }
  }
  const normalizeTimeInput = unit => {
    const hour = unit === 'hour' ? Math.min(23, Number(hourInput || selectedHour)) : selectedHour
    const minute = unit === 'minute' ? Math.min(59, Number(minuteInput || selectedMinute)) : selectedMinute
    commitTime(hour, minute)
  }
  const adjustTime = (unit, amount) => {
    let hour = selectedHour
    let minute = selectedMinute
    if (unit === 'hour') hour = (hour + amount + 24) % 24
    else minute = (minute + amount + 60) % 60
    commitTime(hour, minute)
  }
  const shiftPickerDate = amount => {
    const date = new Date(`${form.date}T12:00:00`)
    date.setDate(date.getDate() + amount)
    const nextDate = dateKey(date)
    update('date', nextDate)
    setVisibleMonth(new Date(date.getFullYear(), date.getMonth(), 1))
  }
  const submit = async event => {
    event.preventDefault()
    try { await onSave(form) } catch (e) { setError(e.message || 'Не удалось сохранить задачу.') }
  }
  const chooseDate = day => { update('date', dateKey(day)); setPicker('') }
  const applyMenuDate = async (action, date = menuDate) => {
    try {
      if (action === 'copy') await onCopy(task, date)
      else await onMove(task, date)
      setMenuOpen(false); setMenuSection('')
    } catch (e) { setError(e.message || 'Не удалось выполнить действие с задачей.') }
  }
  const completeTask = async () => {
    if (!form.title.trim()) { setError('Сначала укажите название задачи.'); return }
    const nextForm = { ...form, done: !form.done }
    try {
      if (task) await onSetTaskDone(task, nextForm.done)
      setForm(nextForm)
      setError('')
    } catch (e) { setError(e.message || 'Не удалось обновить статус задачи.') }
  }
  const addSubtask = event => {
    event.preventDefault()
    const title = subtaskDraft.trim()
    if (!title) return
    update('subtasks', [...form.subtasks, { id: crypto.randomUUID(), title, done: false }])
    setSubtaskDraft('')
  }
  const dismiss = async () => {
    if (form.title.trim() || form.description.trim()) {
      try { await onSave({ ...form, title: form.title.trim() || 'Без названия' }) } catch (e) { setError(e.message || 'Не удалось сохранить задачу.') }
      return
    }
    onClose()
  }

  return <div className="overlay task-overlay" onMouseDown={e => e.target === e.currentTarget && dismiss()}>
    <form className={`note-modal ${expanded ? 'expanded' : ''}`} style={{ '--note-color': form.color }} onSubmit={submit} onMouseDown={event => {
      if (picker === 'time' && !timePickerRef.current?.contains(event.target) && !event.target.closest('.time-trigger')) setPicker('')
    }}>
      <div className="note-topline">
        <div className="date-time-controls">
          <button type="button" className={`date-trigger ${picker === 'date' ? 'active' : ''}`} onClick={() => togglePicker('date')}><CalendarDays size={16}/>{dateText}</button>
          <button type="button" className={`time-trigger ${picker === 'time' ? 'active' : ''}`} onClick={() => togglePicker('time')}><Clock3 size={16}/></button>
        </div>
        <button type="button" className="expand-trigger" onClick={() => setExpanded(!expanded)}><Expand size={14}/>{expanded ? 'Свернуть' : 'Развернуть'}</button>
      </div>
      {picker === 'date' && <div className="date-popover">
        <div className="calendar-popover-head"><button type="button" onClick={() => setVisibleMonth(new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() - 1, 1))}><ChevronLeft size={16}/></button><strong>{monthLabel.format(visibleMonth).replace(/\s*г\./, '')}</strong><button type="button" onClick={() => setVisibleMonth(new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 1))}><ChevronRight size={16}/></button></div>
        <div className="calendar-popover-grid">{['П','В','С','Ч','П','С','В'].map((d,i)=><span className="weekday" key={`${d}-${i}`}>{d}</span>)}{calendarDays.map(day=><button type="button" key={dateKey(day)} className={`${day.getMonth() !== visibleMonth.getMonth() ? 'other-month' : ''} ${dateKey(day) === form.date ? 'chosen' : ''}`} onClick={() => chooseDate(day)}>{day.getDate()}</button>)}</div>
      </div>}
      {picker === 'time' && <div className="time-popover clock-popover" ref={timePickerRef}>
        <div className="clock-picker-heading">
          <button type="button" aria-label="Предыдущий день" onClick={() => shiftPickerDate(-1)}><ChevronLeft size={18}/></button>
          <strong>{clockDateLabel.format(selectedDate)}</strong>
          <button type="button" aria-label="Следующий день" onClick={() => shiftPickerDate(1)}><ChevronRight size={18}/></button>
        </div>
        <div className="clock-picker-values">
          <div className="clock-picker-unit">
            <button type="button" aria-label="Увеличить час" onClick={() => adjustTime('hour', 1)}><ChevronUp size={19}/></button>
            <input className="clock-picker-input" aria-label="Часы" inputMode="numeric" maxLength={2} value={hourInput} onChange={event => editTimePart('hour', event.target.value)} onFocus={event => event.target.select()} onBlur={() => normalizeTimeInput('hour')} />
            <button type="button" aria-label="Уменьшить час" onClick={() => adjustTime('hour', -1)}><ChevronDown size={19}/></button>
          </div>
          <span className="clock-picker-separator">:</span>
          <div className="clock-picker-unit">
            <button type="button" aria-label="Увеличить минуту" onClick={() => adjustTime('minute', 1)}><ChevronUp size={19}/></button>
            <input className="clock-picker-input" aria-label="Минуты" inputMode="numeric" maxLength={2} value={minuteInput} onChange={event => editTimePart('minute', event.target.value)} onFocus={event => event.target.select()} onBlur={() => normalizeTimeInput('minute')} />
            <button type="button" aria-label="Уменьшить минуту" onClick={() => adjustTime('minute', -1)}><ChevronDown size={19}/></button>
          </div>
        </div>
      </div>}
      {picker === 'color' && <div className="color-popover">{colors.map(color=><button type="button" key={color} className={form.color === color ? 'selected' : ''} style={{ '--swatch-color': color }} onClick={() => { update('color', color); setPicker('') }} aria-label={`Выбрать цвет ${color}`} />)}</div>}
      {picker === 'recurrence' && <div className="recurrence-popover">{recurrenceOptions.map(([value, label]) => <button type="button" key={value} className={form.recurrence === value ? 'selected' : ''} onClick={() => { update('recurrence', value); setPicker('') }}>{label}{form.recurrence === value && <Check size={15}/>}</button>)}</div>}
      <div className="title-line"><div ref={titleWrapRef} className={`note-title-wrap ${form.done ? 'is-done' : ''}`}><input className="note-title" autoFocus required maxLength="120" placeholder="Название задачи" value={form.title} onChange={e => update('title', e.target.value)} /><span ref={titleMeasureRef} className="note-title-measure" aria-hidden="true">{form.title}</span><span className="note-title-strike" style={{ width: `${titleStrikeWidth}px` }} aria-hidden="true" /></div><button type="button" className={`done-trigger ${form.done ? 'checked' : ''}`} title={form.done ? 'Вернуть задачу в активные' : 'Завершить задачу'} onClick={completeTask}><CheckCircle2 size={20}/></button></div>
      <div className="note-writing-area">
        <textarea className="note-description" rows={expanded ? 8 : 4} maxLength="1000" placeholder="Добавьте заметку..." value={form.description} onChange={e => update('description', e.target.value)} />
        <div className="subtasks-list">{form.subtasks.map((subtask, index) => <div className={`subtask-item ${subtask.done ? 'is-done' : ''}`} key={subtask.id || index}><button type="button" className="subtask-check" aria-label={subtask.done ? 'Вернуть подзадачу' : 'Завершить подзадачу'} onClick={() => update('subtasks', form.subtasks.map((item, i) => i === index ? { ...item, done: !item.done } : item))}>{subtask.done && <Check size={12}/>}</button>{editingSubtaskId === subtask.id ? <input className="subtask-edit-input" autoFocus value={subtask.title} aria-label="Редактировать подзадачу" onChange={event => update('subtasks', form.subtasks.map((item, i) => i === index ? { ...item, title: event.target.value } : item))} onBlur={() => setEditingSubtaskId(null)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); setEditingSubtaskId(null) } if (event.key === 'Escape') setEditingSubtaskId(null) }} maxLength={120}/> : <button type="button" className="subtask-title-button" onClick={() => setEditingSubtaskId(subtask.id)} title="Нажмите, чтобы изменить подзадачу"><span className="subtask-title-text">{subtask.title}</span></button>}<button type="button" className="subtask-remove" aria-label="Удалить подзадачу" onClick={() => update('subtasks', form.subtasks.filter((_, i) => i !== index))}><X size={14}/></button></div>)}
          <div className="subtask-add"><Plus size={15}/><input ref={subtaskInputRef} aria-label="Новая подзадача" placeholder="Добавить подзадачу" value={subtaskDraft} onChange={event => setSubtaskDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') addSubtask(event) }} maxLength={120}/>{subtaskDraft.trim() && <button type="button" aria-label="Добавить" onClick={addSubtask}><Check size={15}/></button>}</div>
        </div>
      </div>
      {error && <p className="form-error">{error}</p>}
      <div className="note-toolbar">
        <button type="button" title="Добавить подзадачу" onClick={() => { setPicker(''); setMenuOpen(false); setMenuSection(''); subtaskInputRef.current?.focus() }}><ListTodo size={18}/></button>
        <button type="button" className={picker === 'recurrence' || form.recurrence !== 'never' ? 'tool-active' : ''} title={`Повтор: ${recurrenceOptions.find(([value]) => value === form.recurrence)?.[1]}`} onClick={() => togglePicker('recurrence')}><RotateCcw size={18}/></button>
        <button type="button" className={picker === 'color' ? 'tool-active' : ''} title="Цвет задачи" onClick={() => togglePicker('color')}><Droplet size={18}/></button>
        <button type="submit" title="Сохранить"><CheckCircle2 size={18}/></button>
        <button type="button" title="Дополнительные действия" className={menuOpen ? 'tool-active' : ''} onClick={() => { const open = !menuOpen; setMenuOpen(open); setMenuSection(''); setPicker('') }}><MoreVertical size={18}/></button>
      </div>
      {menuOpen && <div className="task-menu">
        {!menuSection && <>
          <button type="button" onClick={() => { setExpanded(true); setMenuOpen(false) }}><ArrowRight size={16}/> Развернуть задачу</button>
          {task && <>
            <button type="button" onClick={() => setMenuSection('move')}><ArrowRight size={16}/> Перенести <ChevronRight size={15} className="menu-chevron"/></button>
            <button type="button" onClick={() => setMenuSection('copy')}><Copy size={16}/> Копировать <ChevronRight size={15} className="menu-chevron"/></button>
            <button type="button" className="delete-action" onClick={() => onDelete(task.id).catch(e => setError(e.message || 'Не удалось удалить задачу.'))}><Trash2 size={16}/> Удалить</button>
          </>}
        </>}
        {menuSection && <>
          <button type="button" className="menu-back" onClick={() => setMenuSection('')}><ChevronLeft size={15}/> Назад</button>
          <button type="button" onClick={() => { const date = dateKey(new Date()); setMenuDate(date); applyMenuDate(menuSection, date) }}>{menuSection === 'copy' ? 'Скопировать на сегодня' : 'На сегодня'}</button>
          <button type="button" onClick={() => { const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1); const date = dateKey(tomorrow); setMenuDate(date); applyMenuDate(menuSection, date) }}>{menuSection === 'copy' ? 'Скопировать на завтра' : 'На завтра'}</button>
          <div className="menu-date-choice"><CalendarDays size={15}/><span>Выбрать дату</span><input aria-label="Выберите дату" type="date" value={menuDate} onChange={event => { setMenuDate(event.target.value); if (event.target.value) applyMenuDate(menuSection, event.target.value) }}/></div>
        </>}
      </div>}
    </form>
  </div>
}
