import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useWindowWidth } from '../hooks/useWindowWidth'

interface NavItem {
  label: string
  href: string
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Home', href: '#top' },
  { label: 'How It Works', href: '#how-it-works' },
  { label: 'Features', href: '#features' },
]

function Navbar() {
  const width = useWindowWidth()
  const isMobile = width < 768
  const [menuOpen, setMenuOpen] = useState(false)
  const navigate = useNavigate()

  return (
    <nav style={{
      position: 'sticky', top: 0, zIndex: 100,
      background: 'rgba(28,25,23,0.88)',
      backdropFilter: 'blur(12px)',
      borderBottom: '1px solid rgba(245,158,11,0.12)'
    }}>
      <div style={{
        display: 'flex', alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 6%', height: '68px'
      }}>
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

        {!isMobile && (
          <div style={{ display: 'flex', gap: '2rem' }}>
            {NAV_ITEMS.map(item => (
              <a key={item.label} href={item.href} style={{
                fontSize: '0.875rem', fontWeight: 500,
                color: 'var(--muted)', textDecoration: 'none'
              }}>
                {item.label}
              </a>
            ))}
          </div>
        )}

        {!isMobile && (
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => navigate('/auth?tab=login')}
              style={{
                background: 'none',
                border: '1px solid rgba(255,255,255,0.15)',
                color: 'var(--white)',
                fontFamily: 'var(--font-body)',
                fontSize: '0.875rem', fontWeight: 500,
                padding: '0.5rem 1.25rem', borderRadius: '8px',
                cursor: 'pointer'
              }}
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => navigate('/auth?tab=register')}
              style={{
                background: 'var(--amber)',
                border: 'none',
                color: 'var(--charcoal)',
                fontFamily: 'var(--font-body)',
                fontSize: '0.875rem', fontWeight: 700,
                padding: '0.5rem 1.25rem', borderRadius: '8px',
                cursor: 'pointer'
              }}
            >
              Get Started
            </button>
          </div>
        )}

        {isMobile && (
          <button
            type="button"
            aria-label="Toggle menu"
            onClick={() => setMenuOpen(!menuOpen)}
            style={{
              background: 'none', border: 'none',
              cursor: 'pointer', padding: '0.5rem',
              display: 'flex', flexDirection: 'column',
              gap: '5px'
            }}
          >
            {[0, 1, 2].map(i => (
              <span key={i} style={{
                display: 'block', width: '22px', height: '2px',
                background: 'var(--white)', borderRadius: '2px'
              }} />
            ))}
          </button>
        )}
      </div>

      {isMobile && menuOpen && (
        <div style={{
          background: 'var(--charcoal-mid)',
          borderTop: '1px solid rgba(245,158,11,0.1)',
          padding: '1.25rem 6%',
          display: 'flex', flexDirection: 'column', gap: '1rem'
        }}>
          {NAV_ITEMS.map(item => (
            <a
              key={item.label}
              href={item.href}
              onClick={() => setMenuOpen(false)}
              style={{
                fontSize: '0.95rem', fontWeight: 500,
                color: 'var(--muted)', textDecoration: 'none'
              }}
            >
              {item.label}
            </a>
          ))}
          <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
            <button
              type="button"
              onClick={() => navigate('/auth?tab=login')}
              style={{
                flex: 1, background: 'none',
                border: '1px solid rgba(255,255,255,0.15)',
                color: 'var(--white)', fontFamily: 'var(--font-body)',
                fontSize: '0.875rem', fontWeight: 500,
                padding: '0.625rem', borderRadius: '8px', cursor: 'pointer'
              }}
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => navigate('/auth?tab=register')}
              style={{
                flex: 1, background: 'var(--amber)', border: 'none',
                color: 'var(--charcoal)', fontFamily: 'var(--font-body)',
                fontSize: '0.875rem', fontWeight: 700,
                padding: '0.625rem', borderRadius: '8px', cursor: 'pointer'
              }}
            >
              Get Started
            </button>
          </div>
        </div>
      )}
    </nav>
  )
}

export default Navbar