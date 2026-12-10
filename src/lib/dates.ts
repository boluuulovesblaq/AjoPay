const shortDate = new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short' })

/** "14 Dec". */
export const formatShortDate = (iso: string) => shortDate.format(new Date(iso))
