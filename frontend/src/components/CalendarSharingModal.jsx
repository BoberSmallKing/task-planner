import { useEffect, useState } from 'react'
import { ArrowLeft, Check, X } from 'lucide-react'
import { getCalendarParticipants, inviteToCalendar, removeCalendarParticipant } from '../api.js'

export default function CalendarSharingModal({ calendar, canInvite, embedded = false, onBack, onClose }) {
  const [page, setPage] = useState('participants')
  const [participants, setParticipants] = useState([])
  const [email, setEmail] = useState('')
  const [permission, setPermission] = useState('edit')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const refresh = () => getCalendarParticipants().then(setParticipants).catch(e => setError(e.message))
  useEffect(() => { refresh() }, [calendar?.ownerId])

  const sendInvitation = async event => {
    event.preventDefault()
    setBusy(true); setError('')
    try {
      await inviteToCalendar({ email: email.trim(), permission })
      setEmail(''); await refresh(); setPage('participants')
    } catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }

  const remove = async userId => {
    try { await removeCalendarParticipant(userId); await refresh() } catch (e) { setError(e.message) }
  }

  return <div className={embedded ? 'sharing-embedded' : 'overlay sharing-overlay'} onMouseDown={event => !embedded && event.target === event.currentTarget && onClose()}>
    <section className={`sharing-panel ${embedded ? 'sharing-panel-embedded' : ''}`} aria-label={page === 'invite' ? 'Пригласить в календарь' : 'Поделиться календарём'}>
      <header className="sharing-heading">
        <button type="button" aria-label="Назад" onClick={() => page === 'invite' ? setPage('participants') : (embedded ? onBack() : onClose())}><ArrowLeft size={17}/></button>
        <strong>{page === 'invite' ? 'Пригласить в календарь' : 'Поделиться календарём'}</strong>
        <button type="button" aria-label="Закрыть" onClick={onClose}><X size={17}/></button>
      </header>
      <div className="sharing-subtitle">{calendar?.ownerLogin || 'Календарь'}</div>
      {page === 'participants' ? <>
        <div className="sharing-list-title"><span className="sharing-people">♧</span><span>Участники календаря</span></div>
        <div className="sharing-members">{participants.map(person => <div className="sharing-member" key={person.userId}>
          <span className="sharing-avatar">{person.login?.slice(0, 1).toUpperCase()}</span>
          <span className="sharing-name"><b>{person.login}</b><small>{person.status === 'pending' ? 'Приглашение отправлено' : person.permission === 'edit' ? 'Редактор' : person.permission === 'read' ? 'Только чтение' : 'Владелец'}</small></span>
          <span className="sharing-badge">{person.permission === 'owner' ? 'Владелец' : person.status === 'pending' ? 'Ожидает' : person.permission === 'edit' ? 'Редактор' : 'Чтение'}</span>
          {canInvite && person.permission !== 'owner' && <button className="sharing-remove" aria-label={`Удалить ${person.login}`} onClick={() => remove(person.userId)}><X size={14}/></button>}
        </div>)}</div>
        {canInvite && <button className="sharing-primary" onClick={() => { setError(''); setPage('invite') }}>Пригласить</button>}
      </> : <form onSubmit={sendInvitation}>
        <label className="sharing-email"><input autoFocus required type="email" placeholder="name@example.com" value={email} onChange={e => setEmail(e.target.value)} /></label>
        <div className="sharing-permissions">
          <button type="button" className={permission === 'read' ? 'selected' : ''} onClick={() => setPermission('read')}>Только для чтения{permission === 'read' && <Check size={17}/>}</button>
          <button type="button" className={permission === 'edit' ? 'selected' : ''} onClick={() => setPermission('edit')}>Редактор{permission === 'edit' && <Check size={17}/>}</button>
        </div>
        <button className="sharing-primary" disabled={busy}>{busy ? 'Отправка…' : 'Отправить приглашение'}</button>
      </form>}
      {error && <p className="sharing-error">{error}</p>}
      <p className="sharing-footnote">Приглашение появится в аккаунте пользователя после входа.</p>
    </section>
  </div>
}
