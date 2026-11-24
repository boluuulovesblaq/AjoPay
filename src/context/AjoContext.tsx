import { createContext, useContext, useState, type ReactNode } from 'react'
import {
  CURRENT_USER,
  EXTERNAL_ROOMS,
  INITIAL_INVITE_TOKENS,
  MOCK_CIRCLES,
  MOCK_LEDGER,
} from '../data/mockAjo'
import type {
  AjoCircle,
  ContributionMode,
  CycleFrequency,
  Kobo,
  LedgerTransaction,
  LedgerVisibility,
  RoomInviteToken,
} from '../types/ajo'
import { toKobo } from '../utils/money'

export const INVITE_TTL_MS = 5 * 60 * 1000 // 5 minutes per rotating invite code

export interface UserProfile {
  id: string
  fullName: string
  initials: string
  email: string
  bankName: string
  accountNumber: string
  maskBalancesByDefault: boolean
}

interface CreateCircleInput {
  name: string
  contributionMode: ContributionMode
  amountNaira: number
  visibility: LedgerVisibility
  frequency: CycleFrequency
  totalCycles: number
}

interface AjoContextValue {
  user: UserProfile
  updateUserProfile: (updates: Partial<Omit<UserProfile, 'id' | 'initials'>>) => void
  circles: AjoCircle[]
  ledger: LedgerTransaction[]
  activeTokens: RoomInviteToken[]
  issueInviteToken: (circleId: string) => RoomInviteToken
  joinRoom: (code: string) => { ok: boolean; error?: string; circleId?: string }
  createRoom: (input: CreateCircleInput) => AjoCircle
  logEntry: (circleId: string, amountKobo: Kobo, note?: string) => void
  confirmEntry: (txId: string) => void
  toggleVisibility: (circleId: string) => void
}

const AjoContext = createContext<AjoContextValue | null>(null)

function computeInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'AP'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

function generateRotatingTokenCode(): string {
  const digits = Math.floor(1000 + Math.random() * 9000)
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const suffix =
    chars[Math.floor(Math.random() * chars.length)] +
    chars[Math.floor(Math.random() * chars.length)]
  return `AJO-${digits}-${suffix}`
}

function formatTodayDate(): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date())
}

function computeFutureDate(daysFromNow: number): string {
  const future = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000)
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(future)
}

