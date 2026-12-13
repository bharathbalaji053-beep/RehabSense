
import { useEffect, useMemo, useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import {
  Activity,
  ArrowUpRight,
  Bell,
  CalendarDays,
  ChartNoAxesCombined,
  CircleHelp,
  ClipboardList,
  Download,
  Dumbbell,
  Eye,
  EyeOff,
  FileText,
  Hand,
  HeartPulse,
  House,
  LogOut,
  Menu,
  Pause,
  Play,
  RotateCw,
  Search,
  Settings,
  ShieldCheck,
  Square,
  UserRound,
  Waves,
  Wifi,
  WifiOff,
} from 'lucide-react'

const API = import.meta.env.VITE_API_BASE || 'http://localhost:8000'

type User = {
  id: number
  name: string
  email: string
  role: string
  patient_code?: string
}

type Reading = {
  flex_angle: number
  wrist_angle: number
  reps: number
  quality: number
  received_at: string
  device_id: string
}

type Session = {
  id: number
  exercise_name: string
  duration_seconds: number
  reps: number
  average_quality: number
  max_rom: number
  created_at: string
}

type Exercise = {
  id: string
  name: string
  region: string
  description: string
  target_rom: number
  sets: number
  reps: number
  icon: string
}

type ApiFunction = (
  path: string,
  options?: RequestInit
) => Promise<Response>

const exerciseFallback: Exercise[] = [
  {
    id: 'finger-flexion',
    name: 'Finger Flexion',
    region: 'Fingers',
    description: 'Practice controlled finger closing and opening movements.',
    target_rom: 90,
    sets: 3,
    reps: 10,
    icon: 'hand',
  },
  {
    id: 'finger-extension',
    name: 'Finger Extension',
    region: 'Fingers',
    description: 'Practice extending and relaxing the fingers.',
    target_rom: 70,
    sets: 3,
    reps: 10,
    icon: 'hand',
  },
  {
    id: 'wrist-rotation',
    name: 'Wrist Rotation',
    region: 'Wrist',
    description: 'Explore comfortable wrist rotation with steady movement.',
    target_rom: 60,
    sets: 2,
    reps: 8,
    icon: 'rotate',
  },
  {
    id: 'grip-strength',
    name: 'Grip Strength',
    region: 'Hand',
    description: 'Practice gentle grip and release using a soft therapy object.',
    target_rom: 60,
    sets: 3,
    reps: 10,
    icon: 'activity',
  },
  {
    id: 'wrist-flexion',
    name: 'Wrist Flexion',
    region: 'Wrist',
    description: 'Move the wrist forward within a comfortable range.',
    target_rom: 45,
    sets: 2,
    reps: 8,
    icon: 'rotate',
  },
  {
    id: 'wrist-extension',
    name: 'Wrist Extension',
    region: 'Wrist',
    description: 'Move the wrist backward with slow controlled motion.',
    target_rom: 45,
    sets: 2,
    reps: 8,
    icon: 'rotate',
  },
  {
    id: 'finger-abduction',
    name: 'Finger Abduction',
    region: 'Fingers',
    description: 'Gently spread the fingers apart and return them together.',
    target_rom: 35,
    sets: 2,
    reps: 10,
    icon: 'hand',
  },
  {
    id: 'finger-adduction',
    name: 'Finger Adduction',
    region: 'Fingers',
    description: 'Bring separated fingers together with controlled movement.',
    target_rom: 35,
    sets: 2,
    reps: 10,
    icon: 'hand',
  },
  {
    id: 'thumb-opposition',
    name: 'Thumb Opposition',
    region: 'Thumb',
    description: 'Move the thumb toward each fingertip in sequence.',
    target_rom: 50,
    sets: 2,
    reps: 8,
    icon: 'hand',
  },
  {
    id: 'wrist-radial-ulnar',
    name: 'Radial & Ulnar Deviation',
    region: 'Wrist',
    description: 'Move the wrist gently side to side without forcing the range.',
    target_rom: 35,
    sets: 2,
    reps: 8,
    icon: 'rotate',
  },
]

function App() {
  const [token, setToken] = useState(
    () => localStorage.getItem('rs_token') || ''
  )
  const [user, setUser] = useState<User | null>(null)
  const [page, setPage] = useState('Dashboard')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [sessions, setSessions] = useState<Session[]>([])
  const [exercises, setExercises] = useState<Exercise[]>(exerciseFallback)
  const [latest, setLatest] = useState<Reading | null>(null)
  const [selected, setSelected] = useState('finger-flexion')
  const [recording, setRecording] = useState(false)
  const [started, setStarted] = useState<number | null>(null)
  const [sessionReps, setSessionReps] = useState(0)
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(false)

  const headers = useMemo(
    () => ({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    }),
    [token]
  )

  async function api(path: string, options: RequestInit = {}) {
    const response = await fetch(API + path, {
      ...options,
      headers: {
        ...headers,
        ...(options.headers || {}),
      },
    })

    if (!response.ok) {
      const data = await response.json().catch(() => ({
        detail: 'Request failed',
      }))

      throw new Error(data.detail || 'Request failed')
    }

    return response
  }

  async function refresh() {
    if (!token) return

    setLoading(true)

    try {
      const [meResponse, sessionsResponse, exercisesResponse] =
        await Promise.all([
          api('/api/auth/me'),
          api('/api/sessions'),
          api('/api/exercises'),
        ])

      const userData = await meResponse.json()
      const sessionData = await sessionsResponse.json()
      const exerciseData = await exercisesResponse.json()

      setUser(userData)
      setSessions(Array.isArray(sessionData) ? sessionData : [])

      if (Array.isArray(exerciseData) && exerciseData.length > 0) {
        setExercises(exerciseData)
      }

      try {
        const sensorResponse = await api('/api/sensor/latest')
        const sensorData = await sensorResponse.json()
        const reading = sensorData.reading || null

        setLatest(reading)

        if (reading) {
          setSessionReps(reading.reps || 0)
        }
      } catch {
        setLatest(null)
      }
    } catch (error) {
      setNotice((error as Error).message)
      logout()
    } finally {
      setLoading(false)
    }
  }

  function logout() {
    localStorage.removeItem('rs_token')
    setToken('')
    setUser(null)
    setLatest(null)
    setRecording(false)
    setStarted(null)
    setPage('Dashboard')
  }

  useEffect(() => {
    if (token) {
      void refresh()
    }
  }, [token])

  useEffect(() => {
    if (!token) return

    const interval = window.setInterval(async () => {
      try {
        const response = await api('/api/sensor/latest')
        const data = await response.json()
        const reading = data.reading || null

        setLatest(reading)

        if (reading) {
          setSessionReps(reading.reps || 0)
        }
      } catch {
        // Keep the application running if the sensor is temporarily unavailable.
      }
    }, 1800)

    return () => window.clearInterval(interval)
  }, [token, headers])

  async function saveSession() {
    if (!started) {
      setNotice('Start a session before saving.')
      return
    }

    const duration = Math.max(
      1,
      Math.round((Date.now() - started) / 1000)
    )

    try {
      await api('/api/sessions', {
        method: 'POST',
        body: JSON.stringify({
          exercise_id: selected,
          duration_seconds: duration,
          reps: sessionReps,
          average_quality: latest?.quality || 0,
          max_rom: latest?.flex_angle || 0,
        }),
      })

      setRecording(false)
      setStarted(null)
      setSessionReps(0)

      await refresh()

      setPage('Session History')
      setNotice('Session saved successfully.')
    } catch (error) {
      setNotice((error as Error).message)
    }
  }

  async function downloadReport(id: number) {
    try {
      const response = await api(`/api/sessions/${id}/report`)
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')

      link.href = url
      link.download = `rehabsense-session-${id}.pdf`
      document.body.appendChild(link)
      link.click()
      link.remove()

      URL.revokeObjectURL(url)
    } catch (error) {
      setNotice((error as Error).message)
    }
  }

  const active =
    exercises.find((exercise) => exercise.id === selected) ||
    exerciseFallback[0]

  if (!token || !user) {
    return (
      <Auth
        onLogin={(newToken) => {
          localStorage.setItem('rs_token', newToken)
          setToken(newToken)
        }}
        notice={notice}
      />
    )
  }

  const navigation: { name: string; Icon: LucideIcon }[] = [
    { name: 'Dashboard', Icon: House },
    ...(user.role === 'doctor'
      ? [{ name: 'Doctor Dashboard', Icon: HeartPulse }]
      : []),
    { name: 'Exercises', Icon: Dumbbell },
    { name: 'Live Monitoring', Icon: Activity },
    { name: 'Session History', Icon: ClipboardList },
    { name: 'Reports', Icon: FileText },
    { name: 'Settings', Icon: Settings },
  ]

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">✳</div>
          <div>
            <b>RehabSense</b>
            <small>Move · Heal · Thrive</small>
          </div>
        </div>

        <div className="nav-label">WORKSPACE</div>

        {navigation.map(({ name, Icon }) => (
          <button
            key={name}
            className={`nav-item ${page === name ? 'active' : ''}`}
            onClick={() => {
              setPage(name)
              setMobileOpen(false)
            }}
          >
            <Icon size={17} />
            {name}
          </button>
        ))}

        <div className="side-bottom">
          <div className="help-card">
            <CircleHelp size={18} />
            <b>Need assistance?</b>
            <span>Explore your recovery guide</span>
          </div>

          <div className="user-mini">
            <div className="avatar">
              {user.name.slice(0, 1).toUpperCase()}
            </div>

            <div className="user-info">
              <b>{user.name}</b>
              <small>
                {user.role} · {user.patient_code || 'Member'}
              </small>
            </div>

            <button
              className="icon-btn"
              onClick={logout}
              title="Sign out"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <button
            className="icon-btn mobile-menu"
            onClick={() => setMobileOpen(!mobileOpen)}
          >
            <Menu />
          </button>

          <div className="crumb">
            Workspace <span>/</span> <b>{page}</b>
          </div>

          <div className="top-actions">
            <div className="searchbox">
              <Search size={15} />
              <input
                placeholder="Search anything..."
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    setPage('Exercises')
                  }
                }}
              />
            </div>

            <button className="icon-btn" title="Notifications">
              <Bell size={18} />
            </button>

            <div className="top-avatar">
              {user.name.slice(0, 1).toUpperCase()}
            </div>
          </div>
        </header>

        {notice && (
          <div className="notice" onClick={() => setNotice('')}>
            {notice}
            <button onClick={() => setNotice('')}>×</button>
          </div>
        )}

        {page === 'Dashboard' && (
          <Dashboard
            user={user}
            sessions={sessions}
            latest={latest}
            setPage={setPage}
            exercises={exercises}
          />
        )}

        {page === 'Doctor Dashboard' && (
          <DoctorDashboard api={api} />
        )}

        {page === 'Exercises' && (
          <ExercisePage
            exercises={exercises}
            onStart={(id) => {
              setSelected(id)
              setPage('Live Monitoring')
            }}
          />
        )}

        {page === 'Live Monitoring' && (
          <LivePage
            latest={latest}
            active={active}
            recording={recording}
            setRecording={setRecording}
            started={started}
            setStarted={setStarted}
            reps={sessionReps}
            setReps={setSessionReps}
            save={saveSession}
          />
        )}

        {page === 'Session History' && (
          <HistoryPage
            sessions={sessions}
            download={downloadReport}
          />
        )}

        {page === 'Reports' && (
          <ReportsPage
            sessions={sessions}
            download={downloadReport}
          />
        )}

        {page === 'Settings' && (
          <SettingsPage
            user={user}
            api={api}
            refresh={refresh}
            setNotice={setNotice}
          />
        )}

        <footer className="footer">
          <span>© 2026 RehabSense</span>
          <span>
            Advanced rehabilitation · Real-time insights · Better tomorrow
          </span>
          <span>Because every movement matters.</span>
        </footer>
      </main>
    </div>
  )
}

