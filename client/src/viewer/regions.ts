import type { Annotation, PairRod, PairRods, Residue } from './types'
import { CANONICAL, groupColour } from './colouring.ts'

/**
 * Regions of interest: where the pairs a colour mode is pointing at are
 * clustered in space rather than scattered.
 *
 * A rod says one thing about one pair. Twenty rods of the same colour sitting
 * together say something the individual rods do not — that this part of the
 * molecule is where the non-canonical pairing is, or where the scores fall
 * down. That is a property of a neighbourhood, so it is found by clustering in
 * space and drawn as a volume over it.
 *
 * Clustering is single-linkage on rod midpoints: two rods are in the same
 * region if they are within `cutoff` of each other, and regions smaller than
 * `minSize` are dropped as noise rather than drawn. Single-linkage because the
 * shape being looked for is "a connected run of them", which is what it finds;
 * it will happily produce a long thin region following a helix, and that is
 * the right answer for a stretch of non-canonical pairs.
 */
export interface Region {
  /**
   * What the region was found from. Only its length is used outside this
   * file -- it is how regions are ranked when there are more than can be
   * drawn -- but it is the honest measure of "how big is this region".
   */
  rods: PairRod[]
  /**
   * The residues the envelope is cut from.
   *
   * Carried on the region rather than looked up from the rods afterwards,
   * because a helix region holds residues no rod points at: the positions
   * where a pair should be and the annotation has none.
   */
  residues: Residue[]
  /**
   * Stretches of a chain to include whole, by number.
   *
   * For a run of residues that is known by its bounds rather than by having
   * a `Residue` for each one. A hairpin's loop is the case: it is everything
   * between the two ends of the closing pair, and some of what is in there
   * may not be in the annotation at all -- 1EHZ's hypermodified 34 and 37 are
   * in neither `base_pairs` nor `unpaired`, so a loop assembled by looking
   * each position up comes out with holes in it.
   */
  spans?: Array<{ chain: string; from: number; to: number }>
}

/**
 * What a region can be made of.
 *
 * Deliberately not the colour mode. Regions started out as "cluster whatever
 * the current colouring is pointing at", which tied two unrelated questions
 * together: it put low-NAPASCO regions out of reach unless the rods were
 * coloured by score, and left plain with no regions at all although the
 * clustering has nothing to do with how anything is coloured. Each kind reads
 * the rods' own fields -- `class`, `napasco`, or being a stub -- none of which
 * depend on the mode, so all three are available in all three modes.
 */
export type RegionKind =
  | 'helix'
  | 'hairpin'
  | 'triple'
  | 'quadruplex'
  | 'noncanonical'
  | 'lowScore'
  | 'unpaired'

export const REGION_KINDS: RegionKind[] = [
  'helix',
  'hairpin',
  'triple',
  'quadruplex',
  'noncanonical',
  'lowScore',
  'unpaired',
]

export const REGION_KIND_LABEL: Record<RegionKind, string> = {
  helix: 'Helix',
  hairpin: 'Loops',
  triple: 'Triplets',
  quadruplex: 'Quadruplex',
  noncanonical: 'Non-canonical',
  lowScore: 'Low NAPASCO',
  // Not "Unpaired", which is what the annotation calls every base it did not
  // put in a pair and so covers two different things. This kind is only one
  // of them: see `unpairedInHelix`.
  unpaired: 'Single-stranded',
}

/**
 * The label mid-sentence, for the breakdown in the line under the picker.
 *
 * Spelled out rather than lower-casing the label, which would turn NAPASCO
 * into napasco.
 */
export const REGION_KIND_SHORT: Record<RegionKind, string> = {
  helix: 'helix',
  hairpin: 'hairpin loop',
  triple: 'triples',
  quadruplex: 'quadruplex',
  noncanonical: 'non-canonical',
  lowScore: 'low NAPASCO',
  unpaired: 'single-stranded',
}

/** What each kind is a cluster *of*, for the line under the picker. */
export const REGION_KIND_NOUN: Record<RegionKind, string> = {
  helix: 'pairs',
  hairpin: 'loops',
  triple: 'triples',
  quadruplex: 'tetrads',
  noncanonical: 'pairs',
  lowScore: 'pairs',
  unpaired: 'bases',
}

/**
 * The colour each kind's envelope is drawn in.
 *
 * Fixed, not `groupColour(group, colourMode)` as the rods are. A kind now
 * outlives the mode it used to be implied by, and the envelope has to say
 * which kind it is whatever the rods happen to be coloured by -- so each takes
 * the colour it has in the mode that names it: non-canonical blue from class,
 * of-concern red from NAPASCO, unpaired pink from class. The pale neutral
 * NAPASCO gives an unpaired base is right for a rod and useless for a
 * translucent surface over a white ribbon.
 *
 * The three structural kinds have no colour to take: none of them is a
 * property of any one pair, so no mode gives their rods a group of their own,
 * and the grey the canonical ones wear is there precisely to recede. They get
 * the hues the rest of this palette leaves free, as far apart from each other
 * as three hues can be, since they are the ones most likely to be up together.
 */
export const REGION_KIND_COLOUR: Record<RegionKind, string> = {
  helix: '#d0ffe1',
  hairpin: '#0d9488',
  triple: '#7c3aed',
  quadruplex: '#eae30c',
  noncanonical: groupColour('noncanonical'),
  lowScore: groupColour('band0'),
  unpaired: groupColour('other', 'class'),
}

/**
 * The score below which a pair is worth clustering: bands 0 and 1 together.
 *
 * Of concern is under 5, and on its own it is too sparse to find much; 25 is
 * where the wasm's next band ends, so this is "the two lowest bands" rather
 * than a threshold invented here.
 */
const LOW_SCORE = 10

/** For the kinds that have no use for `inHelix`, so none of them builds one. */
const EMPTY_IN_HELIX: UnpairedInHelix = { all: new Set(), facing: new Set() }

/**
 * A rod, with a note of which id space its `annotation_id` belongs to.
 *
 * A rod's id indexes `base_pairs` and a stub's indexes `unpaired`, and both
 * counts start at 1, so the two overlap and a lookup in the wrong map returns
 * a real but unrelated residue. Everywhere else that is handled by a region
 * being all of one sort; `lowScore` is the exception, so the stubs it takes
 * in carry the mark and `regionResidues` reads it.
 */
export type Candidate = PairRod & { unpairedId?: true }

/**
 * The rods a kind is built from, which is also what the picker counts.
 *
 * `inHelix` is required rather than optional although only one kind reads it:
 * what the picker counts and what the regions are made of have to be the same
 * set, and an argument that can be left out is one that will be, in one of
 * the two places. `unpairedInHelix` is what produces it.
 */
