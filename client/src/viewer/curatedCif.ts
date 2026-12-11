/**
 * Fetching a curated reference and moving it onto an observed pair.
 *
 * The transform comes from the WebAssembly module, which computed it from the
 * reference blob's coordinates. Those are the same numbers that are in the
 * .cif file -- build_reference_data.py copies Cartn_x/y/z across without
 * centering or normalising -- so the transform applies directly to the file
 * fetched here. wasm/verify-overlay.mjs checks exactly that, for every pair of
 * a structure, and reports the largest disagreement it finds.
 */

/**
 * One chain per residue of the reference, assigned in file order.
 *
 * The curated files are inconsistent about this: a pair taken from two chains
 * keeps them (DC in C, DG in D) while a pair taken from one chain has both
 * residues in it (U A 35 and U A 42). Coot draws bonds for the first kind and
 * not the second -- the atoms appear with nothing between them -- and a pair
 * whose two bases are the same letter is the most likely to have come from a
 * single chain, which is why this looked like a same-base problem.
 *
 * Splitting them restores the arrangement coot is happy with, and costs
 * nothing: the reference is display-only, and its chain names are not used for
 * anything else.
 */
import { MOORHEN_ASSETS } from './assets'

const REFERENCE_CHAINS = ['R', 'S', 'T', 'U']

/**
 * Chains for the second reference, so the two overlays never share a chain id.
 *
 * They are separate molecules, so coot would not actually confuse them, but
 * the ids are what the hover label and Moorhen's molecule list show, and two
 * molecules both calling their residues R and S are indistinguishable there.
 */
export const BODYFRAME_CHAINS = ['V', 'W', 'X', 'Y']

export interface Transform {
  /** Row-major 3x3. Row-vector convention, as in kabsch.hpp: v' = v * R + t. */
  r: number[]
  t: number[]
}

export function curatedUrl(subclass: string, reference: string): string {
  return `${MOORHEN_ASSETS}/curated/${subclass}/${reference}.cif`
}

/**
 * Rewrites the Cartn_x/y/z of every _atom_site row.
 *
 * Column positions are read from the loop header rather than assumed: the
 * curated files are all PyMOL output today, but a fixed index would fail
 * silently and invisibly if that ever changed, moving the overlay somewhere
 * wrong rather than failing.
 */
export function transformCif(
  text: string,
  tf: Transform,
  chains: string[] = REFERENCE_CHAINS
): string {
  const lines = text.split('\n')
  const tags: string[] = []
  let headerEnd = -1
  let inLoop = false

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim()
    if (line === 'loop_') {
      tags.length = 0
      inLoop = true
      continue
    }
    if (inLoop && line.startsWith('_atom_site.')) {
      tags.push(line)
      headerEnd = i
      continue
    }
    if (tags.length > 0 && line !== '' && !line.startsWith('_')) break
  }

  const x = tags.indexOf('_atom_site.Cartn_x')
  const y = tags.indexOf('_atom_site.Cartn_y')
  const z = tags.indexOf('_atom_site.Cartn_z')
  // The curated files carry a composite author chain -- "A_1_555", seven
  // characters, encoding the symmetry operation -- and no auth_seq_id column
  // at all. Coot works in author numbering, and on that input it placed the
  // atoms but drew no bonds between them. The pair extract, which writes a
  // short auth chain and a real auth_seq_id, bonds fine; this is the one
  // difference between them, so the chain is normalised on the way through.
  const authChain = tags.indexOf('_atom_site.auth_asym_id')
  const labelChain = tags.indexOf('_atom_site.label_asym_id')
  const labelSeq = tags.indexOf('_atom_site.label_seq_id')
  const chainOf = new Map<string, string>()
  if (x === -1 || y === -1 || z === -1 || headerEnd === -1) {
    throw new Error('curated file has no _atom_site coordinates')
  }

  const { r, t } = tf
  for (let i = headerEnd + 1; i < lines.length; i++) {
    const raw = lines[i]
    const trimmed = raw.trim()
    if (trimmed === '' || trimmed.startsWith('#') || trimmed.startsWith('_')) continue
    if (trimmed.startsWith('loop_') || trimmed.startsWith('data_')) break

    const fields = trimmed.split(/\s+/)
    if (fields.length !== tags.length) continue

    const px = Number(fields[x])
    const py = Number(fields[y])
    const pz = Number(fields[z])
    if (!Number.isFinite(px) || !Number.isFinite(py) || !Number.isFinite(pz)) continue

    const out = [0, 1, 2].map(
      (k) => px * r[k] + py * r[3 + k] + pz * r[6 + k] + t[k]
    )
    fields[x] = out[0].toFixed(3)
    fields[y] = out[1].toFixed(3)
    fields[z] = out[2].toFixed(3)

    if (labelChain !== -1 && labelSeq !== -1) {
      const key = `${fields[labelChain]}|${fields[labelSeq]}`
      let chain = chainOf.get(key)
      if (chain === undefined) {
        chain = chains[chainOf.size] ?? chains[0]
        chainOf.set(key, chain)
      }
      fields[labelChain] = chain
      if (authChain !== -1) fields[authChain] = chain
    } else if (authChain !== -1) {
      fields[authChain] = chains[0]
    }
    lines[i] = fields.join(' ')
  }

  return lines.join('\n')
}

/**
 * The two residue names of a curated pair, in the file's own order.
 *
 * That order is what the reference blob stores its two bases in, and it is not
 * always the order the file's *name* gives: 1724 of the 4718 curated files
 * list their residues the other way round. The names are what let the overlay
 * put like base on like, which the geometry cannot do on its own for a class
 * whose two bases share a kind.
 */
export function curatedResidues(text: string): [string, string] | null {
  const seen = new Set<string>()
  const comps: string[] = []
  for (const line of text.split('\n')) {
    if (!line.startsWith('ATOM') && !line.startsWith('HETATM')) continue
    const f = line.trim().split(/\s+/)
    const key = `${f[6]}|${f[8]}`
    if (seen.has(key)) continue
    seen.add(key)
    comps.push(f[5])
    if (comps.length === 2) return [comps[0], comps[1]]
  }
  return null
}

export async function fetchCurated(subclass: string, reference: string): Promise<string> {
  const response = await fetch(curatedUrl(subclass, reference))
  if (!response.ok) {
    throw new Error(`curated reference ${reference} is not available (${response.status})`)
  }
  return response.text()
}

export async function fetchAlignedReference(
  subclass: string,
  reference: string,
  tf: Transform
): Promise<string> {
  const response = await fetch(curatedUrl(subclass, reference))
  if (!response.ok) {
    throw new Error(`curated reference ${reference} is not available (${response.status})`)
  }
  return transformCif(await response.text(), tf)
}
