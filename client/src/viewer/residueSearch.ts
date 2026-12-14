import type { BasePair, Residue } from './types'

/**
 * Finding a residue in the table.
 *
 * A pair is two residues, so the filter asks whether *either* of them is the
 * one being looked for. The query is read as three optional parts:
 *
 *   [chain '/'] [component] [sequence number]
 *
 *   33        residue 33 in any chain
 *   U33       residue 33, and it has to be a U
 *   U         every uridine (or every chain U -- see below)
 *   E/33      residue 33 of chain E
 *   E/U33     all three
 *   E/        every residue of chain E
 *
 * Each part that is given has to match exactly. Substring matching was the
 * other option and is worse here: searching for `33` would bring back 133,
 * 233 and 330, which on a ribosome is most of the table.
 *
 * The sequence number is the *trailing* run of digits, not the first one.
 * Modified nucleotides are named with leading digits -- 5MC, 1MA, 2MG -- so
 * splitting at the first digit would read `5MC33` as component 5, and splitting
 * on letters alone would not find it at all.
 */
export interface ResidueQuery {
  chain: string | null
  comp: string | null
  seq: string | null
  /**
   * Set when `comp` came from a bare token that carried no digits and no
   * slash, which could just as well have been a chain: `A` is both a chain
   * name and adenine. Such a token is tried as either rather than guessed at.
   */
  compOrChain: boolean
}

/** Null when there is nothing to filter on. */
export function parseResidueQuery(raw: string): ResidueQuery | null {
  const trimmed = raw.trim().toUpperCase()
  if (trimmed === '') return null

  const slash = trimmed.indexOf('/')
  const chain = slash === -1 ? null : trimmed.slice(0, slash).trim() || null
  const rest = slash === -1 ? trimmed : trimmed.slice(slash + 1).trim()

  // The lazy first group gives the trailing digits to the sequence number and
  // leaves everything before it as the component.
  const parts = /^(.*?)(\d*)$/.exec(rest)
  const comp = (parts?.[1] ?? '').trim() || null
  const seq = (parts?.[2] ?? '') || null

  if (chain === null && comp === null && seq === null) return null

  return { chain, comp, seq, compOrChain: slash === -1 && seq === null && comp !== null }
}

/** The chain the table shows, which is the one a query means. */
const chainOf = (r: Residue) => (r.auth_asym_id ?? r.label_asym_id ?? '').trim().toUpperCase()

// auth_seq_id is what a person reads off a structure and what the table
// shows; label_seq_id is the fallback for a residue that has no author
// numbering.
const seqOf = (r: Residue) => (r.auth_seq_id ?? r.label_seq_id ?? '').trim()

const compOf = (r: Residue) => (r.label_comp_id ?? '').trim().toUpperCase()

export function matchesResidue(residue: Residue, query: ResidueQuery): boolean {
  if (query.seq !== null && seqOf(residue) !== query.seq) return false
  if (query.chain !== null && chainOf(residue) !== query.chain) return false

  if (query.comp !== null) {
    const comp = compOf(residue)
    if (query.compOrChain) return comp === query.comp || chainOf(residue) === query.comp
    if (comp !== query.comp) return false
  }

  return true
}

/** Either residue of the pair being the one looked for is a match. */
export const pairMatchesResidue = (pair: BasePair, query: ResidueQuery): boolean =>
  matchesResidue(pair.residue_1, query) || matchesResidue(pair.residue_2, query)
