import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { cn } from '../../lib/cn'
import { ICON_BUTTON } from './iconButton'

const BELL = 'M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0'

/** Bell that links to the notifications section, with the unread count on it. */
export function NotificationBell({ count, className }: { count: number; className?: string }) {
  const label = count === 0 ? 'Notifications, none unread' : `Notifications, ${count} unread`
  return (
    <Link
      to="/profile#notifications"
      aria-label={label}
      title={label}
      className={cn(ICON_BUTTON, className)}
    >
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={BELL} />
      </svg>
      <AnimatePresence>
        {count > 0 && (
          <motion.span
            key="badge"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            exit={{ scale: 0 }}
            className="amount absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-[11px] font-bold text-on-accent ring-2 ring-background"
            aria-hidden
          >
            {count > 99 ? '99+' : count}
          </motion.span>
        )}
      </AnimatePresence>
    </Link>
  )
}
