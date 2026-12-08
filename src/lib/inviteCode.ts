/** Same alphabet as the database: no 0/O, 1/I/L lookalikes. */
const CODE = /^[A-HJKMNP-Z2-9]{8}$/

/** Normalise what a user typed or what is in the URL ("k7p2-qx9m" → "K7P2QX9M"). Null if invalid. */
export function normaliseInviteCode(raw: string | undefined): string | null {
  const code = (raw ?? '').toUpperCase().replace(/[\s-]/g, '')
  return CODE.test(code) ? code : null
}

/** Display form: K7P2-QX9M. */
export function formatInviteCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`
}