export function regionCandidates(
  kind: RegionKind,
  rods: PairRods,
  inHelix: UnpairedInHelix
): Candidate[] {
  switch (kind) {
    case 'helix':
    case 'hairpin':
      // The pairs a helix can be *seeded* from, and a hairpin is a helix. A
      // run picks up others as it goes, so this is a floor on what is
      // available, not the set that ends up in the regions.
      return rods.rods.filter((rod) => CANONICAL.includes(rod.class))
    case 'noncanonical':
      // `class` is the whole key -- "cWW_A-U", not "cWW" -- which is what
      // CANONICAL is written in and what the wasm's own grouping compares
      // against. `subclass` is that key plus an orientation digit and is not
      // part of this question.
      return rods.rods.filter((rod) => !CANONICAL.includes(rod.class))
    case 'triple':
    case 'quadruplex':
      // Both are about a residue being in more than one pair, so what they
      // have to work with is the pairs that share a residue with another.
      // Like the helix seeds this is a floor, not the answer: the geometry
      // below throws most of these out.
      return sharedResiduePairs(rods)
    case 'lowScore':
      // The pairs that scored badly, and the positions where a pair is
      // missing altogether -- two residues facing each other across the
      // register of a helix that the annotation called neither of. Those are
      // the same question asked twice: this part of the model does not have
      // the pairing it should. A score of zero and no score at all belong
      // together, and keeping them apart put the worst positions in a
      // structure outside the one kind that is for looking at exactly that.
      return [
        ...rods.rods.filter((rod) => rod.napasco !== null && rod.napasco < LOW_SCORE),
        ...rods.stubs
          .filter((stub) => inHelix.facing.has(stub.annotation_id))
          .map((stub): Candidate => ({ ...stub, unpairedId: true })),
      ]
    case 'unpaired':
      // The single-stranded ones only. A base the annotation left unpaired
      // inside a duplex is not what this kind is for, and with both in it the
      // regions came out wherever the annotation was thin rather than where
      // the chain is actually on its own.
      return rods.stubs.filter((stub) => !inHelix.all.has(stub.annotation_id))
  }
}

/**
 * Where to find the residues behind one of a kind's rods.
 *
 * A rod and a stub both carry an `annotation_id`, and they are **not the same
 * id space**: a rod's indexes `base_pairs`, a stub's indexes `unpaired`, and
 * both counts start at 1, so the two overlap and a lookup in the wrong map
 * silently returns a real but unrelated residue. Choosing the map by kind,
 * here, is what keeps that from being possible -- a region is all of one kind,
 * so there is never a reason to ask both.
 */
export function regionResidues(
  kind: RegionKind,
  annotation: Annotation
): (rod: Candidate) => Residue[] {
  const stubs = new Map(annotation.unpaired.map((u) => [u.id, u.residue]))
  const pairs = new Map(annotation.base_pairs.map((p) => [p.annotation_id, p]))
  // By kind for the kinds that are all of one sort, and by the rod's own mark
  // for the one that is not: `lowScore` holds pairs *and* the positions where
  // a pair is missing, so the two id spaces meet in one region and the map
  // can only be chosen per rod. Never guessed -- a rod with no mark is a
  // pair, because that is what every rod from the wasm is.
  return (rod) => {
    if (kind === 'unpaired' || rod.unpairedId === true) {
      const residue = stubs.get(rod.annotation_id)
      return residue === undefined ? [] : [residue]
    }
    const pair = pairs.get(rod.annotation_id)
    return pair === undefined ? [] : [pair.residue_1, pair.residue_2]
  }
}

const midpoint = (rod: PairRod): [number, number, number] => [
  (rod.from[0] + rod.to[0]) / 2,
  (rod.from[1] + rod.to[1]) / 2,
  (rod.from[2] + rod.to[2]) / 2,
]

/**
 * Single-linkage clusters of anything with a position.
 *
 * Bucketed into a grid of `cutoff`-sized cells so that each item is only
 * compared with the items in the 27 cells around it, rather than with all of
 * them: a ribosome's model can carry a couple of thousand rods, and the
 * all-pairs version of this is the one thing here that would be felt.
 *
 * Over items rather than over rods because the unit being clustered is not
 * always a rod: a triple is clustered by its hub and a tetrad by its centre,
 * and both want `minSize` counted in triples and tetrads rather than in the
 * rods they happen to be made of.
 */
function clusterPoints<T>(
  items: T[],
  pos: (item: T) => Vec,
  cutoff: number,
  minSize: number
): T[][] {
  if (items.length === 0) return []

  const mids = items.map(pos)
  const cell = (p: Vec) =>
    `${Math.floor(p[0] / cutoff)},${Math.floor(p[1] / cutoff)},${Math.floor(p[2] / cutoff)}`

  const grid = new Map<string, number[]>()
  mids.forEach((p, i) => {
    const key = cell(p)
    const bucket = grid.get(key)
    if (bucket === undefined) grid.set(key, [i])
    else bucket.push(i)
  })

  // Union-find, flattening as it goes.
  const parent = items.map((_, i) => i)
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]]
      i = parent[i]
    }
    return i
  }
  const union = (a: number, b: number) => {
    const ra = find(a)
    const rb = find(b)
    if (ra !== rb) parent[rb] = ra
  }

  const cut2 = cutoff * cutoff
  mids.forEach((p, i) => {
    const [cx, cy, cz] = [p[0], p[1], p[2]].map((c) => Math.floor(c / cutoff))
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          for (const j of grid.get(`${cx + dx},${cy + dy},${cz + dz}`) ?? []) {
            if (j <= i) continue
            const q = mids[j]
            const d0 = p[0] - q[0]
            const d1 = p[1] - q[1]
            const d2 = p[2] - q[2]
            if (d0 * d0 + d1 * d1 + d2 * d2 <= cut2) union(i, j)
          }
        }
      }
    }
  })

  const members = new Map<number, number[]>()
  items.forEach((_, i) => {
    const root = find(i)
    const list = members.get(root)
    if (list === undefined) members.set(root, [i])
    else list.push(i)
  })

  return (
    [...members.values()]
      .filter((list) => list.length >= minSize)
      .map((list) => list.map((i) => items[i]))
      // Biggest first, so a limit on how many to draw keeps the ones that matter.
      .sort((a, b) => b.length - a.length)
  )
}

/** Single-linkage clusters of rods, by the midpoint of each. */
export function clusterRods(
  rods: PairRod[],
  cutoff: number,
  minSize: number
): Array<{ rods: PairRod[] }> {
  return clusterPoints(rods, midpoint, cutoff, minSize).map((rods) => ({ rods }))
}

