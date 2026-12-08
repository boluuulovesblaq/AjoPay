import { motion, type HTMLMotionProps } from 'framer-motion'

const EASE = [0.22, 1, 0.36, 1] as const

/** Fades and lifts its children into view once, when scrolled to. */
export function Reveal({ delay = 0, y = 18, ...rest }: HTMLMotionProps<'div'> & { delay?: number; y?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-80px' }}
      transition={{ duration: 0.6, delay, ease: EASE }}
      {...rest}
    />
  )
}

/** Parent for a staggered list: each <StaggerItem> appears a little after the previous one. */
export function Stagger({ gap = 0.08, ...rest }: HTMLMotionProps<'div'> & { gap?: number }) {
  return (
    <motion.div
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, margin: '-80px' }}
      variants={{ hidden: {}, show: { transition: { staggerChildren: gap } } }}
      {...rest}
    />
  )
}

export function StaggerItem(props: HTMLMotionProps<'div'>) {
  return (
    <motion.div
      variants={{ hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } } }}
      {...props}
    />
  )
}

/** Small section label + heading used across the page. */
export function SectionHeading({ eyebrow, title, intro, inverse = false }: { eyebrow: string; title: string; intro?: string; inverse?: boolean }) {
  return (
    <Reveal className="max-w-2xl">
      <p className={inverse ? 'text-sm font-semibold text-accent' : 'text-sm font-semibold text-accent-strong'}>{eyebrow}</p>
      <h2 className="mt-3 text-3xl leading-tight font-bold tracking-tight text-balance sm:text-4xl">{title}</h2>
      {intro && <p className={inverse ? 'mt-4 text-lg leading-relaxed text-on-inverse/65' : 'mt-4 text-lg leading-relaxed text-ink-muted'}>{intro}</p>}
    </Reveal>
  )
}
