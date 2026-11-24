/** Integer amount stored in Kobo (100 Kobo = ₦1.00) to eliminate float drift */
export type Kobo = number & { readonly __brand: 'Kobo' }

export type CycleFrequency = 'weekly' | 'biweekly' | 'monthly'
export type ContributionMode = 'fixed' | 'minimum'
export type LedgerVisibility = 'public' | 'private'
export type MemberRole = 'admin' | 'member'

export interface CircleMember {
  id: string
  fullName: string
  initials: string
  role: MemberRole
  payoutPosition: number
}

export interface RoomInviteToken {
  code: string
  circleId: string
  expiresAt: number // Unix timestamp in ms
  used: boolean
}

export interface AjoCircle {
  id: string
  name: string
  contributionMode: ContributionMode
  amountKobo: Kobo // Exact amount if 'fixed', or minimum floor if 'minimum'
  visibility: LedgerVisibility
  frequency: CycleFrequency
  currentCycle: number
  totalCycles: number
  nextPayoutDate: string
  nextDueDays: number
  members: CircleMember[]
}

export interface LoginPayload {
  email: string
  password: string
}

export interface RegisterPayload {
  fullName: string
  email: string
  password: string
  confirmPassword: string
}

export type TransactionType = 'contribution' | 'payout'
export type TransactionStatus = 'confirmed' | 'pending'

export interface LedgerTransaction {
  id: string
  circleId: string
  circleName: string
  memberId: string
  memberName: string
  type: TransactionType
  amountKobo: Kobo
  note?: string
  date: string
  status: TransactionStatus
}