/* ------------------------------------------------------------------ helices
 *
 * A helix is not a cluster, and clustering cannot find one.
 *
 * The other three kinds ask "are these pairs near each other in space", which
 * is the right question for them and the wrong one here: a helix and the
 * helix stacked coaxially on top of it are as near each other as two steps of
 * one helix, and single-linkage would hand back both as one region. What
 * makes a helix a helix is *register* -- pair (a, b) is followed by
 * (a+1, b-1), the two strands running against each other -- so that is what
 * is chased here, with the geometry used only to check the answer.
 *
 * Tolerances, which is what the "likely" is doing in the name:
 *
 *   * a run is *seeded* from a canonical pair and must stay mostly canonical,
 *     but any class may sit inside one. Real helices carry wobbles, sheared
 *     pairs and the odd mis-annotation, and a definition that broke at the
 *     first of them would find almost nothing;
 *   * the step may skip a residue or two on either strand, which is a bulge
 *     or a small internal loop rather than the end of the helix;
 *   * a step whose pair the annotation does not have at all is taken anyway,
 *     if both residues are there, both are unpaired, and they are close
 *     enough to be a pair. That is the "bad pairs written as unpaired" case:
 *     the position is in the helix whatever the annotation says about it, and
 *     the envelope should cover it.
 *
 * None of this makes the result an assignment -- it is a reading of NAPAIR's
 * own annotation, and it says "likely" because that is all it can say.
 */

/** Pairs in a run, below which it is a stack of two or three, not a helix. */
export const HELIX_MIN_PAIRS = 3

/**
 * The register steps tried, in order, before a run is given up on.
 *
 * `[1, -1]` is the clean step. The rest are a bulged base or two on one
 * strand, then one on each -- a 1x1 internal loop. Tried in this order so the
 * tightest step that exists wins, which keeps a bulge from being read as a
 * longer skip that happens to land on another pair.
 */
const HELIX_STEPS: Array<[number, number]> = [
  [1, -1],
  [2, -1],
  [1, -2],
  [2, -2],
]

/**
 * How far apart consecutive pairs may sit, anchor-midpoint to anchor-midpoint.
 *
 * A-form RNA rises 2.8 A a step, so this is generous on purpose: a bulge of
 * two pushes the next pair out to perhaps 8 A. What it is really for is the
 * case register alone gets wrong -- two chains whose numbering happens to run
 * against each other in different parts of the structure, which is a step of
 * tens of angstroms and nothing to do with a helix.
 */
const HELIX_RISE_MAX = 9.0

/**
 * How nearly two consecutive pairs have to point the same way.
 *
 * Both rods run strand 1 to strand 2, so along a helix they turn with the
 * twist, about 33 degrees a step. Loose enough (72 degrees) not to break a
 * bulged step, tight enough to reject a pair that is in register and in range
 * but facing the other way, which is a junction, not a continuation.
 */
const HELIX_TURN_MIN = 0.3

/** How far apart two unpaired residues may be and still stand in for a pair. */
const HELIX_IMPLIED_MAX = 12.0

/** Implied steps in a row, beyond which the helix has simply ended. */
const HELIX_IMPLIED_RUN = 2

type Vec = [number, number, number]

/** One end of a pair, as the helix walk needs it. */
interface Site {
  chain: string
  seq: number
  res: Residue
  pos: Vec
}

/** One pair, oriented: `a` is the end the walk arrived on. */
interface Rung {
  rod: PairRod
  a: Site
  b: Site
  canonical: boolean
}

const siteKey = (chain: string, seq: number) => `${chain}/${seq}`
const rungKey = (a: string, b: string) => (a < b ? `${a}~${b}` : `${b}~${a}`)

const sub = (p: Vec, q: Vec): Vec => [p[0] - q[0], p[1] - q[1], p[2] - q[2]]
const dot = (p: Vec, q: Vec) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2]
const norm = (p: Vec) => Math.hypot(p[0], p[1], p[2])
const mid = (p: Vec, q: Vec): Vec => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2]

/**
 * A residue's chain and number, or null where there is no walking it.
 *
 * Insertion codes are left out for the same reason `regionSelection` leaves
 * them out: there is no spelling of one coot's parser reliably takes, so a
 * residue carrying one could not be put in a selection even if the walk
 * reached it.
 */
function site(res: Residue, pos: Vec): Site | null {
  if (res.pdb_ins_code !== null && res.pdb_ins_code !== '') return null
  const chain = res.auth_asym_id
  const seq = res.auth_seq_id === null ? NaN : Number(res.auth_seq_id)
  if (chain === null || !Number.isFinite(seq)) return null
  return { chain, seq, res, pos }
}