function Auth({
  onLogin,
  notice,
}: {
  onLogin: (token: string) => void
  notice: string
}) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('patient')
  const [show, setShow] = useState(false)
  const [error, setError] = useState(notice)

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    try {
      const response = await fetch(
        `${API}/api/auth/${mode === 'login' ? 'login' : 'register'}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(
            mode === 'login'
              ? { email, password }
              : { name, email, password, role }
          ),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to continue')
      }

      onLogin(data.access_token)
    } catch (error) {
      setError((error as Error).message)
    }
  }

  return (
    <div className="auth-page">
      <section className="auth-visual">
        <div className="auth-brand">
          <span className="brand-mark">✳</span>
          <div>
            <b>RehabSense</b>
            <small>Move · Heal · Thrive</small>
          </div>
        </div>

        <div className="auth-copy">
          <span className="eyebrow">MOVEMENT INTELLIGENCE</span>
          <h1>
            Smarter
            <br />
            Rehabilitation.
            <br />
            A Healthier <i>You.</i>
          </h1>

          <p>
            Monitor, understand and improve hand and wrist movement
            with meaningful rehabilitation insights.
          </p>

          <div className="auth-pills">
            <span>
              <ShieldCheck />
              Evidence-led design
            </span>
            <span>
              <Activity />
              Real-time monitoring
            </span>
          </div>
        </div>

        <div className="auth-art">
          <img
            src="/images/reference-hand-hero.jpg"
            alt="Anatomical hand visualization"
          />
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
        </div>

        <div className="auth-quote">
          Because every
          <br />
          movement matters...
        </div>
      </section>

      <section className="auth-form-wrap">
        <div className="auth-form">
          <div className="auth-logo-small">
            <span className="brand-mark">✳</span>
            <div>
              <b>RehabSense</b>
              <small>Move · Heal · Thrive</small>
            </div>
          </div>

          <span className="eyebrow">YOUR RECOVERY JOURNEY</span>

          <h2>
            {mode === 'login' ? 'Welcome Back' : 'Create Account'}
          </h2>

          <p className="muted">
            {mode === 'login'
              ? 'Sign in to continue your rehabilitation journey.'
              : 'Create your account to get started.'}
          </p>

          {error && <div className="error">{error}</div>}

          <form onSubmit={submit}>
            {mode === 'register' && (
              <label>
                Full name
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                  placeholder="Your name"
                />
              </label>
            )}

            <label>
              Email address
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                placeholder="you@example.com"
              />
            </label>

            <label>
              Password
              <div className="password">
                <input
                  type={show ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  minLength={8}
                  placeholder="At least 8 characters"
                />

                <button
                  type="button"
                  onClick={() => setShow(!show)}
                  aria-label={show ? 'Hide password' : 'Show password'}
                >
                  {show ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </label>

            {mode === 'register' && (
              <label>
                Account type
                <select
                  value={role}
                  onChange={(event) => setRole(event.target.value)}
                >
                  <option value="patient">Patient</option>
                  <option value="doctor">Doctor</option>
                </select>
              </label>
            )}

            <button className="primary wide" type="submit">
              {mode === 'login' ? 'Sign In' : 'Create Account'}
              <ArrowUpRight size={17} />
            </button>
          </form>

          <div className="auth-switch">
            {mode === 'login'
              ? "Don't have an account?"
              : 'Already registered?'}

            <button
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login')
                setError('')
              }}
            >
              {mode === 'login' ? 'Sign Up' : 'Sign In'}
            </button>
          </div>

          <small className="legal">
            Your movement. Your progress. Your recovery.
          </small>
        </div>

        <div className="auth-hand">
          <img
            src="/images/reference-hand-login.jpg"
            alt="Anatomical hand movement"
          />
          <span>
            Track. Improve.
            <br />
            Recover.
          </span>
        </div>
      </section>
    </div>
  )
}

function Dashboard({
  user,
  sessions,
  latest,
  setPage,
  exercises,
}: {
  user: User
  sessions: Session[]
  latest: Reading | null
  setPage: (page: string) => void
  exercises: Exercise[]
}) {
  const average = sessions.length
    ? Math.round(
        sessions.reduce(
          (total, session) => total + session.average_quality,
          0
        ) / sessions.length
      )
    : 0

  const totalDuration = sessions.reduce(
    (total, session) => total + session.duration_seconds,
    0
  )

  const sensorConnected =
    !!latest &&
    Date.now() - new Date(latest.received_at).getTime() < 10000

  return (
    <div className="content">
      <div className="welcome-row">
        <div>
          <span className="eyebrow">YOUR OVERVIEW</span>
          <h1>
            Good morning, {user.name.split(' ')[0]} <span>✦</span>
          </h1>
          <p className="muted">
            A little progress each day adds up to remarkable results.
          </p>
        </div>

        <button
          className="primary"
          onClick={() => setPage('Live Monitoring')}
        >
          <Play size={16} />
          Start a session
        </button>
      </div>

      <div className="stat-grid">
        <Stat
          icon={<ChartNoAxesCombined />}
          label="Sessions completed"
          value={String(sessions.length)}
          note="Your recorded sessions"
        />

        <Stat
          icon={<Activity />}
          label="Average movement quality"
          value={`${average}%`}
          note="From saved sessions"
        />

        <Stat
          icon={<CalendarDays />}
          label="Practice time"
          value={`${Math.floor(totalDuration / 60)}m`}
          note="Total recorded duration"
        />

        <Stat
          icon={<Wifi />}
          label="Hardware status"
          value={sensorConnected ? 'Connected' : 'Offline'}
          note={
            sensorConnected
              ? 'Receiving sensor readings'
              : 'Waiting for ESP32'
          }
          tone={sensorConnected ? 'good' : 'neutral'}
        />
      </div>

      <div className="dashboard-grid">
        <section className="panel progress-panel">
          <div className="panel-head">
            <div>
              <span className="eyebrow">PERFORMANCE</span>
              <h3>Your progress overview</h3>
            </div>
            <span className="tag">All sessions</span>
          </div>

          {sessions.length > 0 ? (
            <>
              <div className="chart">
                <div className="chart-y">
                  <span>100%</span>
                  <span>75%</span>
                  <span>50%</span>
                  <span>25%</span>
                  <span>0%</span>
                </div>

                <svg
                  viewBox="0 0 600 210"
                  preserveAspectRatio="none"
                >
                  <defs>
                    <linearGradient
                      id="area"
                      x1="0"
                      x2="0"
                      y1="0"
                      y2="1"
                    >
                      <stop
                        offset="0"
                        stopColor="#e9795e"
                        stopOpacity=".28"
                      />
                      <stop
                        offset="1"
                        stopColor="#e9795e"
                        stopOpacity="0"
                      />
                    </linearGradient>
                  </defs>

                  {[15, 58, 101, 144, 187].map((y) => (
                    <line
                      key={y}
                      x1="0"
                      x2="600"
                      y1={y}
                      y2={y}
                      stroke="#eadfd4"
                      strokeDasharray="4 5"
                    />
                  ))}

                  <path
                    d={
                      sessions
                        .slice(0, 8)
                        .reverse()
                        .map((session, index) => {
                          const x =
                            index *
                            (600 /
                              Math.max(
                                1,
                                Math.min(7, sessions.length - 1)
                              ))

                          const y =
                            187 - session.average_quality * 1.7

                          return `${index ? 'L' : 'M'} ${x} ${y}`
                        })
                        .join(' ') +
                      ` L ${
                        Math.min(
                          600,
                          (Math.min(8, sessions.length) - 1) *
                            (600 /
                              Math.max(
                                1,
                                Math.min(7, sessions.length - 1)
                              ))
                        )
                      } 187 L 0 187 Z`
                    }
                    fill="url(#area)"
                  />

                  <polyline
                    points={sessions
                      .slice(0, 8)
                      .reverse()
                      .map((session, index) => {
                        const x =
                          index *
                          (600 /
                            Math.max(
                              1,
                              Math.min(7, sessions.length - 1)
                            ))

                        const y =
                          187 - session.average_quality * 1.7

                        return `${x},${y}`
                      })
                      .join(' ')}
                    fill="none"
                    stroke="#df765b"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />

                  {sessions.slice(0, 8).reverse().map((session, index) => {
                    const x =
                      index *
                      (600 /
                        Math.max(
                          1,
                          Math.min(7, sessions.length - 1)
                        ))

                    const y = 187 - session.average_quality * 1.7

                    return (
                      <circle
                        key={session.id}
                        cx={x}
                        cy={y}
                        r="4"
                        fill="#df765b"
                      />
                    )
                  })}
                </svg>
              </div>

              <div className="chart-x">
                <span>Oldest</span>
                <span>Latest session</span>
              </div>
            </>
          ) : (
            <div className="empty-chart">
              <ChartNoAxesCombined size={34} />
              <b>Your progress will appear here</b>
              <span>
                Complete and save a session to start building your trend.
              </span>
              <button
                className="text-btn"
                onClick={() => setPage('Exercises')}
              >
                Explore exercises <ArrowUpRight size={14} />
              </button>
            </div>
          )}
        </section>

        <section className="panel recommended">
          <div className="panel-head">
            <div>
              <span className="eyebrow">GET MOVING</span>
              <h3>Exercise library</h3>
            </div>

            <button
              className="text-btn"
              onClick={() => setPage('Exercises')}
            >
              View all <ArrowUpRight size={14} />
            </button>
          </div>

          <div className="recommend-art">
            <Hand size={88} />
            <div>
              <b>
                Small movements.
                <br />
                Meaningful progress.
              </b>
              <span>
                Choose a guided movement and begin when you're ready.
              </span>
            </div>
          </div>

          {exercises.slice(0, 2).map((exercise) => (
            <button
              className="exercise-line"
              key={exercise.id}
              onClick={() => setPage('Exercises')}
            >
              <span className="exercise-icon">
                <Hand size={18} />
              </span>

              <span>
                <b>{exercise.name}</b>
                <small>
                  {exercise.region} · {exercise.reps} suggested reps
                </small>
              </span>

              <ArrowUpRight size={16} />
            </button>
          ))}
        </section>
      </div>

      <div className="panel recent-panel">
        <div className="panel-head">
          <div>
            <span className="eyebrow">YOUR ACTIVITY</span>
            <h3>Recent sessions</h3>
          </div>

          <button
            className="text-btn"
            onClick={() => setPage('Session History')}
          >
            See history <ArrowUpRight size={14} />
          </button>
        </div>

        <SessionTable sessions={sessions.slice(0, 4)} />
      </div>
    </div>
  )
}

function Stat({
  icon,
  label,
  value,
  note,
  tone,
}: {
  icon: React.ReactNode
  label: string
  value: string
  note: string
  tone?: string
}) {
  return (
    <div className="stat-card">
      <div className="stat-icon">{icon}</div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      <div className={`stat-note ${tone || ''}`}>{note}</div>
    </div>
  )
}

function ExercisePage({
  exercises,
  onStart,
}: {
  exercises: Exercise[]
  onStart: (id: string) => void
}) {
  return (
    <div className="content">
      <div className="page-heading">
        <span className="eyebrow">MOVE WITH PURPOSE</span>
        <h1>Exercise Library</h1>
        <p className="muted">
          Choose from guided movements designed for hand and wrist
          rehabilitation.
        </p>
      </div>

      <div className="exercise-grid">
        {exercises.map((exercise, index) => (
          <div className="exercise-card" key={exercise.id}>
            <div className={`exercise-art art-${index % 4}`}>
              <img
                src="/images/reference-hand-hero.jpg"
                alt="Hand rehabilitation exercise"
              />
              <span>{exercise.region}</span>
            </div>

            <div className="exercise-body">
              <span className="eyebrow">
                {exercise.region.toUpperCase()} PROTOCOL
              </span>

              <h3>{exercise.name}</h3>
              <p>{exercise.description}</p>

              <div className="exercise-meta">
                <span>{exercise.sets} sets</span>
                <span>{exercise.reps} reps</span>
                <span>Target {exercise.target_rom}°</span>
              </div>

              <button
                className="primary wide"
                onClick={() => onStart(exercise.id)}
              >
                Start exercise <ArrowUpRight size={16} />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="clinical-note">
        <ShieldCheck size={19} />
        <span>
          Exercise guidance is general and must be adjusted by a qualified
          clinician to each person's condition and comfort.
        </span>
      </div>
    </div>
  )
}

function LivePage({
  latest,
  active,
  recording,
  setRecording,
  started,
  setStarted,
  reps,
  setReps,
  save,
}: {
  latest: Reading | null
  active: Exercise
  recording: boolean
  setRecording: (value: boolean) => void
  started: number | null
  setStarted: (value: number | null) => void
  reps: number
  setReps: (value: number) => void
  save: () => void
}) {
  const [elapsed, setElapsed] = useState(0)

  useEffect(() => {
    if (!recording || !started) return

    const interval = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - started) / 1000))
    }, 500)

    return () => window.clearInterval(interval)
  }, [recording, started])

  const connected =
    !!latest &&
    Date.now() - new Date(latest.received_at).getTime() < 10000

  return (
    <div className="content">
      <div className="live-top">
        <div>
          <span className="eyebrow">SENSOR INTELLIGENCE</span>
          <h1>Live Monitoring</h1>
          <p className="muted">
            Observe movement as your device streams real sensor data.
          </p>
        </div>

        <span className={`connection ${connected ? 'online' : ''}`}>
          {connected ? <Wifi size={14} /> : <WifiOff size={14} />}
          {connected ? 'Device connected' : 'Waiting for hardware'}
        </span>
      </div>

      <div className="live-layout">
        <section className="live-visual">
          <div className="live-visual-head">
            <span>LIVE MOVEMENT VIEW</span>
            <span className="device-chip">ESP32 · MPU6050</span>
          </div>

          <div className="hand-visual">
            <div className="rings" />

            <img
              src="/images/reference-hand-monitor.jpg"
              alt="Anatomical hand movement visualization"
            />

            <div className="hand-caption">
              {connected
                ? 'Sensor stream active'
                : 'Connect your sensor to begin'}
            </div>
          </div>

          <div className="live-footer">
            <span className={`pulse ${connected ? '' : 'off'}`} />
            {connected
              ? 'Receiving device packets'
              : 'No live readings received'}
          </div>
        </section>

        <section className="live-data">
          <div className="metric-grid">
            <Metric
              label="Finger flexion"
              value={connected ? `${latest.flex_angle.toFixed(1)}°` : '—'}
              icon={<Hand />}
            />

            <Metric
              label="Wrist angle"
              value={connected ? `${latest.wrist_angle.toFixed(1)}°` : '—'}
              icon={<RotateCw />}
            />

            <Metric
              label="Repetitions"
              value={connected ? String(reps) : '—'}
              icon={<Activity />}
            />

            <Metric
              label="Movement quality"
              value={connected ? `${latest.quality.toFixed(0)}%` : '—'}
              icon={<Waves />}
            />
          </div>

          <div className="panel target-panel">
            <div className="panel-head">
              <div>
                <span className="eyebrow">ACTIVE PROTOCOL</span>
                <h3>{active.name}</h3>
              </div>

              <span className="tag">
                Target {active.target_rom}°
              </span>
            </div>

            <div className="target-bar">
              <div
                style={{
                  width: connected
                    ? `${Math.min(
                        100,
                        ((latest.flex_angle || 0) / active.target_rom) * 100
                      )}%`
                    : '0%',
                }}
              />
            </div>

            <div className="target-ends">
              <span>0°</span>
              <b>
                Current{' '}
                {connected ? `${latest.flex_angle.toFixed(1)}°` : '—'}
              </b>
              <span>{active.target_rom}°</span>
            </div>

            <p className="muted small">
              ROM progress is an estimate from calibrated sensor readings,
              not a clinical measurement.
            </p>
          </div>

          <div className="panel session-control">
            <div>
              <span className="eyebrow">SESSION CONTROLS</span>

              <div className="timer">
                {String(Math.floor(elapsed / 60)).padStart(2, '0')}:
                {String(elapsed % 60).padStart(2, '0')}
              </div>

              <span className="muted small">
                {recording
                  ? 'Session in progress'
                  : 'Ready when you are'}
              </span>
            </div>

            <div className="control-buttons">
              {!recording ? (
                <button
                  className="primary"
                  onClick={() => {
                    setStarted(Date.now())
                    setElapsed(0)
                    setReps(0)
                    setRecording(true)
                  }}
                >
                  <Play size={16} /> Start
                </button>
              ) : (
                <>
                  <button
                    className="secondary"
                    onClick={() => setRecording(false)}
                  >
                    <Pause size={16} /> Pause
                  </button>

                  <button className="primary" onClick={save}>
                    <Square size={14} /> Finish & save
                  </button>
                </>
              )}
            </div>
          </div>
        </section>
      </div>

      <div className="clinical-note">
        <ShieldCheck size={19} />
        <span>
          Stop if you experience pain, dizziness or unusual discomfort.
          Follow your clinician's prescribed range and repetitions.
        </span>
      </div>
    </div>
  )
}

function Metric({
  label,
  value,
  icon,
}: {
  label: string
  value: string
  icon: React.ReactNode
}) {
  return (
    <div className="metric-card">
      <div className="metric-head">
        {icon}
        <span>{label}</span>
      </div>
      <b>{value}</b>
    </div>
  )
}

function HistoryPage({
  sessions,
  download,
}: {
  sessions: Session[]
  download: (id: number) => void
}) {
  return (
    <div className="content">
      <div className="page-heading">
        <span className="eyebrow">YOUR JOURNEY</span>
        <h1>Session History</h1>
        <p className="muted">
          Review your recorded rehabilitation activity over time.
        </p>
      </div>

      <div className="panel table-panel">
        <SessionTable sessions={sessions} download={download} />
      </div>
    </div>
  )
}

function SessionTable({
  sessions,
  download,
}: {
  sessions: Session[]
  download?: (id: number) => void
}) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Exercise</th>
            <th>Duration</th>
            <th>Repetitions</th>
            <th>Quality</th>
            <th>Report</th>
          </tr>
        </thead>

        <tbody>
          {sessions.length > 0 ? (
            sessions.map((session) => (
              <tr key={session.id}>
                <td>
                  {new Date(session.created_at).toLocaleDateString()}
                </td>
                <td>
                  <b>{session.exercise_name}</b>
                </td>
                <td>
                  {Math.floor(session.duration_seconds / 60)}m{' '}
                  {session.duration_seconds % 60}s
                </td>
                <td>{session.reps}</td>
                <td>
                  <span className="quality">
                    {session.average_quality}%
                  </span>
                </td>
                <td>
                  {download && (
                    <button
                      className="download-btn"
                      onClick={() => download(session.id)}
                    >
                      <Download size={14} /> PDF
                    </button>
                  )}
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={6}>
                <div className="empty-state">
                  <ClipboardList size={28} />
                  <b>No sessions recorded yet</b>
                  <span>Saved sessions will appear here.</span>
                </div>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

function ReportsPage({
  sessions,
  download,
}: {
  sessions: Session[]
  download: (id: number) => void
}) {
  return (
    <div className="content">
      <div className="page-heading">
        <span className="eyebrow">CLINICAL SUMMARY</span>
        <h1>Reports</h1>
        <p className="muted">
          Download a PDF record for each completed session.
        </p>
      </div>

      <div className="report-grid">
        <div className="report-intro">
          <FileText size={30} />
          <h3>Session reports</h3>
          <p>
            Each report includes exercise details, duration, repetitions,
            estimated movement quality and maximum recorded ROM.
          </p>
          <b>{sessions.length} reports available</b>
        </div>

        <div className="panel">
          <SessionTable sessions={sessions} download={download} />
        </div>
      </div>
    </div>
  )
}

function DoctorDashboard({ api }: { api: ApiFunction }) {
  const [patients, setPatients] = useState<any[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    api('/api/doctor/patients')
      .then((response) => response.json())
      .then((data) => {
        setPatients(Array.isArray(data) ? data : [])
      })
      .catch((requestError) => {
        setError((requestError as Error).message)
      })
  }, [])

  const totalSessions = patients.reduce(
    (total, patient) => total + (Number(patient.sessions) || 0),
    0
  )

  return (
    <div className="content">
      <div className="page-heading">
        <span className="eyebrow">CLINICIAN WORKSPACE</span>
        <h1>Doctor Dashboard</h1>
        <p className="muted">
          A simple overview of registered patient accounts and recorded
          activity.
        </p>
      </div>

      {error && <div className="error">{error}</div>}

      <div className="stat-grid">
        <Stat
          icon={<UserRound />}
          label="Registered patients"
          value={String(patients.length)}
          note="Registered patient accounts"
        />

        <Stat
          icon={<ClipboardList />}
          label="Recorded sessions"
          value={String(totalSessions)}
          note="Across listed patients"
        />

        <Stat
          icon={<ShieldCheck />}
          label="Workspace"
          value="Clinician"
          note="Clinician workspace"
        />
      </div>

      <div className="panel table-panel">
        <div className="panel-head">
          <div>
            <span className="eyebrow">PATIENT DIRECTORY</span>
            <h3>Registered patients</h3>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Patient</th>
                <th>Email</th>
                <th>Patient reference</th>
                <th>Sessions</th>
              </tr>
            </thead>

            <tbody>
              {patients.length > 0 ? (
                patients.map((patient) => (
                  <tr key={patient.id}>
                    <td>
                      <b>{patient.name}</b>
                    </td>
                    <td>{patient.email}</td>
                    <td>{patient.patient_code || '—'}</td>
                    <td>{patient.sessions}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4}>
                    <div className="empty-state">
                      <UserRound size={28} />
                      <b>No patient accounts found</b>
                      <span>
                        Patient accounts will appear here after registration.
                      </span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="clinical-note">
        <ShieldCheck size={19} />
        <span>Patient activity and session records.</span>
      </div>
    </div>
  )
}

function SettingsPage({
  user,
  api,
  refresh,
  setNotice,
}: {
  user: User
  api: ApiFunction
  refresh: () => Promise<void>
  setNotice: (message: string) => void
}) {
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState(user.patient_code || '')

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    try {
      await api('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          phone,
          patient_code: code,
        }),
      })

      setNotice('Profile updated.')
      await refresh()
    } catch (error) {
      setNotice((error as Error).message)
    }
  }

  return (
    <div className="content">
      <div className="page-heading">
        <span className="eyebrow">PREFERENCES</span>
        <h1>Settings</h1>
        <p className="muted">Manage your profile information.</p>
      </div>

      <div className="panel settings-panel">
        <div className="settings-avatar">
          <UserRound size={26} />
        </div>

        <h3>Personal profile</h3>
        <p className="muted">Signed in as {user.email}</p>

        <form onSubmit={save}>
          <label>
            Full name
            <input value={user.name} disabled />
          </label>

          <label>
            Phone number
            <input
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="Optional"
            />
          </label>

          <label>
            Patient reference
            <input
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="Optional patient code"
            />
          </label>

          <button className="primary" type="submit">
            Save changes
          </button>
        </form>
      </div>
    </div>
  )
}

export default App
