import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import ProfileMenu from '../components/ProfileMenu'
import { useAjo } from '../context/AjoContext'
import { useTheme } from '../context/ThemeContext'
import type { ContributionMode, CycleFrequency, Kobo, LedgerVisibility } from '../types/ajo'
import { addKobo, formatNaira, toKobo } from '../utils/money'

export default function DashboardPage() {
  const { user, circles, ledger, activeTokens, joinRoom, createRoom } = useAjo()
  const { palette } = useTheme()
  const navigate = useNavigate()

  const [hideBalances, setHideBalances] = useState(user.maskBalancesByDefault)
  const [modal, setModal] = useState<'none' | 'join' | 'create'>('none')
  const [roomCode, setRoomCode] = useState('')
  const [joinError, setJoinError] = useState('')

  // Create form fields
  const [name, setName] = useState('')
  const [contributionMode, setContributionMode] = useState<ContributionMode>('fixed')
  const [amountNaira, setAmountNaira] = useState('50000')
  const [visibility, setVisibility] = useState<LedgerVisibility>('public')
  const [frequency, setFrequency] = useState<CycleFrequency>('monthly')
  const [totalCycles, setTotalCycles] = useState('5')

  const firstName = user.fullName.split(' ')[0]
  const sampleUnusedToken = activeTokens.find((t) => !t.used && t.expiresAt > Date.now())

  const myTransactions = ledger.filter((tx) => tx.memberId === user.id)

  const savedWithOthersKobo = myTransactions.reduce<Kobo>(
    (acc, tx) => (tx.type === 'contribution' && tx.status === 'confirmed' ? addKobo(acc, tx.amountKobo) : acc),
    toKobo(0)
  )

  const savedWithYouKobo = myTransactions.reduce<Kobo>(
    (acc, tx) => (tx.type === 'payout' && tx.status === 'confirmed' ? addKobo(acc, tx.amountKobo) : acc),
    toKobo(0)
  )

  // True Net Position: confirmed inflows minus confirmed outflows
  const netPositionRaw = savedWithYouKobo - savedWithOthersKobo
  const netPositionKobo = toKobo(Math.abs(netPositionRaw) / 100)
  const netPrefix = netPositionRaw > 0 ? '+' : netPositionRaw < 0 ? '-' : ''

  // Nearest upcoming room obligation and expected pot payout
  const nextDueCircle = [...circles].sort((a, b) => a.nextDueDays - b.nextDueDays)[0]
  const expectedPayoutKobo = nextDueCircle
    ? toKobo((nextDueCircle.amountKobo / 100) * nextDueCircle.totalCycles)
    : toKobo(0)

  const maskValue = (formatted: string) => (hideBalances ? '₦••••••' : formatted)

  const handleJoinSubmit = (e: FormEvent) => {
    e.preventDefault()
    const res = joinRoom(roomCode)
    if (!res.ok) {
      setJoinError(res.error || 'Could not join room.')
      return
    }
    setRoomCode('')
    setModal('none')
    if (res.circleId) navigate(`/circles/${res.circleId}`)
  }

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault()
    const parsed = Number(amountNaira)
    if (!name.trim() || !Number.isFinite(parsed) || parsed <= 0) return

    const created = createRoom({
      name,
      contributionMode,
      amountNaira: parsed,
      visibility,
      frequency,
      totalCycles: Math.max(2, Number(totalCycles) || 5),
    })

    setName('')
    setModal('none')
    navigate(`/circles/${created.id}`)
  }

  return (
    <div style={{ minHeight: '100vh', background: palette.bg, color: palette.text, transition: 'background 0.2s ease, color 0.2s ease' }}>
      {/* Header */}
      <header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '1.1rem 2rem',
          borderBottom: `1px solid ${palette.border}`,
        }}
      >
        <Link to="/" style={{ textDecoration: 'none', color: palette.text, fontWeight: 800, fontSize: '1.25rem' }}>
          Ajo<span style={{ color: palette.accent }}>Pay</span>
        </Link>

        <ProfileMenu
          hideBalances={hideBalances}
          onToggleHideBalances={() => setHideBalances((prev) => !prev)}
        />
      </header>

      <main style={{ maxWidth: '1040px', margin: '0 auto', padding: '2rem 1.5rem 4rem' }}>
        {/* Greeting & Room Entry Actions */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '2rem' }}>
          <div>
            <h1 style={{ fontSize: '1.8rem', fontWeight: 700, margin: 0 }}>Hi, {firstName}</h1>
            <p style={{ color: palette.textMuted, fontSize: '0.88rem', margin: '0.25rem 0 0' }}>
              Your net savings position and upcoming cycle schedule
            </p>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <button
              type="button"
              onClick={() => {
                setJoinError('')
                setModal('join')
              }}
              style={{
                background: 'transparent',
                color: palette.text,
                border: `1px solid ${palette.borderStrong}`,
                borderRadius: '10px',
                padding: '0.65rem 1.15rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Join Room
            </button>
            <button
              type="button"
              onClick={() => setModal('create')}
              style={{
                background: palette.accent,
                color: '#000000',
                border: 'none',
                borderRadius: '10px',
                padding: '0.65rem 1.2rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              + Create Room
            </button>
          </div>
        </div>

        {/* Net Position & Cycle Schedule Card */}
        <section style={{ marginBottom: '2.5rem' }}>
          <div
            style={{
              background: palette.surface,
              border: '1px solid rgba(255,107,0,0.4)',
              borderRadius: '16px',
              padding: '1.5rem',
              marginBottom: '1rem',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ color: palette.textMuted, fontSize: '0.82rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Net Position
              </span>
              <button
                type="button"
                onClick={() => setHideBalances((prev) => !prev)}
                aria-label={hideBalances ? 'Show balances' : 'Hide balances'}
                style={{
                  background: palette.surfaceAlt,
                  border: `1px solid ${palette.borderStrong}`,
                  borderRadius: '8px',
                  color: palette.text,
                  fontSize: '0.76rem',
                  fontWeight: 600,
                  padding: '0.3rem 0.7rem',
                  cursor: 'pointer',
                }}
              >
                {hideBalances ? 'Show Amount' : 'Hide Amount'}
              </button>
            </div>

            <p
              style={{
                fontSize: '2.3rem',
                fontWeight: 800,
                margin: '0.35rem 0 0',
                color: netPositionRaw >= 0 ? palette.positive : palette.text,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {hideBalances ? '₦••••••' : `${netPrefix}${formatNaira(netPositionKobo)}`}
            </p>

            {nextDueCircle && (
              <p style={{ margin: '0.65rem 0 0', fontSize: '0.88rem', color: palette.textMuted, lineHeight: 1.5 }}>
                You&apos;ve put in{' '}
                <strong style={{ color: palette.text }}>{maskValue(formatNaira(savedWithOthersKobo))}</strong>
                {' · '}you&apos;ll receive{' '}
                <strong style={{ color: palette.positive }}>{maskValue(formatNaira(expectedPayoutKobo))}</strong> on{' '}
                <strong style={{ color: palette.text }}>{nextDueCircle.nextPayoutDate}</strong>
                {' · '}next due{' '}
                <strong style={{ color: palette.accent }}>{maskValue(formatNaira(nextDueCircle.amountKobo))}</strong> in{' '}
                <strong style={{ color: palette.text }}>
                  {nextDueCircle.nextDueDays} {nextDueCircle.nextDueDays === 1 ? 'day' : 'days'}
                </strong>
              </p>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
            <div style={{ background: palette.surface, border: `1px solid ${palette.border}`, borderRadius: '14px', padding: '1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: palette.textMuted, fontSize: '0.85rem' }}>Total Contributed</span>
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: palette.accent }}>OUTGOING ↑</span>
              </div>
              <p style={{ fontSize: '1.6rem', fontWeight: 700, margin: '0.45rem 0 0', fontVariantNumeric: 'tabular-nums' }}>
                {maskValue(formatNaira(savedWithOthersKobo))}
              </p>
            </div>

            <div style={{ background: palette.surface, border: `1px solid ${palette.border}`, borderRadius: '14px', padding: '1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: palette.textMuted, fontSize: '0.85rem' }}>Total Received</span>
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: palette.positive }}>INCOMING ↓</span>
              </div>
              <p style={{ fontSize: '1.6rem', fontWeight: 700, color: palette.positive, margin: '0.45rem 0 0', fontVariantNumeric: 'tabular-nums' }}>
                {maskValue(formatNaira(savedWithYouKobo))}
              </p>
            </div>
          </div>
        </section>

        {/* Rooms List */}
        <section style={{ marginBottom: '2.5rem' }}>
          <h2 style={{ fontSize: '1.15rem', fontWeight: 600, marginBottom: '1rem' }}>Your Rooms</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
            {circles.map((circle) => {
              const myMember = circle.members.find((m) => m.id === user.id)
              const isAdmin = myMember?.role === 'admin'
              return (
                <Link
                  key={circle.id}
                  to={`/circles/${circle.id}`}
                  style={{
                    textDecoration: 'none',
                    color: palette.text,
                    background: palette.surface,
                    border: `1px solid ${palette.border}`,
                    borderRadius: '14px',
                    padding: '1.25rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.75rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>{circle.name}</h3>
                    <span style={{ color: palette.accent, fontSize: '0.85rem', fontWeight: 600 }}>Open Ledger →</span>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                    <span
                      style={{
                        fontSize: '0.74rem',
                        padding: '0.2rem 0.55rem',
                        borderRadius: '6px',
                        background: 'rgba(255,107,0,0.14)',
                        color: palette.accent,
                        fontWeight: 600,
                      }}
                    >
                      {circle.contributionMode === 'fixed'
                        ? `Fixed: ${formatNaira(circle.amountKobo)}`
                        : `Min: ${formatNaira(circle.amountKobo)}`}
                    </span>
                    <span
                      style={{
                        fontSize: '0.74rem',
                        padding: '0.2rem 0.55rem',
                        borderRadius: '6px',
                        background: isAdmin ? palette.positiveBg : palette.surfaceAlt,
                        color: isAdmin ? palette.positive : palette.textMuted,
                        fontWeight: 600,
                      }}
                    >
                      {isAdmin ? 'Admin' : 'Member'}
                    </span>
                    <span
                      style={{
                        fontSize: '0.74rem',
                        padding: '0.2rem 0.55rem',
                        borderRadius: '6px',
                        background: palette.surfaceAlt,
                        color: palette.text,
                      }}
                    >
                      {circle.visibility === 'public' ? 'Public Logs' : 'Private Logs'}
                    </span>
                  </div>
                </Link>
              )
            })}
          </div>
        </section>

        {/* Read-only Recent Activity */}
        <section>
          <h2 style={{ fontSize: '1.15rem', fontWeight: 600, marginBottom: '1rem' }}>Recent Activity</h2>
          <div style={{ background: palette.surface, border: `1px solid ${palette.border}`, borderRadius: '14px', overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
              <thead>
                <tr style={{ borderBottom: `1px solid ${palette.border}`, color: palette.textMuted }}>
                  <th style={{ padding: '0.85rem 1.1rem' }}>Room</th>
                  <th style={{ padding: '0.85rem 1.1rem' }}>Type</th>
                  <th style={{ padding: '0.85rem 1.1rem' }}>Status</th>
                  <th style={{ padding: '0.85rem 1.1rem' }}>Date</th>
                  <th style={{ padding: '0.85rem 1.1rem', textAlign: 'right' }}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {myTransactions.map((tx) => {
                  const isIncoming = tx.type === 'payout'
                  const isConfirmed = tx.status === 'confirmed'
                  return (
                    <tr key={tx.id} style={{ borderBottom: `1px solid ${palette.border}` }}>
                      <td style={{ padding: '0.85rem 1.1rem', fontWeight: 500 }}>
                        <Link to={`/circles/${tx.circleId}`} style={{ color: palette.text, textDecoration: 'none' }}>
                          {tx.circleName}
                        </Link>
                      </td>
                      <td style={{ padding: '0.85rem 1.1rem', color: isIncoming ? palette.positive : palette.textMuted }}>
                        {isIncoming ? 'Incoming' : 'Outgoing'}
                      </td>
                      <td style={{ padding: '0.85rem 1.1rem' }}>
                        <span
                          style={{
                            padding: '0.18rem 0.55rem',
                            borderRadius: '6px',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            background: isConfirmed ? palette.positiveBg : palette.warningBg,
                            color: isConfirmed ? palette.positive : palette.warning,
                          }}
                        >
                          {isConfirmed ? 'Confirmed' : 'Pending'}
                        </span>
                      </td>
                      <td style={{ padding: '0.85rem 1.1rem', color: palette.textMuted }}>{tx.date}</td>
                      <td style={{ padding: '0.85rem 1.1rem', textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                        {hideBalances ? '••••••' : `${isIncoming ? '+' : '-'}${formatNaira(tx.amountKobo)}`}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* JOIN ROOM MODAL */}
      {modal === 'join' && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: palette.overlay,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            zIndex: 70,
          }}
        >
          <div style={{ width: '100%', maxWidth: '410px', background: palette.surface, border: `1px solid ${palette.borderStrong}`, borderRadius: '16px', padding: '1.5rem' }}>
            <h2 style={{ margin: '0 0 0.35rem', fontSize: '1.2rem' }}>Join Room</h2>
            <p style={{ margin: '0 0 1.1rem', color: palette.textMuted, fontSize: '0.84rem' }}>
              Paste a single-use, time-limited invite code. Once redeemed, that code expires immediately.
              {sampleUnusedToken && (
                <>
                  {' '}
                  (Demo code: <code style={{ color: palette.accent }}>{sampleUnusedToken.code}</code>)
                </>
              )}
            </p>
            <form onSubmit={handleJoinSubmit}>
              <input
                type="text"
                placeholder="AJO-XXXX-XX"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value)}
                autoFocus
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '0.75rem',
                  borderRadius: '10px',
                  border: `1px solid ${palette.borderStrong}`,
                  background: palette.bg,
                  color: palette.text,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  marginBottom: '0.75rem',
                }}
              />
              {joinError && <p style={{ color: palette.danger, fontSize: '0.82rem', margin: '0 0 0.75rem' }}>{joinError}</p>}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem' }}>
                <button
                  type="button"
                  onClick={() => setModal('none')}
                  style={{ background: 'transparent', color: palette.textMuted, border: `1px solid ${palette.borderStrong}`, borderRadius: '8px', padding: '0.6rem 1rem', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{ background: palette.accent, color: '#000000', border: 'none', borderRadius: '8px', padding: '0.6rem 1.15rem', fontWeight: 700, cursor: 'pointer' }}
                >
                  Redeem & Enter
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE ROOM MODAL */}
      {modal === 'create' && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: palette.overlay,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            zIndex: 70,
          }}
        >
          <div style={{ width: '100%', maxWidth: '440px', background: palette.surface, border: `1px solid ${palette.borderStrong}`, borderRadius: '16px', padding: '1.5rem' }}>
            <h2 style={{ margin: '0 0 0.35rem', fontSize: '1.2rem' }}>Create Ajo Room</h2>
            <p style={{ margin: '0 0 1.15rem', color: palette.textMuted, fontSize: '0.84rem' }}>
              Configure how contributions and ledger logs work for this room.
            </p>
            <form onSubmit={handleCreateSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', color: palette.textMuted, marginBottom: '0.3rem' }}>Room Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. December Savings Squad"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.68rem', borderRadius: '10px', border: `1px solid ${palette.borderStrong}`, background: palette.bg, color: palette.text }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', color: palette.textMuted, marginBottom: '0.3rem' }}>Amount Rule</label>
                  <select
                    value={contributionMode}
                    onChange={(e) => setContributionMode(e.target.value as ContributionMode)}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '0.68rem', borderRadius: '10px', border: `1px solid ${palette.borderStrong}`, background: palette.bg, color: palette.text }}
                  >
                    <option value="fixed">Fixed Amount</option>
                    <option value="minimum">Minimum Amount (Flexible)</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', color: palette.textMuted, marginBottom: '0.3rem' }}>
                    {contributionMode === 'fixed' ? 'Fixed Amount (₦)' : 'Minimum Floor (₦)'}
                  </label>
                  <input
                    type="number"
                    min="100"
                    step="100"
                    required
                    value={amountNaira}
                    onChange={(e) => setAmountNaira(e.target.value)}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '0.68rem', borderRadius: '10px', border: `1px solid ${palette.borderStrong}`, background: palette.bg, color: palette.text }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', color: palette.textMuted, marginBottom: '0.3rem' }}>Ledger Visibility</label>
                  <select
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value as LedgerVisibility)}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '0.68rem', borderRadius: '10px', border: `1px solid ${palette.borderStrong}`, background: palette.bg, color: palette.text }}
                  >
                    <option value="public">Public (Everyone sees logs)</option>
                    <option value="private">Private (Hide member amounts)</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', color: palette.textMuted, marginBottom: '0.3rem' }}>Frequency</label>
                  <select
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value as CycleFrequency)}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '0.68rem', borderRadius: '10px', border: `1px solid ${palette.borderStrong}`, background: palette.bg, color: palette.text }}
                  >
                    <option value="weekly">Weekly</option>
                    <option value="biweekly">Bi-Weekly</option>
                    <option value="monthly">Monthly</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', color: palette.textMuted, marginBottom: '0.3rem' }}>Total Slots</label>
                <input
                  type="number"
                  min="2"
                  max="30"
                  required
                  value={totalCycles}
                  onChange={(e) => setTotalCycles(e.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.68rem', borderRadius: '10px', border: `1px solid ${palette.borderStrong}`, background: palette.bg, color: palette.text }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem', marginTop: '0.35rem' }}>
                <button
                  type="button"
                  onClick={() => setModal('none')}
                  style={{ background: 'transparent', color: palette.textMuted, border: `1px solid ${palette.borderStrong}`, borderRadius: '8px', padding: '0.6rem 1rem', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{ background: palette.accent, color: '#000000', border: 'none', borderRadius: '8px', padding: '0.6rem 1.2rem', fontWeight: 700, cursor: 'pointer' }}
                >
                  Create Room
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}