/** Runs of stacked pairs, longest first. */
function helixRuns(rods: PairRods, annotation: Annotation, minPairs: number): HelixRun[] {
  const pairs = new Map(annotation.base_pairs.map((p) => [p.annotation_id, p]))
  const unpaired = new Map(annotation.unpaired.map((u) => [u.id, u.residue]))

  // Every annotated pair, reachable by the two residues it joins.
  const byEnds = new Map<string, Rung>()
  const rungs: Rung[] = []
  for (const rod of rods.rods) {
    const pair = pairs.get(rod.annotation_id)
    if (pair === undefined) continue
    const a = site(pair.residue_1, rod.from)
    const b = site(pair.residue_2, rod.to)
    if (a === null || b === null) continue
    const rung: Rung = { rod, a, b, canonical: CANONICAL.includes(rod.class) }
    rungs.push(rung)
    byEnds.set(rungKey(siteKey(a.chain, a.seq), siteKey(b.chain, b.seq)), rung)
  }

  // Every residue the annotation says is in no pair, with the anchor its stub
  // was drawn from -- which is what makes the distance check on an implied
  // step possible rather than a guess.
  const free = new Map<string, Site>()
  for (const stub of rods.stubs) {
    const res = unpaired.get(stub.annotation_id)
    if (res === undefined) continue
    const s = site(res, stub.from)
    if (s !== null) free.set(siteKey(s.chain, s.seq), s)
  }

  /** The same rung, turned so that `a` is the end on `chain`/`seq`. */
  const orient = (rung: Rung, chain: string, seq: number): Rung =>
    rung.a.chain === chain && rung.a.seq === seq ? rung : { ...rung, a: rung.b, b: rung.a }

  const direction = (rung: Rung): Vec => sub(rung.b.pos, rung.a.pos)

  const stacks = (from: Rung, to: Rung): boolean => {
    if (norm(sub(mid(to.a.pos, to.b.pos), mid(from.a.pos, from.b.pos))) > HELIX_RISE_MAX) {
      return false
    }
    const u = direction(from)
    const v = direction(to)
    const lengths = norm(u) * norm(v)
    return lengths > 0 && dot(u, v) / lengths >= HELIX_TURN_MIN
  }

  const used = new Set<PairRod>()

  /**
   * One leg of a run: every step that can be taken from `start` in `sign`.
   *
   * Returns the rungs passed through, the residues of any implied steps --
   * which have no rung to hold them -- and `end`, the position the leg
   * stopped at. `end` is not always the last rung: a leg that finished on an
   * implied step stopped a position beyond it, and that position is the one
   * a hairpin's loop is measured from.
   */
  const walk = (start: Rung, sign: 1 | -1) => {
    const passed: Rung[] = []
    const implied: Residue[] = []
    let here = start
    let impliedRun = 0

    for (;;) {
      let next: Rung | null = null
      for (const [da, db] of HELIX_STEPS) {
        const a = siteKey(here.a.chain, here.a.seq + da * sign)
        const b = siteKey(here.b.chain, here.b.seq + db * sign)
        const found = byEnds.get(rungKey(a, b))
        if (found === undefined || used.has(found.rod)) continue
        const oriented = orient(found, here.a.chain, here.a.seq + da * sign)
        if (!stacks(here, oriented)) continue
        next = oriented
        break
      }

      if (next !== null) {
        used.add(next.rod)
        passed.push(next)
        here = next
        impliedRun = 0
        continue
      }

      // No pair in register. If the annotation simply has nothing there and
      // the two residues could be a pair, step over it: that position belongs
      // to the helix whatever it is called.
      if (impliedRun >= HELIX_IMPLIED_RUN) return { passed, implied, end: here }
      const a = free.get(siteKey(here.a.chain, here.a.seq + sign))
      const b = free.get(siteKey(here.b.chain, here.b.seq - sign))
      if (a === undefined || b === undefined) return { passed, implied, end: here }
      if (norm(sub(a.pos, b.pos)) > HELIX_IMPLIED_MAX) return { passed, implied, end: here }
      // Two residues of one chain this close cannot be a pair: the chain
      // would have to turn back on itself in under the three bases a loop
      // needs. They are close because they flank a tight turn, which is
      // exactly what the distance check alone cannot tell from a pair -- and
      // taking the step would swallow the loop into the helix. 1FV8 is the
      // case: an 11-mer hairpin whose 5 and 7 are 9 A apart across a 3-base
      // loop, read as a fifth pair until this.
      if (a.chain === b.chain && Math.abs(a.seq - b.seq) <= HAIRPIN_LOOP_MIN) {
        return { passed, implied, end: here }
      }

      implied.push(a.res, b.res)
      impliedRun += 1
      // The walk carries on from where the pair would have been, so the step
      // after an implied one is measured from it rather than from the last
      // real pair.
      here = {
        rod: here.rod,
        a,
        b,
        canonical: false,
      }
    }
  }

  const runs: HelixRun[] = []
  // Seeded from canonical pairs only, in a fixed order so the same structure
  // gives the same helices every time.
  const seeds = rungs
    .filter((rung) => rung.canonical)
    .sort((x, y) =>
      x.a.chain === y.a.chain ? x.a.seq - y.a.seq : x.a.chain < y.a.chain ? -1 : 1
    )

  for (const seed of seeds) {
    if (used.has(seed.rod)) continue
    used.add(seed.rod)
    const forward = walk(seed, 1)
    const backward = walk(seed, -1)

    const members = [...backward.passed.reverse(), seed, ...forward.passed]
    if (members.length < minPairs) {
      // Too short to be a helix, but its rungs stay used: letting another seed
      // pick them up would only rediscover the same short run.
      continue
    }
    // Mostly canonical, which is what "a patch of cWW A-U and G-C" means. A
    // run that is half wobbles and sheared pairs is a motif, not a helix.
    const canonical = members.filter((rung) => rung.canonical).length
    if (canonical * 2 < members.length) continue

    runs.push({
      members,
      implied: backward.implied.concat(forward.implied),
      ends: [backward.end, forward.end],
    })
  }

  return runs.sort((x, y) => y.members.length - x.members.length)
}

/** One run of stacked pairs, before it is turned into a region. */
interface HelixRun {
  members: Rung[]
  /** Residues at positions the run stepped over, which no rung holds. */
  implied: Residue[]
  /**
   * Where the two legs stopped, each oriented outward from the seed.
   *
   * The ends rather than `members[0]` and `members.at(-1)`, because a leg
   * that finished on an implied step stopped one position further along than
   * its last rung -- and that position is the one a hairpin's loop is
   * measured from.
   */
  ends: [Rung, Rung]
}

const runRegion = (run: HelixRun): Region => ({
  rods: run.members.map((rung) => rung.rod),
  residues: run.members.flatMap((rung) => [rung.a.res, rung.b.res]).concat(run.implied),
})

/**
 * How far apart two residues of one strand may be and still be the same
 * stretch of it.
 *
 * Within a run the gap between consecutive residues on one strand is at most
 * two, since the widest register step skips one base, so three is enough to
 * hold a strand together and far too little to jump the turn of a hairpin,
 * whose two strands are tens of residues apart on the same chain.
 */
const STRAND_GAP = 3

/**
 * The unpaired bases that are nonetheless inside a helix.
 *
 * NAPAIR says "unpaired" of every base it did not put in a pair, and that is
 * two different things wearing one word. A base in the middle of a transcription
 * bubble has nothing across from it; a base at a position the annotation simply
 * could not call -- a geometry below threshold, a modified base, a disordered
 * one -- is stacked in a duplex with a partner opposite. Drawn alike and
 * clustered together they read alike, so the single-stranded stretch that is
 * worth looking at is buried among positions that are merely unannotated. This
 * tells them apart.
 *
 * The test is the register, which is the one the helix walk already runs: a
 * base is inside a helix if it falls in the stretch of chain a run covers on
 * its own strand. That takes in the positions the walk stepped over -- the
 * "implied" ones, which are unpaired by definition -- and the bases a bulge
 * step skipped, which are inside the helix too even though nothing is across
 * from them. A hairpin's loop is not taken in, because the run's two strands
 * are separate stretches of that chain and the loop is the gap between them.
 *
 * Runs of `HELIX_MIN_PAIRS` and up, not the lower hairpin floor: this is the
 * claim that a base sits in a helix, so it should be one.
 */
export interface UnpairedInHelix {
  /**
   * Every unpaired base inside a helix's stretch of its own strand.
   *
   * What the stubs are coloured by, and what the single-stranded kind takes
   * out: the question there is only whether the chain is on its own.
   */
  all: Set<number>
  /**
   * Those with an unpaired partner opposite, across the register.
   *
   * A narrower thing, and a stronger claim: there is a base on each strand,
   * facing each other where a rung should be, and the annotation called
   * neither. That is a pair that is missing rather than a base that is
   * absent, which is why this is the set the low-score kind takes in and
   * `all` is not. A base a bulge step skipped is in `all` and not here: it
   * has nothing across from it, so nothing was missed.
   */
  facing: Set<number>
}

