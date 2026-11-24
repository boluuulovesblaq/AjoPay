import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAjo } from '../context/AjoContext'
import { useTheme } from '../context/ThemeContext'

interface ProfileMenuProps {
  hideBalances?: boolean
  onToggleHideBalances?: () => void
}

export default function ProfileMenu({ hideBalances, onToggleHideBalances }: ProfileMenuProps) {
  const { user, updateUserProfile, circles } = useAjo()
  const { mode, palette, toggleTheme } = useTheme()

  const [open, setOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)

  // Settings form state
  const [fullName, setFullName] = useState(user.fullName)
  const [email, setEmail] = useState(user.email)
  const [bankName, setBankName] = useState(user.bankName)
  const [accountNumber, setAccountNumber] = useState(user.accountNumber)
  const [maskDefault, setMaskDefault] = useState(user.maskBalancesByDefault)
  const [savedToast, setSavedToast] = useState(false)

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  const openSettings = () => {
    setFullName(user.fullName)
    setEmail(user.email)
    setBankName(user.bankName)
    setAccountNumber(user.accountNumber)
    setMaskDefault(user.maskBalancesByDefault)
    setSavedToast(false)
    setOpen(false)
    setSettingsOpen(true)
  }

  const handleSaveSettings = (e: FormEvent) => {
    e.preventDefault()
    if (!fullName.trim()) return
    updateUserProfile({
      fullName: fullName.trim(),
      email: email.trim(),
      bankName: bankName.trim(),
      accountNumber: accountNumber.trim(),
      maskBalancesByDefault: maskDefault,
    })
    setSavedToast(true)
    setTimeout(() => {
      setSavedToast(false)
      setSettingsOpen(false)
    }, 900)
  }

  const menuItemStyle: React.CSSProperties = {
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '0.75rem',
    padding: '0.58rem 0.7rem',
    borderRadius: '8px',
    border: 'none',
    background: 'transparent',
    color: palette.text,
    fontSize: '0.84rem',
    fontWeight: 500,
    textAlign: 'left',
    cursor: 'pointer',
    textDecoration: 'none',
  }

  return (
    <>
      <div ref={containerRef} style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
        {/* Quick Theme Pill next to Avatar */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`Switch to ${mode === 'dark' ? 'light' : 'dark'} mode`}
          title={`Switch to ${mode === 'dark' ? 'Light' : 'Dark'} Mode`}
          style={{
            background: palette.surface,
            color: palette.textMuted,
            border: `1px solid ${palette.borderStrong}`,
            borderRadius: '999px',
            padding: '0.35rem 0.75rem',
            fontSize: '0.76rem',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          {mode === 'dark' ? '☀ Light' : '☾ Dark'}
        </button>

        {/* Initials Circle */}
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-label="Open account menu"
          title={user.fullName}
          style={{
            width: '40px',
            height: '40px',
            borderRadius: '50%',
            background: palette.accent,
            color: '#000000',
            border: `2px solid ${palette.borderStrong}`,
            fontWeight: 800,
            fontSize: '0.88rem',
            letterSpacing: '0.03em',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          {user.initials}
        </button>

        {/* Rich Dropdown Menu */}
        {open && (
          <div
            style={{
              position: 'absolute',
              right: 0,
              top: 'calc(100% + 0.55rem)',
              width: '268px',
              background: palette.surface,
              border: `1px solid ${palette.borderStrong}`,
              borderRadius: '14px',
              padding: '0.65rem',
              boxShadow: palette.shadow,
              zIndex: 60,
            }}
          >
            {/* User Header */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.7rem',
                padding: '0.55rem 0.65rem 0.75rem',
                borderBottom: `1px solid ${palette.border}`,
                marginBottom: '0.4rem',
              }}
            >
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '50%',
                  background: palette.accent,
                  color: '#000000',
                  fontWeight: 800,
                  fontSize: '0.82rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {user.initials}
              </div>
              <div style={{ overflow: 'hidden' }}>
                <p style={{ margin: 0, fontSize: '0.88rem', fontWeight: 700, color: palette.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {user.fullName}
                </p>
                <p style={{ margin: '0.12rem 0 0', fontSize: '0.74rem', color: palette.textMuted, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {user.email}
                </p>
              </div>
            </div>

            {/* Payout Account Badge */}
            <div
              style={{
                background: palette.surfaceAlt,
                borderRadius: '8px',
                padding: '0.5rem 0.7rem',
                marginBottom: '0.4rem',
                fontSize: '0.75rem',
                color: palette.textMuted,
              }}
            >
              Payout Bank: <strong style={{ color: palette.text }}>{user.bankName}</strong> • {user.accountNumber}
            </div>

            {/* Menu Actions */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
              <Link to="/dashboard" onClick={() => setOpen(false)} style={menuItemStyle}>
                <span>Overview & Rooms</span>
                <span style={{ fontSize: '0.72rem', color: palette.textMuted }}>{circles.length} active</span>
              </Link>

              <button type="button" onClick={openSettings} style={menuItemStyle}>
                <span>Profile & Payout Settings</span>
                <span style={{ fontSize: '0.75rem', color: palette.accent }}>Edit</span>
              </button>

              {onToggleHideBalances && (
                <button
                  type="button"
                  onClick={() => {
                    onToggleHideBalances()
                    setOpen(false)
                  }}
                  style={menuItemStyle}
                >
                  <span>Balance Privacy</span>
                  <span style={{ fontSize: '0.72rem', fontWeight: 700, color: palette.accent }}>
                    {hideBalances ? 'Hidden' : 'Visible'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={toggleTheme}
                style={menuItemStyle}
              >
                <span>Appearance</span>
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    padding: '0.15rem 0.5rem',
                    borderRadius: '999px',
                    background: palette.surfaceAlt,
                    color: palette.text,
                  }}
                >
                  {mode === 'dark' ? 'Dark Mode' : 'Light Mode'}
                </span>
              </button>
            </div>

            <div style={{ borderTop: `1px solid ${palette.border}`, marginTop: '0.45rem', paddingTop: '0.4rem' }}>
              <Link
                to="/auth"
                onClick={() => setOpen(false)}
                style={{
                  ...menuItemStyle,
                  color: palette.danger,
                  fontWeight: 700,
                }}
              >
                <span>Sign Out</span>
                <span>→</span>
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* PROFILE & PAYOUT SETTINGS MODAL */}
      {settingsOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: palette.overlay,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            zIndex: 80,
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '440px',
              background: palette.surface,
              border: `1px solid ${palette.borderStrong}`,
              borderRadius: '16px',
              padding: '1.5rem',
              color: palette.text,
              boxShadow: palette.shadow,
            }}
          >
            <h2 style={{ margin: '0 0 0.3rem', fontSize: '1.2rem' }}>Account & Payout Settings</h2>
            <p style={{ margin: '0 0 1.15rem', color: palette.textMuted, fontSize: '0.84rem' }}>
              Manage your identity, privacy preference, and settlement bank details.
            </p>

            <form onSubmit={handleSaveSettings} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', color: palette.textMuted, marginBottom: '0.3rem' }}>
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '0.68rem',
                    borderRadius: '10px',
                    border: `1px solid ${palette.borderStrong}`,
                    background: palette.bg,
                    color: palette.text,
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', color: palette.textMuted, marginBottom: '0.3rem' }}>
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '0.68rem',
                    borderRadius: '10px',
                    border: `1px solid ${palette.borderStrong}`,
                    background: palette.bg,
                    color: palette.text,
                  }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', color: palette.textMuted, marginBottom: '0.3rem' }}>
                    Settlement Bank
                  </label>
                  <select
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '0.68rem',
                      borderRadius: '10px',
                      border: `1px solid ${palette.borderStrong}`,
                      background: palette.bg,
                      color: palette.text,
                    }}
                  >
                    <option value="GTBank">GTBank</option>
                    <option value="Access Bank">Access Bank</option>
                    <option value="Zenith Bank">Zenith Bank</option>
                    <option value="UBA">UBA</option>
                    <option value="Kuda Microfinance">Kuda</option>
                    <option value="OPay">OPay</option>
                    <option value="Moniepoint">Moniepoint</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', color: palette.textMuted, marginBottom: '0.3rem' }}>
                    Account Number
                  </label>
                  <input
                    type="text"
                    maxLength={10}
                    pattern="\d{10}"
                    required
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ''))}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '0.68rem',
                      borderRadius: '10px',
                      border: `1px solid ${palette.borderStrong}`,
                      background: palette.bg,
                      color: palette.text,
                    }}
                  />
                </div>
              </div>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '0.65rem 0.8rem',
                  borderRadius: '10px',
                  background: palette.surfaceAlt,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                }}
              >
                <span>Hide balances by default on open</span>
                <input
                  type="checkbox"
                  checked={maskDefault}
                  onChange={(e) => setMaskDefault(e.target.checked)}
                  style={{ accentColor: palette.accent, width: '16px', height: '16px' }}
                />
              </label>

              {savedToast && (
                <p style={{ margin: 0, fontSize: '0.82rem', color: palette.positive, fontWeight: 600 }}>
                  Settings saved ✓
                </p>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem', marginTop: '0.25rem' }}>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  style={{
                    background: 'transparent',
                    color: palette.textMuted,
                    border: `1px solid ${palette.borderStrong}`,
                    borderRadius: '8px',
                    padding: '0.6rem 1rem',
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{
                    background: palette.accent,
                    color: '#000000',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '0.6rem 1.2rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}