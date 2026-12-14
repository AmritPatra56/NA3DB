import type { Annotation } from './types'

export type ColourMode = 'uniform' | 'class' | 'napasco'

export const COLOUR_MODE_LABEL: Record<ColourMode, string> = {
  uniform: 'Plain',
  class: 'By class',
  napasco: 'By NAPASCO',
}

/**
 * The two canonical Watson-Crick classes. They share one grey: the point is
 * that both recede, not that they are told apart from each other. Everything else is, by the nature of
 * the question being asked, the interesting part -- so these recede and the
 * rest stands out. Sent to the wasm, which partitions on it.
 */
export const CANONICAL = ['cWW_A-U', 'cWW_G-C']

/**
 * The protein ribbon, when it is shown.
 *
 * Pale, and the one warm colour in the viewer. The nucleic acid's ribbon is
 * white and the rods carry the annotation's own colours, so the protein has
 * to be told apart from the backbone without competing with the rods -- which
 * a saturated colour would, a ribosome's protein being most of what is on
 * screen. Lives here rather than in the viewer so that the button for it,
 * which is in the colour bar, can show the swatch without pulling Moorhen
 * into the first chunk.
 */
export const PROTEIN_COLOUR = '#f5e6a8'

const GREY = '#9ca3af'
const BLUE = '#0369a1'
const NEUTRAL = '#e5e7eb'
const PINK = '#ffb6c1'
const SLATE = '#334155'
/**
 * An unpaired base that is nonetheless inside a helix.
 *
 * Soft indigo, chosen to recede. The pink is the one worth looking at -- a
 * base genuinely on its own -- and this is its opposite: a position the
 * annotation could not call, sitting in a duplex with a partner across from
 * it. Far enough from the dark blue of a non-canonical pair not to be read as
 * one, and the same in both modes, since a base in no pair has no score for
 * the NAPASCO palette to say anything about.
 */
const INDIGO = '#a5b4fc'

const hex = (n: number) => Math.round(n).toString(16).padStart(2, '0')

/**
 * Light grey at 100 down to red at 0, so a structure reads at a glance: the
 * eye goes to the red, and the of-concern band below 5 is deepest.
 */
export function napascoColour(napasco: number): string {
  const t = Math.max(0, Math.min(1, napasco / 100))
  // #dc2626 at t=0 to #d1d5db at t=1.
  return `#${hex(220 + (209 - 220) * t)}${hex(38 + (213 - 38) * t)}${hex(38 + (219 - 38) * t)}`
}

/** Score at the middle of each band the wasm buckets into. */
const BAND_MIDPOINT: Record<string, number> = {
  band0: 2.5,
  band1: 15,
  band2: 37.5,
  band3: 62.5,
  band4: 87.5,
}

export const BAND_LABEL: Record<string, string> = {
  paired: 'a base pair',
  band0: '0–5, of concern',
  band1: '5–25',
  band2: '25–50',
  band3: '50–75',
  band4: '75–100',
  unscored: 'no score',
  canonical: 'cWW A–U, cWW G–C',
  noncanonical: 'every other class',
  other: 'not in a pair',
  duplexUnpaired: 'not in a pair, in a helix',
}

/**
 * The colour for a rule key returned by the wasm.
 *
 * "Not in a pair" is pink by class, where the rest of the palette is grey and
 * blue and pink cannot be mistaken for either.
 *
 * By NAPASCO it stays a pale neutral instead: that mode's ramp runs red to
 * light grey through pinkish midtones, so a pink here would read as a score
 * rather than as the absence of one.
 */
export function groupColour(key: string, mode: ColourMode = 'class'): string {
  if (key === 'canonical') return GREY
  if (key === 'noncanonical') return BLUE
  if (key === 'other') return mode === 'napasco' ? NEUTRAL : PINK
  if (key === 'duplexUnpaired') return INDIGO
  // Only rods are ever in this group, and only in plain mode, where the
  // residues keep coot's per-chain colours. A rod has to be visible against
  // all of those, so it is darker than anything else in this palette rather
  // than a colour that means something.
  if (key === 'paired') return SLATE
  const midpoint = BAND_MIDPOINT[key]
  return midpoint === undefined ? NEUTRAL : napascoColour(midpoint)
}

/**
 * A hex colour as the 0-255 triple Moorhen's vectors want.
 *
 * Its shader divides each channel by 256, so these are bytes, not fractions.
 */
export function rgb(hex: string): { r: number; g: number; b: number } {
  const n = parseInt(hex.replace('#', ''), 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

/** Groups worth showing in a legend, in the order they should read. */
export function legendKeys(mode: ColourMode, present: string[]): string[] {
  const order =
    mode === 'class'
      ? ['canonical', 'noncanonical', 'other', 'duplexUnpaired']
      : mode === 'uniform'
        ? ['paired', 'other', 'duplexUnpaired']
        : ['band0', 'band1', 'band2', 'band3', 'band4', 'unscored', 'other', 'duplexUnpaired']
  return order.filter((k) => present.includes(k))
}

/**
 * Base pairs beyond this and the whole-structure view is not drawn at all.
 *
 * A harder stop than the two limits above, and a different failure: those are
 * about the colour rule being too much to resolve, so the structure is still
 * shown, just plain. This is about the draw itself. Writing the model out of
 * the wasm, parsing it again in coot and tracing a polymer through every chain
 * of a ribosome takes minutes when it works at all -- and it spends those
 * minutes before failing, which reads as a hang rather than as a limit.
 *
 * It is kept beside the colour limits deliberately: all three are the same
 * kind of guard, and tuning them means looking at one file.
 *
 * The pair view is not subject to it. That is a separate extract of a few
 * hundred atoms, however large the structure it came from.
 */
export const DRAW_LIMIT = 5000

/**
 * Pairs in the model on screen, which is what the viewer actually has to draw.
 *
 * Not `base_pairs.length`, which counts every model: pairs in different models
 * are repeat observations of the same molecule, and only one model is ever
 * drawn, so the total would stop a structure that is comfortably drawable.
 */
export function pairsInModel(annotation: Annotation, model: number): number {
  const models = annotation.models ?? []
  if (models.length <= 1) return annotation.base_pairs.length
  return models.find((m) => m.model === model)?.base_pairs ?? annotation.base_pairs.length
}

export const tooLargeToDraw = (pairs: number) => pairs > DRAW_LIMIT