export function unpairedInHelix(rods: PairRods, annotation: Annotation): UnpairedInHelix {
  const covered = new Set<string>()
  const opposite = new Set<string>()
  for (const run of helixRuns(rods, annotation, HELIX_MIN_PAIRS)) {
    // Each chain the run touches, with the residue numbers it touches there.
    const strands = new Map<string, number[]>()
    const note = (res: Residue) => {
      const at = residueKey(res)
      if (at === null) return
      const seqs = strands.get(at.chain)
      if (seqs === undefined) strands.set(at.chain, [at.seq])
      else seqs.push(at.seq)
    }
    for (const rung of run.members) {
      note(rung.a.res)
      note(rung.b.res)
    }
    for (const res of run.implied) {
      note(res)
      // The implied residues are pushed two at a time, one from each strand,
      // so every one of them has its partner in this same list.
      const at = residueKey(res)
      if (at !== null) opposite.add(siteKey(at.chain, at.seq))
    }

    for (const [chain, seqs] of strands) {
      seqs.sort((x, y) => x - y)
      let start = seqs[0]
      let last = seqs[0]
      // Everything between the ends of a stretch, which is what picks up the
      // bulged bases: nothing recorded them, and they are inside all the same.
      const flush = () => {
        for (let seq = start; seq <= last; seq++) covered.add(siteKey(chain, seq))
      }
      for (const seq of seqs) {
        if (seq - last > STRAND_GAP) {
          flush()
          start = seq
        }
        last = seq
      }
      flush()
    }
  }

  const byId = new Map(annotation.unpaired.map((u) => [u.id, u.residue]))
  const all = new Set<number>()
  const facing = new Set<number>()
  for (const stub of rods.stubs) {
    const res = byId.get(stub.annotation_id)
    if (res === undefined) continue
    const at = residueKey(res)
    if (at === null) continue
    const key = siteKey(at.chain, at.seq)
    if (covered.has(key)) all.add(stub.annotation_id)
    if (opposite.has(key)) facing.add(stub.annotation_id)
  }
  return { all, facing }
}

/** A residue's chain and number, or null where it has no usable pair of them. */
function residueKey(res: Residue): { chain: string; seq: number } | null {
  const chain = res.auth_asym_id
  const seq = res.auth_seq_id === null ? NaN : Number(res.auth_seq_id)
  if (chain === null || !Number.isFinite(seq)) return null
  return { chain, seq }
}

function helixRegions(rods: PairRods, annotation: Annotation): Region[] {
  return helixRuns(rods, annotation, HELIX_MIN_PAIRS).map(runRegion)
}

/**
 * How many unpaired bases a hairpin loop may hold.
 *
 * Three is steric: a shorter loop cannot reach round from one strand to the
 * other. Twelve is where "loop" stops being a useful word -- past that the
 * thing closed off is a domain with its own structure, not a turn, and
 * calling it a hairpin would put an envelope over half a molecule.
 *
 * tRNA's three arms close 8, 7 and 7 (D, anticodon, T) and the tetraloops
 * that dominate rRNA close 4, so this spans what is actually out there with
 * room either side.
 */
const HAIRPIN_LOOP_MIN = 3
const HAIRPIN_LOOP_MAX = 12

/**
 * Pairs a stem needs before the turn it closes counts as a hairpin loop.
 *
 * Lower than `HELIX_MIN_PAIRS`, and deliberately so. That minimum is a
 * judgement about helices -- two stacked pairs are not a helix worth drawing
 * as one -- and it has nothing to say about whether a turn is a turn. Left
 * shared, it threw away real hairpins wholesale: 6VMY closes a five-base loop
 * at 269-273 on two canonical cWW pairs (267·275, 268·274) and an eight-base
 * loop at 334-341 on two more (332·344, 333·342), and neither was reported at
 * all, because no run of three ever formed there.
 *
 * Two, not one. A lone pair joining two residues of one chain says nothing on
 * its own -- every long-range contact in a structure would qualify -- while
 * two that stack, in register, with a short turn between them is a hairpin by
 * any reading of the word.
 */
const HAIRPIN_MIN_STEM = 2

/** The far end of a pair, as the trim below needs it. */
interface Partner {
  chain: string
  seq: number
}

/**
 * Every residue's Watson-Crick partners, by chain and number.
 *
 * Read from the annotation rather than from the rods because what it is for
 * is the pairs a hairpin's own run does not contain -- a residue that leaves
 * the turn and pairs with something on the far side of the molecule.
 */
function watsonCrickPartners(annotation: Annotation): Map<string, Partner[]> {
  const out = new Map<string, Partner[]>()
  const add = (from: Residue, to: Residue) => {
    if (from.auth_seq_id === null || to.auth_seq_id === null) return
    if (from.auth_asym_id === null || to.auth_asym_id === null) return
    const key = siteKey(from.auth_asym_id, Number(from.auth_seq_id))
    const partner: Partner = { chain: to.auth_asym_id, seq: Number(to.auth_seq_id) }
    if (Number.isNaN(partner.seq)) return
    out.set(key, [...(out.get(key) ?? []), partner])
  }
  for (const pair of annotation.base_pairs) {
    if (pair.class === null || !CANONICAL.includes(pair.class)) continue
    add(pair.residue_1, pair.residue_2)
    add(pair.residue_2, pair.residue_1)
  }
  return out
}

/**
 * A loop with the helix cut off either end of it.
 *
 * The closing pair bounds the turn from outside, which is right when what is
 * between the two strands really is a turn. In a fold where a hairpin's loop
 * runs straight on into another helix it is not: 3F2Q, the FMN riboswitch, is
 * a six-way junction whose loops pair across to each other, and two of the
 * five come out with their last two residues Watson-Crick paired into the
 * helix on the other side of the molecule -- 41 and 42 to 82 and 81, 93 and
 * 94 to 30 and 29. Those residues are the first rungs of that helix. Calling
 * them loop is wrong twice over: it says the turn is seven bases when it is
 * four, and it drags the envelope off down a strand it has no business on.
 *
 * Only from the ends, and only while they keep coming. A residue in the
 * middle of a turn that pairs away from it is a tertiary contact and stays --
 * tRNA's D-loop reaches across to the T-loop from inside the turn, and a rule
 * that cut there would refuse to draw the D-arm at all.
 *
 * Watson-Crick only. A turn is held together by its non-canonical pairs -- a
 * GNRA tetraloop's sheared G·A, the tWH U·A that caps a T-loop -- so trimming
 * on any pair at all would eat the loop from the outside in and leave the
 * three bases in the middle of it.
 *
 * Then, once the ends are off, what is left has to hold together: `null` if
 * any residue still in it is Watson-Crick paired away. Trimming from the ends
 * alone is not enough, because a span can have helix all through the middle
 * of it and still look clean at both ends -- 8B0X's 410·417 is a cWW pair
 * whose six enclosed residues are almost all paired across to 385 and to the
 * 2410s. The chain does not turn there; it threads a pseudoknot, and the
 * tighter candidate having been trimmed away is no reason to draw the wider
 * one instead.
 */
