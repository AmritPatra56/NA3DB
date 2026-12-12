import { ntc_fill } from '../../../public/cana.js'

/**
 * Drawing the backbone: a rod per dinucleotide step and a spur per sugar.
 *
 * The shapes are Moorhen's vectors, the same ones the pair rods are made of
 * (rodVectors in StructureViewer), so the three read as one ladder: a rung
 * across the duplex between the glycosidic nitrogens, a spur from each
 * nitrogen out to that residue's own phosphate, and a rod from phosphate to
 * phosphate along the backbone.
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
  /** Steps with no phosphate at one end: a 5' terminus, or a chain break. */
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
const STEP_RADIUS = 0.42
const SPUR_RADIUS = 0.3

/**
 * How many cylinders a step is drawn as.
 *
 * Moorhen's vectors are straight cylinders and nothing else -- no tube, no
 * sphere to round a joint, no tessellation to turn up -- so a smooth line
 * has to be made of short ones. Eight per step follows the backbone closely
 * enough that the corners at the phosphates stop reading as corners.
 *
 * Past a few thousand steps it drops to one, which is a straight rod from
 * phosphate to phosphate: by then the structure is too large for the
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
export const PUCKER_COLOUR = {
  north: '#FFEBA1',
  south: '#C8CFFF',
  other: '#000000'
} as const

/**
 * Moorhen divides each component by 256, so they are 0-255 and there is no
 * alpha. Written in 0-1 they come out as near-black, which on this
 * background is indistinguishable from not having drawn them at all.
 */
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
export function stepVectors(steps: NtcSteps) {
  const out = []

  const samples = steps.steps.length > SAMPLES_SMALL_ENOUGH ? 1 : SAMPLES

  for (const run of steps.runs) {
    // The curve needs a point either side of each pair it draws between.
    // At the ends of a run there is none, so the end point stands in for
    // it, which starts and finishes the line straight along the backbone
    // rather than letting it overshoot.
    const points: Point[] = [run[0].from as Point, ...run.map((s) => s.to as Point)]

    run.forEach((step, k) => {
      const [first, second] = ntc_fill(step.ntc ?? 'NANT')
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
    out.push(cylinder(`s${spur.key}`, spur.from, spur.to, PUCKER_COLOUR[spur.tier],
                      SPUR_RADIUS, spurLabel(spur)))
  }

  return out
}
