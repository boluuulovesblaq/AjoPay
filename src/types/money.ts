/** Integer amount in kobo (100 kobo = ₦1). Matches `bigint` kobo columns in the database. Never a float. */
export type Kobo = number & { readonly __brand: 'Kobo' }