function trimToTurn(
  loop: { chain: string; from: number; to: number },
  wc: Map<string, Partner[]>
): { chain: string; from: number; to: number } | null {
  let { from, to } = loop
  const leaves = (seq: number) =>
    (wc.get(siteKey(loop.chain, seq)) ?? []).some(
      (partner) => partner.chain !== loop.chain || partner.seq < from || partner.seq > to
    )
  while (from <= to && leaves(from)) from += 1
  while (to >= from && leaves(to)) to -= 1
  for (let seq = from; seq <= to; seq++) if (leaves(seq)) return null
  return { chain: loop.chain, from, to }
}

/**
 * Hairpin loops: the turn at the closed end of a helix.
 *
 * Nothing new is searched for. A hairpin *is* a helix -- the same run of
 * stacked pairs the kind above finds -- plus the observation that its
 * innermost pair joins two residues of one chain a few places apart, so the
 * chain must turn back on itself between them. That is the secondary-
 * structure definition, and it is read off the ends of the run.
 *
 * What gets drawn is the **loop alone**, not the stem-loop. The stem is
 * already what the helix kind draws, so covering it again said nothing new
 * and, with both kinds on, put two envelopes over the same pairs. Drawn this
 * way the two are complementary: helix for the stems, this for the turns they
 * close.
 *
 * The loop is not required to be unpaired, and this is the rule that decides
 * how many loops get found at all. Real loops pair inside themselves -- a
 * GNRA tetraloop is closed by a sheared G·A, and 9N3I's loop at 39-44 has a
 * non-canonical 40·43 sitting in the middle of it -- and real loops pair
 * outside themselves too: tRNA's D-loop reaches across to the T-loop. A rule
 * that called either a disqualification would refuse to see the D-arm, which
 * every drawing of a tRNA shows as a hairpin.
 *
 * So the closing pair is **the tightest pair of the run that still leaves a
 * loop**, not the innermost pair full stop. The walk continues through any
 * class, so it runs straight past the last pair of the stem and on into the
 * pairs the loop makes with itself: in 9N3I it reaches 40·43 and leaves two
 * residues, below the minimum, and reading only the innermost pair reported
 * no hairpin at all where there is plainly a six-base loop. Stepping back out
 * to 38·45 finds it, and the non-canonical pair that was in the way ends up
 * where it belongs -- inside the loop, which is loop structure, not stem.
 */
function hairpinRegions(rods: PairRods, annotation: Annotation): Region[] {
  const regions: Region[] = []
  const wc = watsonCrickPartners(annotation)
  for (const run of helixRuns(rods, annotation, HAIRPIN_MIN_STEM)) {
    // Every pair of the run that joins one chain to itself, and the two ends,
    // which are a position further out than any rung when a leg finished on
    // an implied step. Smallest surviving loop first: the tightest pair that
    // leaves room for a turn is the one that closes it.
    //
    // Sorting rather than taking an extremity is also what keeps 1FV8's
    // *outer* end -- 1·11, nine residues apart, a perfectly plausible loop
    // size -- from being read as the closing pair of an 11-mer hairpin.
    const closings = [
      ...run.members.map((rung) => [rung.a, rung.b] as const),
      ...run.ends.map((end) => [end.a, end.b] as const),
    ]
      .filter(([a, b]) => a.chain === b.chain)
      .map(([a, b]) => ({
        chain: a.chain,
        from: Math.min(a.seq, b.seq) + 1,
        to: Math.max(a.seq, b.seq) - 1,
      }))
      .filter((loop) => loop.to - loop.from + 1 >= HAIRPIN_LOOP_MIN)
      // Trimmed before they are ranked, not after: trimming is what decides
      // how big a loop really is, so a wide closing pair whose ends belong to
      // another helix can come out tighter than a narrow one and ought to win.
      .map((loop) => trimToTurn(loop, wc))
      .filter((loop) => loop !== null)
      .filter((loop) => loop.to - loop.from + 1 >= HAIRPIN_LOOP_MIN)
      .sort((x, y) => x.to - x.from - (y.to - y.from))

    for (const loop of closings.slice(0, 1)) {
      if (loop.to - loop.from + 1 > HAIRPIN_LOOP_MAX) break

      regions.push({
        // The stem, although it is not drawn. It is what the loop was found
        // from, and it is the right thing to rank by when there are more
        // regions than can be drawn: a loop closed by a long helix is a
        // surer hairpin than one closed by three pairs.
        rods: run.members.map((rung) => rung.rod),
        // The loop goes in as a span and not as residues looked up one at a
        // time: it is a stretch of one chain between two numbers, and taking
        // it whole is both simpler and right about the positions the
        // annotation has no entry for.
        residues: [],
        spans: [loop],
      })
    }
  }
  return regions.sort((x, y) => y.rods.length - x.rods.length)
}

/* ------------------------------------------- triples and quadruplexes
 *
 * Both start from the same observation: a residue in two pairs at once.
 *
 * In the pairing graph -- residues as nodes, annotated pairs as edges -- a
 * residue in two pairs is a node of degree two, a base triple is such a node
 * with its two partners, and a G-tetrad is a four-cycle. That much is read
 * straight off the annotation and needs no geometry at all.
 *
 * It is also not enough, because degree two happens for reasons that are not
 * a triple. The common one is two annotations of nearly the same pairing: a
 * residue paired to X and also to the base stacked on X, where the two
 * partners sit almost on top of each other and the "triple" is one pair
 * counted twice. So each candidate is checked for shape, and the shape is
 * measured at the hub.
 *
 * The graph is keyed by the anchor coordinates rather than by chain and
 * number, which is exact (the same residue gives the same anchor to every rod
 * it is in) and, more to the point, keeps alternate conformations apart. Keyed
 * by number, 3RG5's altlocs produce a residue "paired with itself" and a hub
 * whose two partners are the same base twice.
 */

/**
 * How open the angle at the hub has to be, in degrees.
 *
 * Measured glycosidic anchor to glycosidic anchor: the angle partner-hub-
 * partner. Both ends are calibrated against what real structures give.
 *
 * The floor is the one that does the work. Genuine triples come in wide: the
 * two in yeast tRNA-Phe are 66 degrees (A9·A23-U12) and 96 degrees
 * (C13-G22·m7G46), and a guanine in a G-tetrad sits at 87-92. The rejects
 * come in tight: 3RG5 produces hubs at 0 degrees (an altloc paired to both
 * conformers of its partner) and at 21 degrees (a residue paired to X and to
 * the base stacked on X). Nothing observed falls between 21 and 66, so 40 is
 * the middle of an empty gap rather than a line drawn through data.
 *
 * The ceiling is a guard, not a measurement: nothing observed comes near it.
 * It is what keeps three bases strung out in a line from being called a
 * triple, since two partners on opposite sides of a hub are not sharing a
 * face with it.
 */
const TRIPLE_ANGLE_MIN = 40
const TRIPLE_ANGLE_MAX = 150

/** Triples in a cluster, below which it is a triple and not a triplex. */
const TRIPLE_MIN = 1

