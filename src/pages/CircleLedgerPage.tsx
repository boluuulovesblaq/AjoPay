import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import ProfileMenu from '../components/ProfileMenu'
import { useAjo } from '../context/AjoContext'
import { useTheme } from '../context/ThemeContext'
import type { Kobo } from '../types/ajo'
import { exportRoomLedgerCsv } from '../utils/exportLedger'
import { addKobo, formatNaira, toKobo } from '../utils/money'

function formatCountdown(msRemaining: number): string {
  const totalSec = Math.max(0, Math.ceil(msRemaining / 1000))
  const mins = Math.floor(totalSec / 60)
  const secs = totalSec % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export default function CircleLedgerPage() {
  const { id } = useParams<{ id: string }>()
  const {
    user,
    circles,
    ledger,
    activeTokens,
    issueInviteToken,
    logEntry,
    confirmEntry,
    toggleVisibility,
  } = useAjo()
  const { palette } = useTheme()

  const circle = circles.find((c) => c.id === id)
  const currentMembership = circle?.members.find((m) => m.id === user.id)
  const isAdmin = currentMembership?.role === 'admin'

  const [customNaira, setCustomNaira] = useState('')
  const [note, setNote] = useState('')
  const [formError, setFormError] = useState('')
  const [copiedCode, setCopiedCode] = useState<string | null>(null)
  const [exportedBanner, setExportedBanner] = useState(false)
  const [now, setNow] = useState(() => Date.now())

  const currentToken = circle
    ? activeTokens.find((t) => t.circleId === circle.id && !t.used && t.expiresAt > now)
    : undefined

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (circle && isAdmin && !currentToken) {
      issueInviteToken(circle.id)
    }
  }, [circle, isAdmin, currentToken, issueInviteToken])

  if (!circle) {
    return (
      <div style={{ minHeight: '100vh', background: palette.bg, color: palette.text, padding: '3rem 1.5rem', textAlign: 'center' }}>
        <h2>Room not found</h2>
        <Link to="/dashboard" style={{ color: palette.accent }}>
          ← Back to Overview
        </Link>
      </div>
    )
  }

  const roomTransactions = ledger.filter((tx) => tx.circleId === circle.id)

  const confirmedTotalKobo = roomTransactions.reduce<Kobo>(
    (acc, tx) => (tx.status === 'confirmed' ? addKobo(acc, tx.amountKobo) : acc),
    toKobo(0)
  )

  const pendingTotalKobo = roomTransactions.reduce<Kobo>(
    (acc, tx) => (tx.status === 'pending' ? addKobo(acc, tx.amountKobo) : acc),
    toKobo(0)
  )

  const visibleLogs =
    circle.visibility === 'public' || isAdmin
      ? roomTransactions
      : roomTransactions.filter((tx) => tx.memberId === user.id)

  const handleCopyAndRotate = () => {
    if (!currentToken || !isAdmin) return
    const codeToShare = currentToken.code
    navigator.clipboard?.writeText(codeToShare)
    setCopiedCode(codeToShare)
    issueInviteToken(circle.id)
    setTimeout(() => setCopiedCode(null), 3500)
  }

  const handleExportCsv = () => {
    exportRoomLedgerCsv(circle, visibleLogs)
    setExportedBanner(true)
    setTimeout(() => setExportedBanner(false), 3000)
  }

  const handleLogSubmit = (e: FormEvent) => {
    e.preventDefault()
    setFormError('')

    if (circle.contributionMode === 'fixed') {
      logEntry(circle.id, circle.amountKobo, note)
      setNote('')
      return
    }

    const parsed = Number(customNaira)
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setFormError('Enter a valid amount.')
      return
    }

    const enteredKobo = toKobo(parsed)
    if (enteredKobo < circle.amountKobo) {
      setFormError(`Minimum amount for this room is ${formatNaira(circle.amountKobo)}.`)
      return
    }

    logEntry(circle.id, enteredKobo, note)
    setCustomNaira('')
    setNote('')
  }

  return (
    <div style={{ minHeight: '100vh', background: palette.bg, color: palette.text, transition: 'background 0.2s ease, color 0.2s ease' }}>
      {/* Top Bar */}
      <header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '1.1rem 2rem',
          borderBottom: `1px solid ${palette.border}`,
        }}
      >
        <Link to="/dashboard" style={{ textDecoration: 'none', color: palette.textMuted, fontSize: '0.9rem', fontWeight: 600 }}>
          ← Back to Overview
        </Link>
        <ProfileMenu />
      </header>

      <main style={{ maxWidth: '1040px', margin: '0 auto', padding: '2rem 1.5rem 4rem' }}>
        {/* Room Header & Controls */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '0.4rem' }}>
              <span
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  padding: '0.22rem 0.6rem',
                  borderRadius: '6px',
                  background: 'rgba(255,107,0,0.14)',
                  color: palette.accent,
                }}
              >
                {circle.contributionMode === 'fixed'
                  ? `FIXED: ${formatNaira(circle.amountKobo)}`
                  : `MINIMUM: ${formatNaira(circle.amountKobo)}`}
              </span>
              <span
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  padding: '0.22rem 0.6rem',
                  borderRadius: '6px',
                  background: isAdmin ? palette.positiveBg : palette.surfaceAlt,
                  color: isAdmin ? palette.positive : palette.textMuted,
                }}
              >
                {isAdmin ? 'Role: Admin' : 'Role: Member'}
              </span>
              <span
                style={{
                  fontSize: '0.75rem',
                  padding: '0.22rem 0.6rem',
                  borderRadius: '6px',
                  background: palette.surfaceAlt,
                  color: palette.text,
                }}
              >
                {circle.visibility === 'public' ? 'Public Ledger' : 'Private Ledger'}
              </span>
            </div>
            <h1 style={{ fontSize: '1.8rem', fontWeight: 700, margin: 0 }}>{circle.name}</h1>
          </div>

          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleExportCsv}
              style={{
                background: palette.surface,
                color: palette.text,
                border: '1px solid rgba(255,107,0,0.5)',
                borderRadius: '8px',
                padding: '0.55rem 0.95rem',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {exportedBanner ? 'Downloaded CSV ✓' : 'Export Ledger (CSV)'}
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => toggleVisibility(circle.id)}
                style={{
                  background: palette.surface,
                  color: palette.textMuted,
                  border: `1px solid ${palette.borderStrong}`,
                  borderRadius: '8px',
                  padding: '0.55rem 0.95rem',
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                }}
              >
                Switch to {circle.visibility === 'public' ? 'Private' : 'Public'} Logs
              </button>
            )}
          </div>
        </div>

        {/* Single-Use Time-Limited Invite Pass (Admin-only) */}
        {isAdmin && (
          <section
            style={{
              background: palette.surface,
              border: `1px solid ${palette.border}`,
              borderRadius: '14px',
              padding: '1.1rem 1.35rem',
              marginBottom: '1.75rem',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '1rem',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                <span style={{ fontSize: '0.78rem', color: palette.textMuted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  One-Time Invite Pass
                </span>
                {currentToken && (
                  <span
                    style={{
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      color: palette.accent,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    Expires in {formatCountdown(currentToken.expiresAt - now)}
                  </span>
                )}
              </div>
              <p style={{ margin: '0.3rem 0 0', fontSize: '0.82rem', color: palette.textMuted }}>
                Single-use only. Copying rotates the code automatically so each person gets their own pass.
              </p>
              {copiedCode && (
                <p style={{ margin: '0.35rem 0 0', fontSize: '0.8rem', color: palette.positive, fontWeight: 600 }}>
                  Copied {copiedCode} — rotated to a new code for the next invitee.
                </p>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <code
                style={{
                  background: palette.bg,
                  border: '1px solid rgba(255,107,0,0.45)',
                  borderRadius: '8px',
                  padding: '0.5rem 0.85rem',
                  fontSize: '0.95rem',
                  fontWeight: 800,
                  letterSpacing: '0.06em',
                  color: palette.text,
                }}
              >
                {currentToken?.code ?? 'Generating...'}
              </code>
              <button
                type="button"
                onClick={handleCopyAndRotate}
                style={{
                  background: palette.accent,
                  color: '#000000',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '0.55rem 0.95rem',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Copy & Rotate
              </button>
            </div>
          </section>
        )}

        {/* Room Pool Totals: Confirmed vs Pending */}
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
          <div style={{ background: palette.surface, border: '1px solid rgba(52, 211, 153, 0.35)', borderRadius: '14px', padding: '1.25rem' }}>
            <span style={{ color: palette.textMuted, fontSize: '0.82rem' }}>Confirmed Room Balance</span>
            <p style={{ fontSize: '1.75rem', fontWeight: 800, color: palette.positive, margin: '0.35rem 0 0', fontVariantNumeric: 'tabular-nums' }}>
              {formatNaira(confirmedTotalKobo)}
            </p>
          </div>

          <div style={{ background: palette.surface, border: '1px solid rgba(251, 191, 36, 0.35)', borderRadius: '14px', padding: '1.25rem' }}>
            <span style={{ color: palette.textMuted, fontSize: '0.82rem' }}>Pending Verification</span>
            <p style={{ fontSize: '1.75rem', fontWeight: 800, color: palette.warning, margin: '0.35rem 0 0', fontVariantNumeric: 'tabular-nums' }}>
              {formatNaira(pendingTotalKobo)}
            </p>
          </div>
        </section>

        {/* Log Contribution Box */}
        <section
          style={{
            background: palette.surface,
            border: `1px solid ${palette.border}`,
            borderRadius: '14px',
            padding: '1.35rem',
            marginBottom: '2rem',
          }}
        >
          <h2 style={{ fontSize: '1.05rem', fontWeight: 600, margin: '0 0 0.85rem' }}>
            Log Payment (Enters as Pending)
          </h2>
          <form onSubmit={handleLogSubmit} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'flex-end' }}>
            {circle.contributionMode === 'fixed' ? (
              <div style={{ minWidth: '180px' }}>
                <label style={{ display: 'block', fontSize: '0.78rem', color: palette.textMuted, marginBottom: '0.3rem' }}>
                  Fixed Amount
                </label>
                <div
                  style={{
                    padding: '0.68rem 0.9rem',
                    borderRadius: '8px',
                    background: palette.surfaceAlt,
                    border: `1px solid ${palette.border}`,
                    fontWeight: 700,
                    color: palette.accent,
                  }}
                >
                  {formatNaira(circle.amountKobo)}
                </div>
              </div>
            ) : (
              <div style={{ minWidth: '200px' }}>
                <label style={{ display: 'block', fontSize: '0.78rem', color: palette.textMuted, marginBottom: '0.3rem' }}>
                  Amount (Min {formatNaira(circle.amountKobo)})
                </label>
                <input
                  type="number"
                  min={circle.amountKobo / 100}
                  step="100"
                  required
                  placeholder={`>= ${circle.amountKobo / 100}`}
                  value={customNaira}
                  onChange={(e) => setCustomNaira(e.target.value)}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '0.68rem 0.85rem',
                    borderRadius: '8px',
                    border: `1px solid ${palette.borderStrong}`,
                    background: palette.bg,
                    color: palette.text,
                  }}
                />
              </div>
            )}

            <div style={{ flex: 1, minWidth: '220px' }}>
              <label style={{ display: 'block', fontSize: '0.78rem', color: palette.textMuted, marginBottom: '0.3rem' }}>
                Transfer Ref / Note (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. OPay transfer ref #4012"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '0.68rem 0.85rem',
                  borderRadius: '8px',
                  border: `1px solid ${palette.borderStrong}`,
                  background: palette.bg,
                  color: palette.text,
                }}
              />
            </div>

            <button
              type="submit"
              style={{
                background: palette.accent,
                color: '#000000',
                border: 'none',
                borderRadius: '8px',
                padding: '0.72rem 1.25rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Submit Entry
            </button>
          </form>
          {formError && <p style={{ color: palette.danger, fontSize: '0.82rem', margin: '0.6rem 0 0' }}>{formError}</p>}
        </section>

        {/* Room Ledger Logs */}
        <section>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
            <h2 style={{ fontSize: '1.15rem', fontWeight: 600, margin: 0 }}>Room Logs</h2>
            {circle.visibility === 'private' && !isAdmin && (
              <span style={{ fontSize: '0.8rem', color: palette.textMuted }}>
                Private mode: showing only your personal logs
              </span>
            )}
          </div>

          <div style={{ background: palette.surface, border: `1px solid ${palette.border}`, borderRadius: '14px', overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
              <thead>
                <tr style={{ borderBottom: `1px solid ${palette.border}`, color: palette.textMuted }}>
                  <th style={{ padding: '0.85rem 1.1rem' }}>Member</th>
                  <th style={{ padding: '0.85rem 1.1rem' }}>Note</th>
                  <th style={{ padding: '0.85rem 1.1rem' }}>Date</th>
                  <th style={{ padding: '0.85rem 1.1rem' }}>State</th>
                  <th style={{ padding: '0.85rem 1.1rem', textAlign: 'right' }}>Amount</th>
                  <th style={{ padding: '0.85rem 1.1rem', textAlign: 'right' }}>Verification</th>
                </tr>
              </thead>
              <tbody>
                {visibleLogs.map((tx) => {
                  const isConfirmed = tx.status === 'confirmed'
                  const isOwnEntry = tx.memberId === user.id
                  const canVerify = isAdmin && !isOwnEntry

                  return (
                    <tr key={tx.id} style={{ borderBottom: `1px solid ${palette.border}` }}>
                      <td style={{ padding: '0.85rem 1.1rem', fontWeight: 600 }}>
                        {tx.memberName}
                        {isOwnEntry && (
                          <span style={{ marginLeft: '0.45rem', fontSize: '0.72rem', color: palette.textMuted }}>
                            (You)
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '0.85rem 1.1rem', color: palette.textMuted }}>{tx.note || '—'}</td>
                      <td style={{ padding: '0.85rem 1.1rem', color: palette.textMuted }}>{tx.date}</td>
                      <td style={{ padding: '0.85rem 1.1rem' }}>
                        <span
                          style={{
                            padding: '0.2rem 0.55rem',
                            borderRadius: '6px',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            background: isConfirmed ? palette.positiveBg : palette.warningBg,
                            color: isConfirmed ? palette.positive : palette.warning,
                          }}
                        >
                          {isConfirmed ? 'Confirmed' : 'Pending'}
                        </span>
                      </td>
                      <td style={{ padding: '0.85rem 1.1rem', textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                        {formatNaira(tx.amountKobo)}
                      </td>
                      <td style={{ padding: '0.85rem 1.1rem', textAlign: 'right' }}>
                        {isConfirmed ? (
                          <span style={{ color: palette.textSubtle, fontSize: '0.78rem' }}>Verified</span>
                        ) : canVerify ? (
                          <button
                            type="button"
                            onClick={() => confirmEntry(tx.id)}
                            style={{
                              background: palette.positiveBg,
                              color: palette.positive,
                              border: `1px solid ${palette.positive}`,
                              borderRadius: '6px',
                              padding: '0.3rem 0.65rem',
                              fontSize: '0.76rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            Confirm
                          </button>
                        ) : (
                          <span style={{ color: palette.textMuted, fontSize: '0.76rem' }}>
                            {isOwnEntry ? 'Awaiting Peer/Admin' : 'Awaiting Admin'}
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  )
}