import { useWindowWidth } from '../hooks/useWindowWidth'

const FOOTER_LINKS = [
  { label: 'Home', href: '#top' },
  { label: 'How It Works', href: '#how-it-works' },
  { label: 'Features', href: '#features' },
]

function Footer() {
  const width = useWindowWidth()
  const isMobile = width < 768

  return (
    <footer style={{
      background: 'var(--charcoal-mid)',
      borderTop: '1px solid rgba(245,158,11,0.1)',
      padding: '3rem 6%'
    }}>
      <div style={{
        display: 'flex',
        flexDirection: isMobile ? 'column' : 'row',
        alignItems: isMobile ? 'flex-start' : 'center',
        justifyContent: 'space-between',
        gap: '1.5rem'
      }}>
        <div style={{
          fontFamily: 'var(--font-display)',
          fontWeight: 800, fontSize: '1.35rem',
          color: 'var(--amber)', letterSpacing: '-0.02em'
        }}>
          Ajo<span style={{ color: 'var(--white)' }}>Pay</span>
        </div>

        <div style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: isMobile ? '1.25rem' : '2rem'
        }}>
          {FOOTER_LINKS.map(link => (
            <a key={link.label} href={link.href} style={{
              fontSize: '0.875rem', fontWeight: 500,
              color: 'var(--muted)', textDecoration: 'none'
            }}>
              {link.label}
            </a>
          ))}
        </div>

        <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
          © {new Date().getFullYear()} AjoPay. All rights reserved.
        </div>
      </div>
    </footer>
  )
}

export default Footer