/**
 * How far a tetrad's four anchors may sit from their own best plane.
 *
 * A tetrad is flat -- that is what it is. The crystal quadruplex 1KF1 gives
 * 0.17 to 0.26 A and the NMR one 2GKU gives 0.28 to 0.48, so this is loose by
 * a factor of three and still nothing like flat enough to admit a four-cycle
 * that merely closes.
 */
const QUAD_PLANE_MAX = 1.5

/**
 * The anchor-to-anchor span of one side of a tetrad.
 *
 * 9.4 to 9.8 A across both test structures, so this is wide. Together with
 * the diagonal check below it is really asking "is this a square", which a
 * four-cycle arrived at by accident is not.
 */
const QUAD_SIDE_MIN = 7.0
const QUAD_SIDE_MAX = 12.0

/** How close two tetrads must be to be stacked into one quadruplex. */
const QUAD_STACK = 6.0

/** Every pair that shares a residue with another pair. */
function sharedResiduePairs(rods: PairRods): PairRod[] {
  const seen = new Map<string, number>()
  for (const rod of rods.rods) {
    for (const end of [rod.from, rod.to]) {
      const k = String(end)
      seen.set(k, (seen.get(k) ?? 0) + 1)
    }
  }
  return rods.rods.filter(
    (rod) => (seen.get(String(rod.from)) ?? 0) > 1 || (seen.get(String(rod.to)) ?? 0) > 1
  )
}

interface Link {
  rod: PairRod
  hub: Vec
  other: Vec
}

/** The pairing graph, nodes keyed by anchor position. */
function pairGraph(rods: PairRods): Map<string, Link[]> {
  const adjacent = new Map<string, Link[]>()
  const add = (hub: Vec, other: Vec, rod: PairRod) => {
    const k = String(hub)
    const list = adjacent.get(k)
    if (list === undefined) adjacent.set(k, [{ rod, hub, other }])
    else list.push({ rod, hub, other })
  }
  for (const rod of rods.rods) {
    // A rod whose ends coincide is not an edge of anything.
    if (String(rod.from) === String(rod.to)) continue
    add(rod.from, rod.to, rod)
    add(rod.to, rod.from, rod)
  }
  return adjacent
}

const degrees = (u: Vec, v: Vec) => {
  const lengths = norm(u) * norm(v)
  if (lengths === 0) return NaN
  return (Math.acos(Math.max(-1, Math.min(1, dot(u, v) / lengths))) * 180) / Math.PI
}

/** One accepted base triple: a hub and the two pairs it is in. */
interface Triple {
  hub: Vec
  rods: [PairRod, PairRod]
}

function triples(rods: PairRods): Triple[] {
  const out: Triple[] = []
  for (const links of pairGraph(rods).values()) {
    if (links.length < 2) continue
    for (let i = 0; i < links.length; i++) {
      for (let j = i + 1; j < links.length; j++) {
        // The same partner twice is one pairing annotated twice, not a triple.
        if (String(links[i].other) === String(links[j].other)) continue
        const hub = links[i].hub
        const angle = degrees(sub(links[i].other, hub), sub(links[j].other, hub))
        if (!(angle >= TRIPLE_ANGLE_MIN && angle <= TRIPLE_ANGLE_MAX)) continue
        out.push({ hub, rods: [links[i].rod, links[j].rod] })
      }
    }
  }
  return out
}

/** One accepted tetrad: four pairs closing a flat, square-ish cycle. */
interface Tetrad {
  centre: Vec
  rods: PairRod[]
}

function tetrads(rods: PairRods): Tetrad[] {
  const adjacent = pairGraph(rods)
  const found = new Map<string, Tetrad>()

  for (const [ka, linksA] of adjacent) {
    for (const ab of linksA) {
      for (const bc of adjacent.get(String(ab.other)) ?? []) {
        if (String(bc.other) === ka) continue
        for (const cd of adjacent.get(String(bc.other)) ?? []) {
          const kd = String(cd.other)
          if (kd === ka || kd === String(ab.other)) continue
          const closes = (adjacent.get(kd) ?? []).find((da) => String(da.other) === ka)
          if (closes === undefined) continue

          const corners: Vec[] = [ab.hub, ab.other, bc.other, cd.other]
          // One cycle, found eight times -- four starting corners, two
          // directions -- so it is recorded under the set of its corners.
          const id = corners.map(String).sort().join('|')
          if (found.has(id)) continue

          const sides = corners.map((p, i) => norm(sub(corners[(i + 1) % 4], p)))
          if (sides.some((s) => s < QUAD_SIDE_MIN || s > QUAD_SIDE_MAX)) continue
          // Across the square rather than along it. A cycle whose "diagonals"
          // are no longer than its sides is folded over, not a tetrad.
          const diagonals = [
            norm(sub(corners[2], corners[0])),
            norm(sub(corners[3], corners[1])),
          ]
          if (Math.min(...diagonals) <= Math.max(...sides)) continue

          const u = sub(corners[1], corners[0])
          const v = sub(corners[2], corners[0])
          const n: Vec = [
            u[1] * v[2] - u[2] * v[1],
            u[2] * v[0] - u[0] * v[2],
            u[0] * v[1] - u[1] * v[0],
          ]
          const area = norm(n)
          if (area === 0) continue
          if (Math.abs(dot(sub(corners[3], corners[0]), n)) / area > QUAD_PLANE_MAX) continue

          found.set(id, {
            centre: [
              corners.reduce((s, p) => s + p[0], 0) / 4,
              corners.reduce((s, p) => s + p[1], 0) / 4,
              corners.reduce((s, p) => s + p[2], 0) / 4,
            ],
            rods: [ab.rod, bc.rod, cd.rod, closes.rod],
          })
        }
      }
    }
  }
  return [...found.values()]
}

/**
 * What a kind's rule is, in a few words, for the line under the picker.
 *
 * Here rather than in the viewer because this is where the numbers are. The
 * two that the viewer owns -- the clustering cutoff and minimum -- are passed
 * in, since they are about drawing as much as about finding.
 */
export function regionRule(kind: RegionKind, cutoff: number, minSize: number): string {
  switch (kind) {
    case 'helix':
      return `runs of ${HELIX_MIN_PAIRS} or more pairs stacked in register, mostly canonical`
    case 'hairpin':
      return (
        `the turn alone, ${HAIRPIN_LOOP_MIN}–${HAIRPIN_LOOP_MAX} bases, ` +
        "where a helix's innermost pair closes back on its own chain"
      )
    case 'triple':
      return (
        'a base in two pairs at once, its two partners ' +
        `${TRIPLE_ANGLE_MIN}–${TRIPLE_ANGLE_MAX}° apart as seen from it`
      )
    case 'quadruplex':
      return 'tetrads — four bases paired in a flat, square cycle'
    case 'unpaired':
      return (
        `${minSize} or more unpaired bases within ${cutoff} Å of one another, ` +
        'counting only those outside a helix'
      )
    case 'lowScore':
      return (
        `${minSize} or more within ${cutoff} Å of one another, counting both ` +
        `pairs under ${LOW_SCORE} and positions in a helix where a pair is missing`
      )
    default:
      return (
        `${minSize} or more of these ${REGION_KIND_NOUN[kind]} within ` +
        `${cutoff} Å of one another`
      )
  }
}