export function AjoProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile>({
    id: CURRENT_USER.id,
    fullName: CURRENT_USER.fullName,
    initials: CURRENT_USER.initials,
    email: 'boluuulovesblack@gmail.com',
    bankName: 'GTBank',
    accountNumber: '0123456789',
    maskBalancesByDefault: true,
  })

  const [circles, setCircles] = useState<AjoCircle[]>(MOCK_CIRCLES)
  const [ledger, setLedger] = useState<LedgerTransaction[]>(MOCK_LEDGER)
  const [tokens, setTokens] = useState<RoomInviteToken[]>(INITIAL_INVITE_TOKENS)

  const updateUserProfile = (updates: Partial<Omit<UserProfile, 'id' | 'initials'>>) => {
    setUser((prev) => {
      const nextName = updates.fullName !== undefined ? updates.fullName : prev.fullName
      return {
        ...prev,
        ...updates,
        initials: computeInitials(nextName),
      }
    })
  }

  const issueInviteToken = (circleId: string): RoomInviteToken => {
    const freshToken: RoomInviteToken = {
      code: generateRotatingTokenCode(),
      circleId,
      expiresAt: Date.now() + INVITE_TTL_MS,
      used: false,
    }

    setTokens((prev) => [
      freshToken,
      ...prev.map((t) => (t.circleId === circleId && !t.used ? { ...t, used: true } : t)),
    ])

    return freshToken
  }

  const joinRoom = (rawCode: string) => {
    const normalized = rawCode.trim().toUpperCase()
    if (!normalized) return { ok: false, error: 'Enter an invite code.' }

    const token = tokens.find((t) => t.code === normalized)
    if (!token) {
      return { ok: false, error: 'Invalid invite code.' }
    }

    if (token.used) {
      return { ok: false, error: 'This single-use invite code has already been used or rotated.' }
    }

    if (Date.now() > token.expiresAt) {
      return { ok: false, error: 'This invite code has expired. Request a fresh code from the room.' }
    }

    // Validate membership and room existence BEFORE consuming the single-use invite code
    const alreadyMember = circles.find((c) => c.id === token.circleId)
    if (alreadyMember) {
      return { ok: false, error: 'You are already a member of this room.' }
    }

    const targetRoom = EXTERNAL_ROOMS.find((r) => r.id === token.circleId)
    if (!targetRoom) {
      return { ok: false, error: 'Room could not be located.' }
    }

    // All checks passed — now burn the token so it cannot be reused
    setTokens((prev) =>
      prev.map((t) => (t.code === normalized ? { ...t, used: true } : t))
    )

    const joined: AjoCircle = {
      ...targetRoom,
      members: [
        ...targetRoom.members,
        {
          id: user.id,
          fullName: user.fullName,
          initials: user.initials,
          role: 'member',
          payoutPosition: targetRoom.members.length + 1,
        },
      ],
    }

    setCircles((prev) => [joined, ...prev])
    return { ok: true, circleId: joined.id }
  }

  const createRoom = (input: CreateCircleInput): AjoCircle => {
    const cycleDays = input.frequency === 'weekly' ? 7 : input.frequency === 'biweekly' ? 14 : 30

    const newCircle: AjoCircle = {
      id: `ajo-${Date.now()}`,
      name: input.name.trim(),
      contributionMode: input.contributionMode,
      amountKobo: toKobo(input.amountNaira),
      visibility: input.visibility,
      frequency: input.frequency,
      currentCycle: 1,
      totalCycles: input.totalCycles,
      nextPayoutDate: computeFutureDate(cycleDays),
      nextDueDays: cycleDays,
      members: [
        {
          id: user.id,
          fullName: user.fullName,
          initials: user.initials,
          role: 'admin',
          payoutPosition: 1,
        },
      ],
    }

    setCircles((prev) => [newCircle, ...prev])
    issueInviteToken(newCircle.id)
    return newCircle
  }

  const logEntry = (circleId: string, amountKobo: Kobo, note?: string) => {
    const circle = circles.find((c) => c.id === circleId)
    if (!circle) return

    const newTx: LedgerTransaction = {
      id: `tx-${Date.now()}`,
      circleId: circle.id,
      circleName: circle.name,
      memberId: user.id,
      memberName: user.fullName,
      type: 'contribution',
      amountKobo,
      note: note?.trim() || undefined,
      date: formatTodayDate(),
      status: 'pending',
    }

    setLedger((prev) => [newTx, ...prev])
  }

  const confirmEntry = (txId: string) => {
    const targetTx = ledger.find((tx) => tx.id === txId)
    if (!targetTx) return

    // Block self-confirmation and require room admin role
    if (targetTx.memberId === user.id) return

    const circle = circles.find((c) => c.id === targetTx.circleId)
    const membership = circle?.members.find((m) => m.id === user.id)
    if (membership?.role !== 'admin') return

    setLedger((prev) =>
      prev.map((tx) => (tx.id === txId ? { ...tx, status: 'confirmed' } : tx))
    )
  }

  const toggleVisibility = (circleId: string) => {
    const circle = circles.find((c) => c.id === circleId)
    const membership = circle?.members.find((m) => m.id === user.id)
    if (membership?.role !== 'admin') return

    setCircles((prev) =>
      prev.map((c) =>
        c.id === circleId
          ? { ...c, visibility: c.visibility === 'public' ? 'private' : 'public' }
          : c
      )
    )
  }

  return (
    <AjoContext.Provider
      value={{
        user,
        updateUserProfile,
        circles,
        ledger,
        activeTokens: tokens,
        issueInviteToken,
        joinRoom,
        createRoom,
        logEntry,
        confirmEntry,
        toggleVisibility,
      }}
    >
      {children}
    </AjoContext.Provider>
  )
}

export function useAjo() {
  const ctx = useContext(AjoContext)
  if (!ctx) throw new Error('useAjo must be used within AjoProvider')
  return ctx
}