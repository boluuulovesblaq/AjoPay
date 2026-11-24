import type { AjoCircle, LedgerTransaction, RoomInviteToken } from '../types/ajo'
import { toKobo } from '../utils/money'

export const CURRENT_USER = {
  id: 'user-bolu',
  fullName: 'Boluwatife Odunlami',
  initials: 'BO',
}

export const MOCK_CIRCLES: AjoCircle[] = [
  {
    id: 'ajo-tech-bros',
    name: 'Lagos Devs Hardware Pool',
    contributionMode: 'fixed',
    amountKobo: toKobo(50_000),
    visibility: 'public',
    frequency: 'monthly',
    currentCycle: 3,
    totalCycles: 5,
    nextPayoutDate: 'Dec 15, 2026',
    nextDueDays: 4,
    members: [
      { id: 'm1', fullName: 'Tunde Bakare', initials: 'TB', role: 'member', payoutPosition: 1 },
      { id: 'm2', fullName: 'Chidinma Okafor', initials: 'CO', role: 'member', payoutPosition: 2 },
      { id: 'user-bolu', fullName: 'Boluwatife Odunlami', initials: 'BO', role: 'admin', payoutPosition: 3 },
      { id: 'm4', fullName: 'Daramola Adeyemi', initials: 'DA', role: 'member', payoutPosition: 4 },
      { id: 'm5', fullName: 'Zainab Musa', initials: 'ZM', role: 'member', payoutPosition: 5 },
    ],
  },
  {
    id: 'ajo-flex-target',
    name: 'Yaba Group Target Vault',
    contributionMode: 'minimum',
    amountKobo: toKobo(10_000),
    visibility: 'private',
    frequency: 'weekly',
    currentCycle: 2,
    totalCycles: 6,
    nextPayoutDate: 'Dec 22, 2026',
    nextDueDays: 6,
    members: [
      { id: 'r1', fullName: 'Seyi Ogunleye', initials: 'SO', role: 'admin', payoutPosition: 1 },
      { id: 'r2', fullName: 'Amaka Eze', initials: 'AE', role: 'member', payoutPosition: 2 },
      { id: 'user-bolu', fullName: 'Boluwatife Odunlami', initials: 'BO', role: 'member', payoutPosition: 3 },
    ],
  },
]

export const EXTERNAL_ROOMS: AjoCircle[] = [
  {
    id: 'ajo-unilag-founders',
    name: 'UNILAG Founders Weekly Pot',
    contributionMode: 'fixed',
    amountKobo: toKobo(25_000),
    visibility: 'public',
    frequency: 'weekly',
    currentCycle: 1,
    totalCycles: 4,
    nextPayoutDate: 'Dec 18, 2026',
    nextDueDays: 5,
    members: [
      { id: 'u1', fullName: 'Adaobi Nwosu', initials: 'AN', role: 'admin', payoutPosition: 1 },
      { id: 'u2', fullName: 'Segun Peters', initials: 'SP', role: 'member', payoutPosition: 2 },
    ],
  },
]

export const INITIAL_INVITE_TOKENS: RoomInviteToken[] = [
  {
    code: 'AJO-9910-X4',
    circleId: 'ajo-unilag-founders',
    expiresAt: Date.now() + 5 * 60 * 1000,
    used: false,
  },
]

export const MOCK_LEDGER: LedgerTransaction[] = [
  {
    id: 'tx-106',
    circleId: 'ajo-tech-bros',
    circleName: 'Lagos Devs Hardware Pool',
    memberId: 'm4',
    memberName: 'Daramola Adeyemi',
    type: 'contribution',
    amountKobo: toKobo(50_000),
    note: 'GTBank ref #8841',
    date: 'Nov 24, 2026',
    status: 'pending',
  },
  {
    id: 'tx-105',
    circleId: 'ajo-tech-bros',
    circleName: 'Lagos Devs Hardware Pool',
    memberId: 'user-bolu',
    memberName: 'Boluwatife Odunlami',
    type: 'payout',
    amountKobo: toKobo(200_000),
    note: 'Cycle 2 Payout',
    date: 'Nov 22, 2026',
    status: 'confirmed',
  },
  {
    id: 'tx-104',
    circleId: 'ajo-tech-bros',
    circleName: 'Lagos Devs Hardware Pool',
    memberId: 'user-bolu',
    memberName: 'Boluwatife Odunlami',
    type: 'contribution',
    amountKobo: toKobo(50_000),
    note: 'Cycle 3 Slot',
    date: 'Nov 20, 2026',
    status: 'confirmed',
  },
  {
    id: 'tx-103',
    circleId: 'ajo-flex-target',
    circleName: 'Yaba Group Target Vault',
    memberId: 'r1',
    memberName: 'Seyi Ogunleye',
    type: 'contribution',
    amountKobo: toKobo(45_000),
    date: 'Nov 18, 2026',
    status: 'confirmed',
  },
  {
    id: 'tx-102',
    circleId: 'ajo-flex-target',
    circleName: 'Yaba Group Target Vault',
    memberId: 'user-bolu',
    memberName: 'Boluwatife Odunlami',
    type: 'contribution',
    amountKobo: toKobo(30_000),
    note: 'Week 2 top-up',
    date: 'Nov 15, 2026',
    status: 'confirmed',
  },
]