import { motion } from 'framer-motion'
import { Icon, type IconName } from './icons'
import { Reveal, SectionHeading, Stagger, StaggerItem } from './motion'

const FEATURES: { icon: IconName; title: string; body: string }[] = [
  { icon: 'check', title: "Know who's paid and who's still owing.", body: "Keep track of contributions with clear payment statuses. See what's due, overdue, awaiting confirmation and confirmed." },
  { icon: 'receipt', title: 'Every payment has a record.', body: 'Members submit payment claims with transfer receipts. The recipient reviews and confirms or rejects each claim.' },
  { icon: 'eye', title: 'Keep your group in the loop.', body: 'See confirmed funds and contributions awaiting confirmation. Control how much financial information other members can see.' },
  { icon: 'list', title: 'No more scattered records.', body: 'Keep contributions, payouts, withdrawals and expenses organised in one transaction history.' },
  { icon: 'sliders', title: 'Your group, your savings rules.', body: 'Choose between rotating ajo, managed savings, individual group balances and project funds. Set amounts, schedules and rules.' },
  { icon: 'link', title: 'Invite members with ease.', body: 'Share a group invitation link and manage who joins your savings group.' },
  { icon: 'gift', title: 'Accept contributions beyond your members.', body: 'Allow guests to make one-time contributions through a shareable link, even without an AjoPay account.' },
  { icon: 'shield', title: 'Keep your records accountable.', body: "Corrections are recorded without silently changing previous entries. Members can raise disputes when something doesn't add up." },
]

export function FeaturesSection() {
  return (
    <section id="features" className="scroll-mt-16 border-t border-border bg-surface">
      <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
        <SectionHeading eyebrow="Features" title="Everything your group needs. All in one place." />
        <Stagger gap={0.06} className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <StaggerItem key={f.title} className="h-full">
              <div className="group h-full rounded-2xl border border-border bg-background p-6 transition duration-300 hover:-translate-y-1 hover:border-accent/60 hover:shadow-[0_16px_40px_-16px_rgba(249,115,22,0.35)]">
                <span className="grid size-11 place-items-center rounded-xl bg-accent/12 text-accent-strong transition duration-300 group-hover:bg-accent group-hover:text-on-accent">
                  <Icon name={f.icon} />
                </span>
                <h3 className="mt-5 font-semibold leading-snug">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">{f.body}</p>
              </div>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  )
}

const STEPS = [
  { title: 'Create your group.', body: 'Choose the type of savings arrangement you want. Set your contribution amount, frequency and group rules.' },
  { title: 'Invite your people.', body: 'Share your invitation link and bring everyone into one organised space.' },
  { title: 'Make contributions.', body: 'Members transfer directly to the designated recipient, submit their payment claims and attach receipts.' },
  { title: 'Confirm and track.', body: "The recipient confirms the payment, and the transaction is added to the group's records." },
]

