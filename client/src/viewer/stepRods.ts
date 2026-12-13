import { ntc_fill } from '../../../public/cana.js'

/**
 * Drawing the backbone: a rod per dinucleotide step and a spur per sugar.
 *
 * The shapes are Moorhen's vectors, the same ones the pair rods are made of
 * (rodVectors in StructureViewer), so the three read as one ladder: a rung
 * across the duplex between the glycosidic nitrogens, a spur from each
 * nitrogen across the sugar to C5', and a rod from C5' to C5' along the
 * backbone.
 *
 * Colour follows the page rather than inventing a scheme. A step is drawn in
 * two halves, each the DNATCO class colour of one nucleotide's conformation
 * (public/cana.js, the same halves the sequence map writes as a gradient), so
 * AA00 is one colour end to end and AB01 changes in the middle. A spur takes
 * the class colour its pucker belongs with: C3'-endo and its neighbours the
 * A colour, C2'-endo and its neighbours the B colour. The shallow crossings
 * east and west of those wells -- 1.1% of residues -- take neither, because
 * they are the ones worth noticing.
 */

export interface StepEnd {
  key: string
  chain: string
  seq: string
  comp: string | null
  pn: string | null
  p: number | null
  tau: number | null
}

export interface NtcStep {
  id: string
  name: string | null
  ntc: string | null
  cana: string | null
  confal: number | null
  rmsd: number | null
  golden: string | null
  ends: StepEnd[]
  from: [number, number, number] | null
  to: [number, number, number] | null
  label: string
}

export interface PuckerSpur extends StepEnd {
  tier: 'north' | 'south' | 'other'
  from: [number, number, number]
  to: [number, number, number]
  label: string
}

export interface NtcSteps {
  model: number
  steps: NtcStep[]
  spurs: PuckerSpur[]
  /** Steps with no C5' at one end, which is vanishingly rare. */
  unplaceable: number
  /** Consecutive steps along one chain, which draw as one curve. */
  runs: NtcStep[][]
}

/** Shared with the remover, so a redraw takes only these vectors away. */
export const STEP_ID = 'ntcstep-'

/**
 * Thinner than a rung (0.6). The rungs are the entry's annotation and should
 * stay the loudest thing in the view; these trace a backbone that the ribbon
 * already draws, and at equal weight the picture reads as a thicket.
 */
const STEP_RADIUS = 0.53
const SPUR_RADIUS = 0.38

/**
 * How many cylinders a step is drawn as.
 *
 * Moorhen's vectors are straight cylinders and nothing else -- no tube, no
 * sphere to round a joint, no tessellation to turn up -- so a smooth line
 * has to be made of short ones. Eight per step follows the backbone closely
 * enough that the corners at each sugar stop reading as corners.
 *
 * Past a few thousand steps it drops to one, which is a straight rod from
 * C5' to C5': by then the structure is too large for the
 * difference to be visible anyway, and eight times the geometry is not
 * worth paying for.
 */
const SAMPLES = 8
const SAMPLES_SMALL_ENOUGH = 2_000

/**
 * How far each cylinder runs past its own ends, in angstroms.
 *
 * Two cylinders meeting at an angle leave a wedge of nothing between their
 * flat caps. Overlapping them by about half a radius fills it, and at these
 * angles the overlap is invisible -- the same trick the rungs use to bury
 * their ends in the ribbon.
 */
const OVERLAP = 0.22

/**
 * Black for a pucker in neither well. It is the one place here that is not a
 * DNATCO colour, because the nine are spoken for and this has to stand out
 * from all of them; it wants revisiting against a dark background, where
 * black is the one colour that disappears.
 */
/**
 * The pucker tiers.
 *
 * North and south are DNATCO's A and B class colours, so a sugar and the
 * step beside it agree when the conformation is what the class implies.
 * The third is neither -- it marks the shallow crossings east and west of
 * the two wells, 1.1% of residues -- so it is the one colour here that is
 * not DNATCO's, and it has to be visible against whichever background the
 * page is wearing.
 */
export const puckerColour = (tier: 'north' | 'south' | 'other', dark = false) =>
  tier === 'other' ? (dark ? '#ffffff' : '#000000')
    : tier === 'north' ? vivid('#FFEBA1')
      : vivid('#C8CFFF')

export const PUCKER_COLOUR = {
  north: vivid('#FFEBA1'),
  south: vivid('#C8CFFF'),
  other: '#000000'
} as const

/**
 * Moorhen divides each component by 256, so they are 0-255 and there is no
 * alpha. Written in 0-1 they come out as near-black, which on this
 * background is indistinguishable from not having drawn them at all.
 */
/**
 * The same colour, as it has to be to survive being lit.
 *
 * DNATCO's nine were chosen as flat fills behind text on a white page, so
 * several of them are very pale -- #FFEBA1 for A-form, #C8CFFF for B --
 * and a lit cylinder washes a pale fill out to something near white. The
 * hue is the part that carries the meaning and is kept exactly; only the
 * saturation and the lightness are pushed, so the rods still read as the
 * same colours the sequence map uses, and a palette change on the page
 * still arrives here on its own.
 *
 * A grey has no hue to keep -- "no NtC class" is #F2F2F2 -- so it is only
 * taken down to a mid grey, which is visible against both the ribbon and
 * the background.
 */
