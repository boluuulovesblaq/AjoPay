import { Link } from 'react-router-dom'

export function Logo({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2 text-lg font-bold tracking-tight text-ink">
      <span className="grid size-7 place-items-center rounded-md bg-ink text-sm text-white" aria-hidden>
        A
      </span>
      <span>
        Ajo<span className="text-accent-strong">Pay</span>
      </span>
    </Link>
  )
}
