import { useNavigate } from 'react-router-dom'
import { useWindowWidth } from '../hooks/useWindowWidth'
import { formatNaira, toKobo } from '../utils/money'

interface PreviewAvatar {
  initials: string
  bg: string
  color: string
}

const PREVIEW_AVATARS: PreviewAvatar[] = [
  { initials: 'AO', bg: '#F59E0B', color: '#1C1917' },
  { initials: 'KB', bg: '#EA580C', color: '#fff' },
  { initials: 'TF', bg: '#7C3AED', color: '#fff' },
  { initials: 'NG', bg: '#059669', color: '#fff' },
]

function Hero() {
  const width = useWindowWidth()
  const isMobile = width < 768
  const navigate = useNavigate()

  const poolTotal = toKobo(2_400_000)
  const latestContribution = toKobo(50_000)
  const nextPayout = toKobo(200_000)

  return (
    <section
      id="top"
      style={{
        minHeight: 'calc(100vh - 68px)',
        display: 'flex', alignItems: 'center',
        padding: isMobile ? '4rem 6%' : '5% 6%',
        position: 'relative', overflow: 'hidden'
      }}
    >
      <div style={{
        position: 'absolute', inset: 0, pointerEvents: 'none',
        background: `
          radial-gradient(ellipse 60% 55% at 70% 50%, rgba(245,158,11,0.08) 0%, transparent 70%),
          radial-gradient(ellipse 30% 40% at 20% 80%, rgba(234,88,12,0.06) 0%, transparent 70%)
        `
      }} />

      <div style={{
        display: 'grid',
        gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
        gap: isMobile ? '3rem' : '4rem',
        alignItems: 'center',
        width: '100%', position: 'relative', zIndex: 1
      }}>
        <div>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
            background: 'rgba(245,158,11,0.1)',
            border: '1px solid rgba(245,158,11,0.25)',
            color: 'var(--amber)',
            fontSize: '0.75rem', fontWeight: 600,
            letterSpacing: '0.06em', textTransform: 'uppercase',
            padding: '0.375rem 0.875rem', borderRadius: '100px',
            marginBottom: '1.5rem'
          }}>
            <span style={{
              width: '6px', height: '6px',
              borderRadius: '50%', background: 'var(--amber)'
            }} />
            Now in Beta · Join Free
          </div>

          <h1 style={{
            fontFamily: 'var(--font-display)',
            fontSize: 'clamp(2rem, 3.5vw, 3.2rem)',
            fontWeight: 800, lineHeight: 1.1,
            letterSpacing: '-0.03em', marginBottom: '1.25rem'
          }}>
            Save Together,<br />
            <em style={{ fontStyle: 'normal', color: 'var(--amber)' }}>
              Without Meeting
            </em><br />
            Physically
          </h1>

          <p style={{
            fontSize: '1.05rem', color: 'var(--muted)',
            lineHeight: 1.7, marginBottom: '2rem', maxWidth: '44ch'
          }}>
            A modern digital ajo platform for groups, friends, and communities
            to contribute, save, and track funds — securely online, no cash needed.
          </p>

          <div style={{
            display: 'flex', gap: '0.875rem',
            flexWrap: 'wrap',
            flexDirection: isMobile ? 'column' : 'row'
          }}>
            <button
              type="button"
              onClick={() => navigate('/auth?tab=register')}
              style={{
                background: 'var(--amber)', color: 'var(--charcoal)',
                fontFamily: 'var(--font-body)', fontWeight: 700,
                fontSize: '1rem', padding: '0.875rem 2rem',
                border: 'none', borderRadius: '10px', cursor: 'pointer'
              }}
            >
              Start Saving →
            </button>
            <a
              href="#how-it-works"
              style={{
                background: 'none', color: 'var(--white)',
                fontFamily: 'var(--font-body)', fontWeight: 500,
                fontSize: '1rem', padding: '0.875rem 2rem',
                border: '1px solid rgba(255,255,255,0.2)',
                borderRadius: '10px', textDecoration: 'none',
                textAlign: 'center'
              }}
            >
              Learn How It Works
            </a>
          </div>
        </div>

        {!isMobile && (
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
            <div style={{ position: 'relative', width: '320px', height: '320px' }}>
              <div style={{
                position: 'absolute', top: 0, left: 0, right: 0,
                background: 'var(--charcoal-mid)',
                border: '1px solid rgba(245,158,11,0.2)',
                borderRadius: '16px', padding: '1.25rem 1.5rem'
              }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--muted)', marginBottom: '0.5rem' }}>
                  Family Savings Circle
                </div>
                <div style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '1.75rem', fontWeight: 800
                }}>
                  {formatNaira(poolTotal)}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--success)', fontWeight: 600, marginBottom: '1rem' }}>
                  ↑ 12% this cycle
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.875rem' }}>
                  <div style={{ display: 'flex' }}>
                    {PREVIEW_AVATARS.map((av, i) => (
                      <div key={av.initials} style={{
                        width: '28px', height: '28px', borderRadius: '50%',
                        background: av.bg, color: av.color,
                        border: '2px solid var(--charcoal-mid)',
                        marginLeft: i === 0 ? 0 : '-8px',
                        fontSize: '0.6rem', fontWeight: 700,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontFamily: 'var(--font-display)'
                      }}>
                        {av.initials}
                      </div>
                    ))}
                  </div>
                  <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                    +8 members · Cycle 3 of 12
                  </span>
                </div>

                <div style={{ marginTop: '0.875rem' }}>
                  <div style={{
                    display: 'flex', justifyContent: 'space-between',
                    fontSize: '0.7rem', color: 'var(--muted)', marginBottom: '0.375rem'
                  }}>
                    <span>Contributions</span><span>72%</span>
                  </div>
                  <div style={{
                    height: '5px', background: 'rgba(255,255,255,0.08)',
                    borderRadius: '100px', overflow: 'hidden'
                  }}>
                    <div style={{
                      height: '100%', background: 'var(--amber)',
                      borderRadius: '100px', width: '72%'
                    }} />
                  </div>
                </div>
              </div>

              <div style={{
                position: 'absolute', top: '155px', right: '-24px',
                background: 'var(--charcoal-mid)',
                border: '1px solid rgba(245,158,11,0.15)',
                borderRadius: '12px', padding: '0.75rem 1rem',
                display: 'flex', alignItems: 'center', gap: '0.75rem',
                minWidth: '190px'
              }}>
                <div style={{
                  width: '36px', height: '36px', borderRadius: '50%',
                  background: 'rgba(245,158,11,0.12)',
                  display: 'flex', alignItems: 'center',
                  justifyContent: 'center', fontSize: '1rem', flexShrink: 0
                }}>
                  💸
                </div>
                <div>
                  <div style={{ fontSize: '0.8rem', fontWeight: 600 }}>Kemi paid</div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--muted)', marginTop: '0.1rem' }}>2 mins ago</div>
                </div>
                <div style={{ marginLeft: 'auto', fontSize: '0.875rem', fontWeight: 700, color: 'var(--success)' }}>
                  +{formatNaira(latestContribution, true)}
                </div>
              </div>

              <div style={{
                position: 'absolute', bottom: 0, right: 0, width: '200px',
                background: 'var(--charcoal-mid)',
                border: '1px solid rgba(245,158,11,0.2)',
                borderRadius: '16px', padding: '1.25rem 1.5rem'
              }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--muted)', marginBottom: '0.375rem' }}>
                  Next Payout
                </div>
                <div style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '1.25rem', fontWeight: 800
                }}>
                  {formatNaira(nextPayout)}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--success)', fontWeight: 600, marginTop: '0.25rem' }}>
                  → Tunde · in 3 days
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

export default Hero