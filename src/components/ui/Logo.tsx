import { Link } from 'react-router-dom'
import { cn } from '../../lib/cn'

export function Logo({ to = '/', inverted = false }: { to?: string; inverted?: boolean }) {
  return (
    <Link to={to} className={cn('inline-flex items-center gap-2 text-lg font-bold tracking-tight', inverted ? 'text-on-inverse' : 'text-ink')}>
      <span
        className={cn('relative grid size-8 place-items-center rounded-lg text-sm font-extrabold', inverted ? 'bg-on-inverse text-inverse' : 'bg-primary text-on-primary')}
        aria-hidden
      >
        A
        <span className={cn('absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-accent ring-2', inverted ? 'ring-inverse' : 'ring-background')} />
      </span>
      <span>
        Ajo<span className={inverted ? 'text-accent' : 'text-accent-strong'}>Pay</span>
      </span>
    </Link>
  )
}
