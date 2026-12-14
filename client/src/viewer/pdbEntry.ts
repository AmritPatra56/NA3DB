/**
 * Getting an entry's mmCIF by its PDB ID.
 *
 * Two sources, tried in this order:
 *
 * 1. NA3DB's own annotated files, at /cif/<ID>.cif, which is where
 *    `VITE_NAPAIR_PRECALCULATED` points by default. These hold the structure,
 *    DNATCO's conformers and NApair's pairs together, so the viewer shows
 *    what the tables show. A 404 falls through: the server serves them only
 *    when CIF_DIR names a directory it can find.
 * 2. RCSB, which serves every entry at `files.rcsb.org/download/<ID>.cif`
 *    with `Access-Control-Allow-Origin: *`, so the fetch is allowed even
 *    though the page is cross-origin isolated for Moorhen's sake.
 *
 * Fetching by ID is a network request, which choosing a local file is not:
 * a file the user picks is still read in the tab and never leaves it.
 */

// NA3DB serves the annotated files the database was loaded from at /cif/<ID>.cif
// (server.js, CIF_DIR). That is the first place to look: same coordinates,
// same pairs, no second annotation run and no round trip to RCSB.
const configured = (import.meta.env.VITE_NAPAIR_PRECALCULATED ?? '/cif').trim()

/** Where the precalculated mmCIF files live; '' when there is no such directory. */
const PRECALCULATED =
  configured === '' ? '' : configured.endsWith('/') ? configured : `${configured}/`

export const hasPrecalculated = PRECALCULATED !== ''

// A PDB ID is four characters beginning with 1-9. RCSB's extended form
// (pdb_00006ros) is accepted too and reduced to the four that files.rcsb.org
// is keyed on.
const CLASSIC = /^[1-9][a-z0-9]{3}$/i
const EXTENDED = /^pdb_0000([1-9][a-z0-9]{3})$/i

/** The ID in the form the servers expect, or null if it is not one. */
export function normaliseEntryId(raw: string): string | null {
  const trimmed = raw.trim()
  if (CLASSIC.test(trimmed)) return trimmed.toUpperCase()
  const extended = EXTENDED.exec(trimmed)
  return extended === null ? null : extended[1].toUpperCase()
}

export interface FetchedEntry {
  text: string
  filename: string
  /** True when it came from the precalculated directory rather than RCSB. */
  precalculated: boolean
  /** The assembly that was built, "none" where the file names none. */
  assembly?: string | null
  /** Chains added to the deposited coordinates to build it. */
  copies?: number
  /** Why the assembly was not built, when it was too big to be worth it. */
  tooBig?: string | null
}

/**
 * Reads the body, reporting bytes as they arrive.
 *
 * Deliberately a count and not a percentage: RCSB serves the mmCIF
 * gzip-encoded — 13 MB on the wire for 7AS5's 69 MB — so `Content-Length` is
 * the compressed size while the stream yields decompressed bytes. A fraction
 * built from that header would pass 100% and keep going.
 */
async function read(response: Response, onProgress: (bytes: number) => void): Promise<string> {
  if (response.body === null) return response.text()

  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let bytes = 0

  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    bytes += value.length
    onProgress(bytes)
  }

  // Joined and decoded in one pass rather than chunk by chunk: a multi-byte
  // character can straddle a chunk boundary, which a plain per-chunk decode
  // would turn into two replacement characters.
  const joined = new Uint8Array(bytes)
  let at = 0
  for (const chunk of chunks) {
    joined.set(chunk, at)
    at += chunk.length
  }
  return new TextDecoder().decode(joined)
}

export async function fetchEntry(
  id: string,
  onProgress: (bytes: number) => void = () => {},
  // Which molecule to ask for: the biological unit, as the page's 2D draws
  // it, or the coordinates as deposited. Only this site's own library can
  // build an assembly; RCSB serves the file and nothing else.
  assembly: string | null = '1'
): Promise<FetchedEntry> {
  if (PRECALCULATED !== '') {
    const ask = assembly === null ? '' : `?assembly=${encodeURIComponent(assembly)}`
    const response = await fetch(`${PRECALCULATED}${id}.cif${ask}`)
    if (response.ok) {
      return {
        text: await read(response, onProgress),
        filename: `${id}.cif`,
        precalculated: true,
        // What the server made of the request, for the panel to report.
        assembly: response.headers.get('X-Assembly'),
        copies: Number(response.headers.get('X-Assembly-Copies') ?? 0),
        tooBig: response.headers.get('X-Assembly-Skipped'),
      }
    }
    // Anything other than a plain miss is worth reporting rather than hiding
    // behind a fallback that silently takes longer.
    if (response.status !== 404) {
      throw new Error(`the precalculated library returned ${response.status} for ${id}`)
    }
  }

  const response = await fetch(`https://files.rcsb.org/download/${id}.cif`)
  if (response.status === 404) throw new Error(`RCSB has no entry ${id}`)
  if (!response.ok) throw new Error(`RCSB returned ${response.status} for ${id}`)

  return {
    text: await read(response, onProgress),
    filename: `${id}.cif`,
    precalculated: false,
  }
}