export function HowItWorksSection() {
  return (
    <section id="how-it-works" className="scroll-mt-16">
      <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
        <SectionHeading eyebrow="How it works" title="Four steps. A more organised savings group." />
        <div className="relative mt-16">
          {/* Connecting line that draws itself across (desktop) */}
          <motion.div
            className="absolute top-6 right-[12.5%] left-[12.5%] hidden h-0.5 origin-left bg-accent lg:block"
            initial={{ scaleX: 0 }}
            whileInView={{ scaleX: 1 }}
            viewport={{ once: true, margin: '-120px' }}
            transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
            aria-hidden
          />
          <Stagger gap={0.18} className="grid gap-10 lg:grid-cols-4 lg:gap-6">
            {STEPS.map((s, i) => (
              <StaggerItem key={s.title} className="relative flex gap-5 lg:flex-col lg:items-center lg:text-center">
                <span className="amount relative z-10 grid size-12 shrink-0 place-items-center rounded-2xl bg-primary text-lg font-bold text-on-primary ring-8 ring-background">
                  0{i + 1}
                </span>
                <div>
                  <h3 className="text-lg font-semibold lg:mt-5">{s.title}</h3>
                  <p className="mt-2 leading-relaxed text-ink-muted">{s.body}</p>
                </div>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
        <Reveal className="mt-14 text-center">
          <p className="text-lg font-medium">
            No more searching through chats. <span className="text-accent-strong">Just a clearer way to manage your savings.</span>
          </p>
        </Reveal>
      </div>
    </section>
  )
}

const USE_CASES: { icon: IconName; title: string; body: string }[] = [
  { icon: 'repeat', title: 'Traditional Ajo', body: 'Running a rotating contribution circle with friends or colleagues? Track contributions and manage payout turns without losing track of payments.' },
  { icon: 'wallet', title: 'Managed Group Savings', body: "Holding money for friends or family? Keep records of what's received, what's awaiting confirmation and what has been paid out." },
  { icon: 'piggy', title: 'Group Savings', body: "Saving towards individual goals as a group? Track each member's balance while keeping the group's records organised." },
  { icon: 'target', title: 'Project Funds', body: 'Collecting money for a shared project? Track contributions, record expenses and attach receipts.' },
  { icon: 'calendar', title: 'One-Time Collections', body: 'Birthday contributions, events, levies or community projects. Bring collections together and track every submitted payment.' },
]

export function UseCasesSection() {
  return (
    <section id="who-its-for" className="scroll-mt-16 border-t border-border bg-surface">
      <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
        <SectionHeading eyebrow="Who it's for" title="Whatever brings your group together, AjoPay keeps it organised." />
        <Stagger gap={0.08} className="mt-14 grid gap-4 md:grid-cols-6">
          {USE_CASES.map((u, i) => (
            <StaggerItem key={u.title} className={i < 2 ? 'md:col-span-3' : 'md:col-span-2'}>
              <div
                className={
                  i === 0
                    ? 'group flex h-full flex-col rounded-2xl bg-inverse p-7 text-on-inverse ring-1 ring-border transition duration-300 hover:-translate-y-1'
                    : 'group flex h-full flex-col rounded-2xl border border-border bg-background p-7 transition duration-300 hover:-translate-y-1 hover:border-ink/40'
                }
              >
                <span
                  className={
                    i === 0
                      ? 'grid size-11 place-items-center rounded-xl bg-accent text-on-accent'
                      : 'grid size-11 place-items-center rounded-xl bg-surface text-ink ring-1 ring-border transition group-hover:bg-accent group-hover:text-on-accent group-hover:ring-accent'
                  }
                >
                  <Icon name={u.icon} />
                </span>
                <h3 className="mt-6 text-xl font-semibold">{u.title}</h3>
                <p className={i === 0 ? 'mt-2 leading-relaxed text-on-inverse/70' : 'mt-2 leading-relaxed text-ink-muted'}>{u.body}</p>
              </div>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  )
}

const TRUST: { icon: IconName; title: string; body: string }[] = [
  { icon: 'check', title: 'Payment confirmation', body: 'A payment claim only becomes a confirmed transaction after the recipient approves it.' },
  { icon: 'eye', title: 'Transparent records', body: 'See how much has been confirmed and how much is still awaiting confirmation.' },
  { icon: 'receipt', title: 'Accountability', body: 'Keep records of payouts, withdrawals and expenses, with supporting receipts where required.' },
  { icon: 'scale', title: 'Dispute resolution', body: 'Raise concerns about transactions and give organisers a way to record resolutions.' },
  { icon: 'lock', title: 'Privacy controls', body: "Your group decides what financial information members can see, within AjoPay's visibility rules." },
]

export function TrustSection() {
  return (
    <section className="relative overflow-hidden border-y border-border bg-inverse text-on-inverse">
      <motion.div
        className="absolute -top-40 -right-40 size-[28rem] rounded-full bg-accent/25 blur-3xl"
        animate={{ scale: [1, 1.15, 1], opacity: [0.6, 0.9, 0.6] }}
        transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
        aria-hidden
      />
      <div className="relative mx-auto max-w-6xl px-4 py-24 sm:px-6">
        <SectionHeading
          inverse
          eyebrow="Built for trust"
          title="Because when money is involved, clarity matters."
          intro="Trust should not depend on someone remembering what happened three weeks ago. AjoPay is designed to make group financial activities easier to follow and verify."
        />
        <Stagger gap={0.08} className="mt-14 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {TRUST.map((t) => (
            <StaggerItem key={t.title} className="border-t border-on-inverse/15 pt-6">
              <span className="text-accent">
                <Icon name={t.icon} className="size-6" />
              </span>
              <h3 className="mt-4 text-lg font-semibold">{t.title}</h3>
              <p className="mt-2 leading-relaxed text-on-inverse/65">{t.body}</p>
            </StaggerItem>
          ))}
          <StaggerItem className="flex items-end border-t border-accent pt-6">
            <p className="text-xl leading-snug font-semibold">
              No silent changes. No relying on memory. <span className="text-accent">Just organised records.</span>
            </p>
          </StaggerItem>
        </Stagger>
      </div>
    </section>
  )
}