/**
 * How many residues a region's envelope will be cut from.
 *
 * Counted rather than measured: the span of a hairpin carries numbers and no
 * coordinates, so there is nothing to take an extent from, and for deciding
 * how big to draw an envelope the count is as good a proxy as the distance
 * would be. Distinct residues, because the kinds that cluster can hold the
 * same residue in two of their pairs.
 */
export function regionResidueCount(region: Region): number {
  const seen = new Set<string>()
  for (const res of region.residues) {
    seen.add(`${res.auth_asym_id}/${res.auth_seq_id}`)
  }
  for (const span of region.spans ?? []) {
    for (let seq = span.from; seq <= span.to; seq++) seen.add(`${span.chain}/${seq}`)
  }
  return seen.size
}

/** A region from a set of rods, with the residues they join. */
function fromRods(rods: PairRod[], residuesOf: (rod: PairRod) => Residue[]): Region {
  const unique = [...new Set(rods)]
  return { rods: unique, residues: unique.flatMap(residuesOf) }
}

/**
 * The regions of one kind, biggest first.
 *
 * The three ways of finding them meet here so that nothing above has to know
 * which kind takes which: three kinds are clusters in space, a helix is a walk
 * along the register, and a triple or a tetrad is a shape in the pairing graph
 * that is then clustered.
 */
export function findRegions(
  kind: RegionKind,
  rods: PairRods,
  annotation: Annotation,
  cutoff: number,
  minSize: number
): Region[] {
  if (kind === 'helix') return helixRegions(rods, annotation)
  if (kind === 'hairpin') return hairpinRegions(rods, annotation)
  const residuesOf = regionResidues(kind, annotation)

  if (kind === 'triple') {
    // Clustered by hub, so a stack of triples -- a triplex -- comes back as
    // one region rather than one per triple, and `minSize` counts triples.
    return clusterPoints(triples(rods), (t) => t.hub, cutoff, TRIPLE_MIN)
      .map((group) => fromRods(group.flatMap((t) => t.rods), residuesOf))
      .sort((x, y) => y.rods.length - x.rods.length)
  }

  if (kind === 'quadruplex') {
    // Tetrads stack 3.4 A apart, so a quadruplex of three of them is one
    // region. One tetrad is already a region: they are rare enough that
    // finding a single one is worth drawing, which is not true of the kinds
    // that need a `minSize` to keep the noise down.
    return clusterPoints(tetrads(rods), (t) => t.centre, QUAD_STACK, 1)
      .map((group) => fromRods(group.flatMap((t) => t.rods), residuesOf))
      .sort((x, y) => y.rods.length - x.rods.length)
  }

  const inHelix =
    kind === 'unpaired' || kind === 'lowScore'
      ? unpairedInHelix(rods, annotation)
      : EMPTY_IN_HELIX
  return clusterRods(regionCandidates(kind, rods, inHelix), cutoff, minSize).map((region) => ({
    ...region,
    residues: region.rods.flatMap(residuesOf),
  }))
}

/**
 * How many residues each end of a run is grown by before the surface is drawn.
 *
 * This selection is not drawn through: it is cut out as a molecule of its own
 * (`copyFragmentUsingCid`) and a Gaussian surface is drawn over the whole of
 * that. So the padding decides what the fragment contains, and the fragment is
 * all the surface has to go on -- which makes this the coarsest control there
 * is over how much of the structure an envelope covers, coarser than any of
 * the surface parameters.
 *
 * Zero: the paired residues and nothing else. This was two while the envelope
 * was `MetaBalls`, whose 0.67 A balls needed the runs to physically overlap
 * before they would merge into one shape. The Gaussian kernel is wide enough
 * to bridge that gap on its own, so the padding now buys nothing and costs a
 * great deal: on 1EHZ it turned eight residues into twenty-eight, and the
 * envelope swallowed most of the tRNA.
 *
 * A run growing past the ends of its chain is fine: coot selects what exists.
 */
const RUN_PADDING = 0

/**
 * One coot selection covering a region's residues.
 *
 * Built as contiguous ranges joined by `||`, which is the only spelling coot's
 * parser takes for this. A comma list -- `//A/1,2,3/*`, the obvious guess --
 * does not parse: it throws a WebAssembly exception out of the selection code,
 * which surfaces as an unhandled rejection with no message. Ranges are also
 * the natural shape here, since a region is a cluster and its residues come in
 * runs.
 *
 * `||` unions across chains as well, so one selection covers the whole region
 * however many chains it touches. (Checked by vertex count: the union of two
 * ranges has as many vertices as the two separately.)
 *
 * A residue with an insertion code is left out — there is no spelling of one
 * coot reliably parses, the same limitation the pair view's selections have.
 * The chain and number are the author ones, which is what structure_view wrote
 * the document with.
 */
export function regionSelection(region: Region): string {
  const byChain = new Map<string, Set<number>>()
  const add = (chain: string, seq: number) => {
    const set = byChain.get(chain)
    if (set === undefined) byChain.set(chain, new Set([seq]))
    else set.add(seq)
  }

  for (const res of region.residues) {
    if (res.pdb_ins_code !== null && res.pdb_ins_code !== '') continue
    const chain = res.auth_asym_id
    const seq = res.auth_seq_id === null ? NaN : Number(res.auth_seq_id)
    if (chain === null || !Number.isFinite(seq)) continue
    add(chain, seq)
  }

  // Numbers rather than one ready-made range, so a span merges with the
  // residues either side of it instead of being unioned as a separate part:
  // a hairpin's stem and loop are one stretch of chain and should read as
  // one `//A/10-25/*`, not as three ranges that happen to touch.
  for (const span of region.spans ?? []) {
    for (let seq = span.from; seq <= span.to; seq++) add(span.chain, seq)
  }

  const parts: string[] = []
  for (const [chain, seqs] of byChain) {
    const sorted = [...seqs].sort((a, b) => a - b)
    let lo = sorted[0]
    let hi = lo
    for (const n of sorted.slice(1)) {
      if (n === hi + 1) {
        hi = n
        continue
      }
      parts.push(`//${chain}/${lo - RUN_PADDING}-${hi + RUN_PADDING}/*`)
      lo = n
      hi = n
    }
    if (sorted.length > 0) {
      parts.push(`//${chain}/${lo - RUN_PADDING}-${hi + RUN_PADDING}/*`)
    }
  }

  return parts.join('||')
}
