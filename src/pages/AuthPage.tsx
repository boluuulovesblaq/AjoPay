import { useState, type ChangeEvent, type FormEvent, type CSSProperties } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useWindowWidth } from '../hooks/useWindowWidth'
import type { LoginPayload, RegisterPayload } from '../types/ajo'

type AuthTab = 'login' | 'register'
type FormErrors = Partial<Record<keyof RegisterPayload, string>>

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20H24v8h11.3C33.6 33.1 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34.1 6.5 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20c11 0 19.7-8 19.7-20 0-1.3-.1-2.7-.1-4z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.5 15.1 18.9 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34.1 6.5 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-1.9 13.5-5l-6.2-5.2C29.4 35.6 26.8 36 24 36c-5.2 0-9.6-2.9-11.3-7.1l-6.5 5C9.5 39.6 16.3 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20H24v8h11.3c-.9 2.4-2.5 4.4-4.6 5.8l6.2 5.2C40.8 35.4 44 30.1 44 24c0-1.3-.1-2.7-.4-4z" />
    </svg>
  )
}

function AuthPage() {
  const width = useWindowWidth()
  const isMobile = width < 768
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const initialTab: AuthTab = searchParams.get('tab') === 'register' ? 'register' : 'login'
  const [activeTab, setActiveTab] = useState<AuthTab>(initialTab)
  const [loginData, setLoginData] = useState<LoginPayload>({ email: '', password: '' })
  const [registerData, setRegisterData] = useState<RegisterPayload>({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
  })
  const [errors, setErrors] = useState<FormErrors>({})

  function handleLoginChange(e: ChangeEvent<HTMLInputElement>) {
    const { name, value } = e.target
    setLoginData(prev => ({ ...prev, [name]: value }))
  }

  function handleRegisterChange(e: ChangeEvent<HTMLInputElement>) {
    const { name, value } = e.target
    setRegisterData(prev => ({ ...prev, [name]: value }))
  }

  function validateLogin(): FormErrors {
    const newErrors: FormErrors = {}
    if (!loginData.email.trim()) {
      newErrors.email = 'Email is required'
    } else if (!EMAIL_REGEX.test(loginData.email)) {
      newErrors.email = 'Enter a valid email address'
    }
    if (!loginData.password) {
      newErrors.password = 'Password is required'
    }
    return newErrors
  }

  function validateRegister(): FormErrors {
    const newErrors: FormErrors = {}
    if (!registerData.fullName.trim()) {
      newErrors.fullName = 'Full name is required'
    }
    if (!registerData.email.trim()) {
      newErrors.email = 'Email is required'
    } else if (!EMAIL_REGEX.test(registerData.email)) {
      newErrors.email = 'Enter a valid email address'
    }
    if (registerData.password.length < 8) {
      newErrors.password = 'Password must be at least 8 characters'
    }
    if (registerData.password !== registerData.confirmPassword) {
      newErrors.confirmPassword = 'Passwords do not match'
    }
    return newErrors
  }

  function handleLoginSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const newErrors = validateLogin()
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors)
      return
    }
    setErrors({})
    console.log('Login submitted:', loginData)
  }

  function handleRegisterSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const newErrors = validateRegister()
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors)
      return
    }
    setErrors({})
    console.log('Register submitted:', registerData)
  }

  const labelStyle: CSSProperties = {
    display: 'block',
    fontSize: '0.8rem',
    fontWeight: 600,
    color: 'var(--muted)',
    marginBottom: '0.4rem',
  }

  const errorStyle: CSSProperties = {
    fontSize: '0.75rem',
    color: 'var(--danger)',
    marginTop: '0.3rem',
    display: 'block',
  }

  return (
    <div style={{
      minHeight: '100vh',
      background: 'var(--charcoal)',
      backgroundImage: `
        radial-gradient(ellipse 70% 60% at 50% 50%, rgba(245,158,11,0.09) 0%, transparent 70%),
        radial-gradient(ellipse 40% 40% at 20% 80%, rgba(234,88,12,0.06) 0%, transparent 60%)
      `,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '2rem 6%'
    }}>
      <div style={{
        background: 'rgba(41,37,36,0.85)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        border: '1px solid rgba(245,158,11,0.15)',
        borderRadius: '24px',
        padding: isMobile ? '2rem 1.5rem' : '2.5rem 3rem',
        width: '100%',
        maxWidth: '460px',
        boxShadow: `
          0 32px 80px rgba(0,0,0,0.6),
          0 8px 32px rgba(0,0,0,0.4),
          0 0 0 1px rgba(245,158,11,0.05),
          0 0 80px rgba(245,158,11,0.06)
        `
      }}>
        <div style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
          <button
            type="button"
            onClick={() => navigate('/')}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              fontFamily: 'var(--font-display)',
              fontWeight: 800, fontSize: '1.35rem',
              color: 'var(--amber)', letterSpacing: '-0.02em'
            }}
          >
            Ajo<span style={{ color: 'var(--white)' }}>Pay</span>
          </button>
        </div>

        {/* SLIDING TAB SWITCHER */}
        <div style={{
          position: 'relative',
          display: 'flex',
          background: 'rgba(0,0,0,0.3)',
          borderRadius: '10px',
          padding: '4px',
          marginBottom: '2rem',
          border: '1px solid rgba(255,255,255,0.06)'
        }}>
          <div style={{
            position: 'absolute',
            top: '4px', bottom: '4px',
            left: activeTab === 'login' ? '4px' : 'calc(50% + 2px)',
            width: 'calc(50% - 6px)',
            background: 'rgba(245,158,11,0.25)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            borderRadius: '7px',
            border: '1px solid rgba(245,158,11,0.4)',
            boxShadow: '0 2px 12px rgba(245,158,11,0.2), inset 0 1px 0 rgba(255,255,255,0.1)',
            transition: 'left 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
          }} />

          <button
            type="button"
            onClick={() => { setActiveTab('login'); setErrors({}) }}
            style={{
              flex: 1, position: 'relative', zIndex: 1,
              background: 'none', border: 'none',
              fontFamily: 'var(--font-body)',
              fontSize: '0.9rem', fontWeight: 600,
              color: activeTab === 'login' ? 'var(--amber)' : 'var(--muted)',
              padding: '0.625rem',
              cursor: 'pointer',
              transition: 'color 0.3s ease'
            }}
          >
            Login
          </button>

          <button
            type="button"
            onClick={() => { setActiveTab('register'); setErrors({}) }}
            style={{
              flex: 1, position: 'relative', zIndex: 1,
              background: 'none', border: 'none',
              fontFamily: 'var(--font-body)',
              fontSize: '0.9rem', fontWeight: 600,
              color: activeTab === 'register' ? 'var(--amber)' : 'var(--muted)',
              padding: '0.625rem',
              cursor: 'pointer',
              transition: 'color 0.3s ease'
            }}
          >
            Register
          </button>
        </div>

        {/* LOGIN FORM */}
        {activeTab === 'login' && (
          <form onSubmit={handleLoginSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <label htmlFor="login-email" style={labelStyle}>Email</label>
              <input
                id="login-email"
                type="email"
                name="email"
                value={loginData.email}
                onChange={handleLoginChange}
                placeholder="you@example.com"
                className={`ajopay-input${errors.email ? ' has-error' : ''}`}
              />
              {errors.email && <span style={errorStyle}>{errors.email}</span>}
            </div>

            <div>
              <label htmlFor="login-password" style={labelStyle}>Password</label>
              <input
                id="login-password"
                type="password"
                name="password"
                value={loginData.password}
                onChange={handleLoginChange}
                placeholder="••••••••"
                className={`ajopay-input${errors.password ? ' has-error' : ''}`}
              />
              {errors.password && <span style={errorStyle}>{errors.password}</span>}
            </div>

            <button
              type="submit"
              style={{
                width: '100%', padding: '0.875rem',
                background: 'var(--amber)', border: 'none',
                borderRadius: '10px', color: 'var(--charcoal)',
                fontFamily: 'var(--font-body)', fontSize: '1rem',
                fontWeight: 700, cursor: 'pointer', marginTop: '0.5rem'
              }}
            >
              Login →
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', margin: '0.25rem 0' }}>
              <div style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.08)' }} />
              <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>or</span>
              <div style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.08)' }} />
            </div>

            <button
              type="button"
              onClick={() => console.log('Google OAuth — coming in backend phase')}
              style={{
                width: '100%', padding: '0.875rem',
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: '10px', color: 'var(--white)',
                fontFamily: 'var(--font-body)', fontSize: '0.9rem',
                fontWeight: 500, cursor: 'pointer',
                display: 'flex', alignItems: 'center',
                justifyContent: 'center', gap: '0.75rem'
              }}
            >
              <GoogleIcon />
              Continue with Google
            </button>
          </form>
        )}

        {/* REGISTER FORM */}
        {activeTab === 'register' && (
          <form onSubmit={handleRegisterSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <label htmlFor="reg-fullname" style={labelStyle}>Full Name</label>
              <input
                id="reg-fullname"
                type="text"
                name="fullName"
                value={registerData.fullName}
                onChange={handleRegisterChange}
                placeholder="Tunde Balogun"
                className={`ajopay-input${errors.fullName ? ' has-error' : ''}`}
              />
              {errors.fullName && <span style={errorStyle}>{errors.fullName}</span>}
            </div>

            <div>
              <label htmlFor="reg-email" style={labelStyle}>Email</label>
              <input
                id="reg-email"
                type="email"
                name="email"
                value={registerData.email}
                onChange={handleRegisterChange}
                placeholder="you@example.com"
                className={`ajopay-input${errors.email ? ' has-error' : ''}`}
              />
              {errors.email && <span style={errorStyle}>{errors.email}</span>}
            </div>

            <div>
              <label htmlFor="reg-password" style={labelStyle}>Password</label>
              <input
                id="reg-password"
                type="password"
                name="password"
                value={registerData.password}
                onChange={handleRegisterChange}
                placeholder="Min. 8 characters"
                className={`ajopay-input${errors.password ? ' has-error' : ''}`}
              />
              {errors.password && <span style={errorStyle}>{errors.password}</span>}
            </div>

            <div>
              <label htmlFor="reg-confirm" style={labelStyle}>Confirm Password</label>
              <input
                id="reg-confirm"
                type="password"
                name="confirmPassword"
                value={registerData.confirmPassword}
                onChange={handleRegisterChange}
                placeholder="••••••••"
                className={`ajopay-input${errors.confirmPassword ? ' has-error' : ''}`}
              />
              {errors.confirmPassword && <span style={errorStyle}>{errors.confirmPassword}</span>}
            </div>

            <button
              type="submit"
              style={{
                width: '100%', padding: '0.875rem',
                background: 'var(--amber)', border: 'none',
                borderRadius: '10px', color: 'var(--charcoal)',
                fontFamily: 'var(--font-body)', fontSize: '1rem',
                fontWeight: 700, cursor: 'pointer', marginTop: '0.5rem'
              }}
            >
              Create Account →
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', margin: '0.25rem 0' }}>
              <div style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.08)' }} />
              <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>or</span>
              <div style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.08)' }} />
            </div>

            <button
              type="button"
              onClick={() => console.log('Google OAuth — coming in backend phase')}
              style={{
                width: '100%', padding: '0.875rem',
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: '10px', color: 'var(--white)',
                fontFamily: 'var(--font-body)', fontSize: '0.9rem',
                fontWeight: 500, cursor: 'pointer',
                display: 'flex', alignItems: 'center',
                justifyContent: 'center', gap: '0.75rem'
              }}
            >
              <GoogleIcon />
              Continue with Google
            </button>
          </form>
        )}
      </div>
    </div>
  )
}

export default AuthPage