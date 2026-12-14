/**
 * Whether the app shows the alternative scoring definitions.
 *
 * NAPAIR scores every pair three ways. The frame definition is the original —
 * the average of two one-sided superpositions, aggregated as 1/sqrt(sum of
 * squares) — and is what the app calls NAPASCO and RMSD. The other two are
 * bodyframe_trimgeo (RMSD_tgm, NAPASCO_tgm) and its holdout-radius
 * recalibration (NAPASCO_hor), which share a geometry and a nearest reference
 * of their own.
 *
 * With this false the app shows and exports the frame definition only: no
 * extra table columns, no NAPASCO_hor global, no second curated overlay in the
 * viewer, and nothing about them in the downloaded CSV, JSON or mmCIF.
 *
 * A switch rather than a deletion, deliberately. Everything behind it still
 * works: the C++ computes all three on every run, the wasm reports all three,
 * the types describe all three and the verifiers check all three. Only the
 * surfacing is gated, so turning them back on is this one line.
 *
 * Note what it does NOT change: the document `annotate` returns, which is held
 * byte-identical to the native tool's by wasm/verify.mjs and so cannot carry
 * fewer fields. The filtering happens on the way out to a file, which is where
 * the question "what should this download contain" belongs anyway.
 */
export const SHOW_ALT_METRICS = false

/**
 * The `_ndb_base_pair_validation` columns that belong to the other two
 * definitions, exactly as NAPAIR_C spells them.
 */
const ALT_MMCIF_COLUMNS = [
  'napair_rmsd_bodyframe',
  'napasco_bodyframe_metric',
  'napasco_bodyframe_annotation',
  'nearest_curated_BP_bodyframe',
  'napasco_hor_metric',
  'napasco_hor_annotation',
]

const VALIDATION_TAG = '_ndb_base_pair_validation.'

/** Split one mmCIF row into fields, keeping quoted values whole. */
const fields = (line: string) => line.match(/'[^']*'|"[^"]*"|\S+/g) ?? []

/**
 * The annotated mmCIF with the other two definitions' columns removed.
 *
 * Text surgery on NAPAIR_C's own output, because that is the only place it can
 * happen: the document comes out of the wasm byte-identical to what
 * `napair-annotate -o` writes, and that identity is the thing verify.mjs
 * checks. Narrowing it there would make the check meaningless; narrowing it
 * here leaves the archival document intact and changes only what this app
 * hands the user.
 *
 * Deliberately conservative. It touches one loop, identified by its tags, and
 * if anything about that loop is not as expected — a row whose field count
 * disagrees with the header, a column that is not there — it returns the
 * document untouched rather than writing a damaged one.
 */
export function stripAltMetrics(mmcif: string): string {
  if (SHOW_ALT_METRICS) return mmcif

  const lines = mmcif.split('\n')
  const first = lines.findIndex((l) => l.startsWith(VALIDATION_TAG))
  if (first === -1) return mmcif

  let last = first
  while (last + 1 < lines.length && lines[last + 1].startsWith(VALIDATION_TAG)) last += 1

  const tags = lines.slice(first, last + 1).map((l) => l.trim().slice(VALIDATION_TAG.length))
  const drop = ALT_MMCIF_COLUMNS.map((name) => tags.indexOf(name))
  // Every column has to be found, or this is not the loop this was written
  // against and the safe thing is to leave it alone.
  if (drop.some((i) => i === -1)) return mmcif
  const keep = tags.map((_, i) => !drop.includes(i))

  const out = lines.slice(0, first)
  for (let i = 0; i < tags.length; i++) {
    if (keep[i]) out.push(VALIDATION_TAG + tags[i])
  }

  // The rows run until the loop ends. mmCIF ends a loop with a blank line, a
  // comment line or the start of the next item, and this document uses a
  // blank line -- which, counted as a row, has no fields and looked like a
  // malformed one.
  let row = last + 1
  for (; row < lines.length; row++) {
    const line = lines[row]
    if (
      line.trim() === '' ||
      line.startsWith('#') ||
      line.startsWith('_') ||
      line.trim() === 'loop_'
    )
      break
    const parts = fields(line)
    if (parts.length !== tags.length) return mmcif
    out.push(parts.filter((_, i) => keep[i]).join(' '))
  }

  return out.concat(lines.slice(row)).join('\n')
}

/**
 * The annotation document with the other two definitions' fields removed.
 *
 * A copy: the object this is given is the one the table and the viewer are
 * rendering from, and a download must not reach into it.
 */
export function stripAltMetricsJson<T>(annotation: T): T {
  if (SHOW_ALT_METRICS) return annotation
  return JSON.parse(
    JSON.stringify(annotation, (key, value) =>
      key === 'bodyframe' || key === 'hor' ? undefined : value
    )
  ) as T
}
