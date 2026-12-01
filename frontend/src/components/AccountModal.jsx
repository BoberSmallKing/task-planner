import { useEffect, useState } from 'react'
import { ArrowLeft, Search, Send, Settings, Share2, X } from 'lucide-react'
import { acceptCalendarInvitation, createTelegramLinkCode, declineCalendarInvitation, getCalendarInvitations, getTelegramStatus, loginUser, lookupUser, registerUser, unlinkTelegram } from '../api.js'
import Mascot from './Mascot.jsx'
import CalendarSharingModal from './CalendarSharingModal.jsx'

export default function AccountModal({ user, calendars = [], activeCalendarId, onCalendarChange, onInvitationAccepted, onSearch, onClose, onAuthenticated, onLogout }) {
  const [stage, setStage] = useState('login')
  const [accountExists, setAccountExists] = useState(false)
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirmation, setPasswordConfirmation] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [invitations, setInvitations] = useState([])
  const [profileError, setProfileError] = useState('')
  const [sharingOpen, setSharingOpen] = useState(false)
  const [telegramStatus, setTelegramStatus] = useState(null)
  const [telegramLink, setTelegramLink] = useState('')
  const [telegramError, setTelegramError] = useState('')
  const [telegramBusy, setTelegramBusy] = useState(false)

  useEffect(() => {
    if (user) getCalendarInvitations().then(setInvitations).catch(e => setProfileError(e.message))
  }, [user])

  useEffect(() => {
    if (user) getTelegramStatus().then(setTelegramStatus).catch(e => setTelegramError(e.message))
  }, [user])

  useEffect(() => {
    if (!user || !telegramLink || telegramStatus?.linked) return
    const timer = window.setInterval(() => {
      getTelegramStatus().then(status => {
        setTelegramStatus(status)
        if (status.linked) setTelegramLink('')
      }).catch(() => {})
    }, 2000)
    return () => window.clearInterval(timer)
  }, [user, telegramLink, telegramStatus?.linked])

  const connectTelegram = async () => {
    setTelegramBusy(true); setTelegramError('')
    try {
      const result = await createTelegramLinkCode()
      setTelegramLink(result.botUrl)
    } catch (e) { setTelegramError(e.message) }
    finally { setTelegramBusy(false) }
  }

  const disconnectTelegram = async () => {
    setTelegramBusy(true); setTelegramError('')
    try {
      await unlinkTelegram()
      setTelegramStatus({ linked: false }); setTelegramLink('')
    } catch (e) { setTelegramError(e.message) }
    finally { setTelegramBusy(false) }
  }

  const acceptInvitation = async ownerId => {
    try {
      await acceptCalendarInvitation(ownerId)
      setInvitations(items => items.filter(item => item.ownerId !== ownerId))
      onInvitationAccepted(ownerId)
    } catch (e) { setProfileError(e.message) }
  }

  const declineInvitation = async ownerId => {
    try {
      await declineCalendarInvitation(ownerId)
      setInvitations(items => items.filter(item => item.ownerId !== ownerId))
    } catch (e) { setProfileError(e.message) }
  }

  const submit = async event => {
    event.preventDefault()
    setError('')
    if (stage === 'login') {
      setBusy(true)
      try {
        const result = await lookupUser({ login: login.trim() })
        setAccountExists(result.exists)
        setStage('password')
      } catch (e) { setError(e.message || 'Не удалось проверить логин.') }
      finally { setBusy(false) }
      return
    }
    if (!accountExists) {
      if ([...password].length < 8 || !/\p{N}/u.test(password)) {
        setError('Пароль должен содержать минимум 8 символов и хотя бы одну цифру.')
        return
      }
      if (password !== passwordConfirmation) {
        setError('Пароли не совпадают.')
        return
      }
    }
    setBusy(true)
    try {
      const session = !accountExists
        ? await registerUser({ login: login.trim(), password, passwordConfirmation })
        : await loginUser({ login: login.trim(), password })
      onAuthenticated(session)
    } catch (e) {
      setError(e.message || 'Не удалось выполнить вход.')
    } finally { setBusy(false) }
  }

  if (user) return <div className="account-backdrop" onMouseDown={event => event.target === event.currentTarget && onClose()}>
    <section className={`account-panel ${sharingOpen ? 'account-panel-sharing' : ''}`} aria-label={sharingOpen ? 'Поделиться календарём' : 'Профиль пользователя'}>
      {sharingOpen
        ? <CalendarSharingModal embedded calendar={calendars.find(item => String(item.ownerId) === String(activeCalendarId)) || { ownerId: activeCalendarId, ownerLogin: user.login }} canInvite={String(activeCalendarId) === String(user.id)} onBack={() => setSharingOpen(false)} onClose={onClose} />
        : <>
          <div className="account-heading"><strong>{user.login}</strong><button onClick={onClose} aria-label="Закрыть"><X size={17}/></button></div>
          <button type="button" className="account-search" onClick={onSearch}><Search size={17}/><span>Поиск</span><kbd>Ctrl</kbd><kbd>F</kbd></button>
          {calendars.length > 1 && <label className="calendar-switcher">Календарь<select value={activeCalendarId || user.id} onChange={e => onCalendarChange(Number(e.target.value))}>{calendars.map(calendar => <option key={calendar.ownerId} value={calendar.ownerId}>{calendar.ownerId === user.id ? 'Мой календарь' : `${calendar.ownerLogin} — общий`}</option>)}</select></label>}
          <div className="account-actions">
            <button onClick={() => { setNotice(''); setSharingOpen(true) }}><Share2 size={19}/><span>Поделиться</span></button>
            <button onClick={() => setNotice('Настройки скоро появятся.')}><Settings size={19}/><span>Настройки</span></button>
          </div>
          <button type="button" className={`account-connect-bot ${telegramStatus?.linked ? 'is-connected' : ''}`} onClick={telegramStatus?.linked ? disconnectTelegram : connectTelegram} disabled={telegramBusy}>
            <Send size={17}/><span>{telegramBusy ? 'Подождите…' : telegramStatus?.linked ? 'Telegram подключён · Отключить' : 'Подключить бота для напоминаний'}</span>
          </button>
          {telegramLink && !telegramStatus?.linked && <div className="telegram-connect-hint"><span>Нажмите кнопку и запустите бота, чтобы связать аккаунт.</span><a href={telegramLink} target="_blank" rel="noreferrer">Открыть Telegram</a></div>}
          {telegramError && <p className="account-notice account-error">{telegramError}</p>}
          {invitations.length > 0 && <div className="account-invitations"><strong>Приглашения</strong>{invitations.map(invite => <div className="account-invitation" key={invite.ownerId}><span><b>{invite.ownerLogin}</b><small>{invite.permission === 'edit' ? 'Редактирование' : 'Только чтение'}</small></span><div><button onClick={() => acceptInvitation(invite.ownerId)}>Принять</button><button onClick={() => declineInvitation(invite.ownerId)} aria-label="Отклонить приглашение"><X size={14}/></button></div></div>)}</div>}
          {notice && <p className="account-notice">{notice}</p>}
          {profileError && <p className="account-notice account-error">{profileError}</p>}
          <button className="account-logout" onClick={onLogout}>Выйти из аккаунта</button>
        </>}
    </section>
  </div>

  return <div className="overlay account-overlay" onMouseDown={event => event.target === event.currentTarget && onClose()}>
    <form className="account-auth" onSubmit={submit}>
      <div className="auth-heading">{stage === 'password' && <button className="auth-back" type="button" onClick={() => { setStage('login'); setPassword(''); setPasswordConfirmation(''); setError('') }} aria-label="Изменить логин"><ArrowLeft size={17}/></button>}<button type="button" onClick={onClose} aria-label="Закрыть"><X size={18}/></button></div>
      <Mascot />
      <h2>Привет!</h2>
      {stage === 'login'
        ? <label className="auth-field"><input autoFocus required type="email" autoComplete="email" value={login} onChange={e => setLogin(e.target.value)} placeholder="Электронная почта" /></label>
        : <>
          <div className="auth-login-value">{login}</div>
          <label className="auth-field"><input autoFocus required type="password" autoComplete={accountExists ? 'current-password' : 'new-password'} value={password} onChange={e => setPassword(e.target.value)} placeholder="Пароль" /></label>
          {!accountExists && <label className="auth-field"><input required type="password" autoComplete="new-password" value={passwordConfirmation} onChange={e => setPasswordConfirmation(e.target.value)} placeholder="Повторите пароль" /></label>}
        </>}
      {error && <p className="auth-error">{error}</p>}
      <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Подождите…' : stage === 'login' ? 'Продолжить' : accountExists ? 'Войти' : 'Создать аккаунт'}</button>
      {stage === 'password' && !accountExists && <p className="password-hint">Минимум 8 символов и одна цифра.</p>}
    </form>
  </div>
}