export function vivid(hex: string): string {
  const n = parseInt(hex.replace('#', ''), 16)
  const r = ((n >> 16) & 255) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))

  let h = 0
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
  }

  // A third of the way down towards 0.62, not all the way to it. The point
  // is a colour that survives being lit, not a different colour: taken to
  // the floor, A-form's pale yellow arrived as amber and no longer matched
  // the swatch beside it on the page. A third is enough to stop the wash-out
  // and still read as the same colour.
  //
  // Lightness also has to be left room because the palette uses it to tell
  // two colours of one hue apart -- B-form is pale blue and BII dark blue --
  // and flattening both would make the commonest pair in DNA one colour.
  const wantS = d === 0 ? 0 : Math.max(s, 0.85)
  const wantL = d === 0 ? 0.71 : l > 0.62 ? 0.62 + (l - 0.62) * 0.65 : l

  const c = (1 - Math.abs(2 * wantL - 1)) * wantS
  const x = c * (1 - Math.abs((h % 2) - 1))
  const m = wantL - c / 2
  const sector = Math.floor(((h % 6) + 6) % 6)
  const [rr, gg, bb] = [
    [c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]
  ][sector]
  const byte = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, '0')
  return `#${byte(rr)}${byte(gg)}${byte(bb)}`
}

const rgb = (hex: string) => {
  const n = parseInt(hex.replace('#', ''), 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

const mid = (
  a: [number, number, number],
  b: [number, number, number]
): [number, number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]

type Point = [number, number, number]

/**
 * A point on the Catmull-Rom curve through four control points, at `t`
 * along the middle pair. The curve passes through every control point,
 * which matters here: the phosphates are measurements and the line should
 * go through them rather than near them.
 */
function spline(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const t2 = t * t
  const t3 = t2 * t
  const out = [0, 0, 0]
  for (let i = 0; i < 3; i++) {
    out[i] = 0.5 * (
      2 * p1[i] +
      (-p0[i] + p2[i]) * t +
      (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 +
      (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3
    )
  }
  return out as Point
}

/** The same segment, grown by `by` angstroms at each end along its axis. */
function grown(from: Point, to: Point, by: number): [Point, Point] {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]]
  const length = Math.hypot(d[0], d[1], d[2])
  if (length === 0) return [from, to]
  const unit = d.map((v) => (v / length) * by)
  return [
    [from[0] - unit[0], from[1] - unit[1], from[2] - unit[2]],
    [to[0] + unit[0], to[1] + unit[1], to[2] + unit[2]]
  ]
}

function cylinder(
  id: string,
  from: [number, number, number],
  to: [number, number, number],
  colour: string,
  radius: number,
  label: string
) {
  const c = rgb(colour)
  return {
    coordsMode: 'points' as const,
    labelMode: 'none' as const,
    labelText: label,
    drawMode: 'cylinder' as const,
    arrowMode: 'none' as const,
    xFrom: from[0],
    yFrom: from[1],
    zFrom: from[2],
    xTo: to[0],
    yTo: to[1],
    zTo: to[2],
    cidFrom: '',
    cidTo: '',
    molFromUniqueId: '',
    molToUniqueId: '',
    uniqueId: `${STEP_ID}${id}`,
    vectorColour: c,
    textColour: c,
    radius,
    customTags: [],
  }
}

/** What the hover text says about a step, and the panel after it. */
export function stepLabel(step: NtcStep): string {
  const parts = [step.label, step.ntc ?? 'unassigned']
  if (step.confal !== null) parts.push(`confal ${step.confal}`)
  return parts.join(' · ')
}

export function spurLabel(spur: PuckerSpur): string {
  const parts = [`${spur.chain}/${spur.comp}${spur.seq}`, spur.pn ?? 'no pucker']
  if (spur.p !== null) parts.push(`P ${spur.p}°`)
  if (spur.tau !== null) parts.push(`τ ${spur.tau}°`)
  return parts.join(' · ')
}

/**
 * Every vector for one model's backbone.
 *
 * A step becomes two cylinders meeting at its midpoint rather than one,
 * because the two nucleotides of a step can be in different conformations
 * and the join is where that is said. Where both halves agree the seam is
 * invisible and it reads as a single rod.
 */
export function stepVectors(steps: NtcSteps, dark = false) {
  const out = []

  const samples = steps.steps.length > SAMPLES_SMALL_ENOUGH ? 1 : SAMPLES

  for (const run of steps.runs) {
    // The curve needs a point either side of each pair it draws between.
    // At the ends of a run there is none, so the end point stands in for
    // it, which starts and finishes the line straight along the backbone
    // rather than letting it overshoot.
    const points: Point[] = [run[0].from as Point, ...run.map((s) => s.to as Point)]

    run.forEach((step, k) => {
      const [first, second] = ntc_fill(step.ntc ?? 'NANT').map(vivid)
      const text = stepLabel(step)
      const p0 = points[k - 1] ?? points[k]
      const p1 = points[k]
      const p2 = points[k + 1]
      const p3 = points[k + 2] ?? points[k + 1]

      if (samples === 1) {
        const centre = mid(p1, p2)
        out.push(cylinder(`${step.id}a`, p1, centre, first, STEP_RADIUS, text))
        out.push(cylinder(`${step.id}b`, centre, p2, second, STEP_RADIUS, text))
        return
      }

      let previous = p1
      for (let i = 1; i <= samples; i++) {
        const t = i / samples
        const point = spline(p0, p1, p2, p3, t)
        // The colour changes at the middle of the step, where the two
        // nucleotides meet: the first half is the first one's conformation.
        const [from, to] = grown(previous, point, OVERLAP)
        out.push(cylinder(`${step.id}-${i}`, from, to,
                          t <= 0.5 ? first : second, STEP_RADIUS, text))
        previous = point
      }
    })
  }

  for (const spur of steps.spurs) {
    out.push(cylinder(`s${spur.key}`, spur.from, spur.to, puckerColour(spur.tier, dark),
                      SPUR_RADIUS, spurLabel(spur)))
  }

  return out
}
