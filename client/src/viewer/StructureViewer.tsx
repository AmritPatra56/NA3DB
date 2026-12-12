import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import {
  ColourRule,
  MoorhenContainer,
  MoorhenMolecule,
  MoorhenProvider,
  addMolecule,
  addVectors,
  removeMolecule,
  removeVectorsMatchingIDString,
  setClipEnd,
  setClipStart,
  setDoShadow,
  setFogEnd,
  setFogStart,
  setMainMenuOpen,
  setOrigin,
  setRequestDrawScene,
  setResetClippingFogging,
  setHoveredAtom,
  setZoom,
  useMoorhenInstance,
} from 'moorhen/react-lib'
// The `moorhen` namespace declarations are no longer reachable: 1.x ships an
// exports map whose ./types/* entry has no extension, so TypeScript cannot
// resolve 'moorhen/types/moorhen'. The classes and RootState come off the
// public entry point instead, which is what they should have been all along.
import type { CommandCentre, RootState } from 'moorhen/react-lib'
import { SHOW_ALT_METRICS } from './altMetrics'
import {
  findRegions,
  regionCandidates,
  regionSelection,
  unpairedInHelix,
  regionResidueCount,
  regionRule,
  REGION_KINDS,
  REGION_KIND_COLOUR,
  REGION_KIND_LABEL,
  REGION_KIND_SHORT,
  type RegionKind,
  type UnpairedInHelix,
} from './regions'
import { BODYFRAME_CHAINS, transformCif } from './curatedCif'
import { PUCKER_COLOUR, stepVectors, STEP_ID, type NtcSteps } from './stepRods'
import {
  BAND_LABEL,
  CANONICAL,
  groupColour,
  legendKeys,
  PROTEIN_COLOUR,
  rgb,
  pairsInModel,
  tooLargeToDraw,
  type ColourMode,
} from './colouring'
import {
  FIT_LABEL,
  FIT_NOTE,
  type Annotation,
  type FitId,
  type PairDetail,
  type PairRod,
  type PairRods,
  type StructureView,
} from './types'
import { MOORHEN_ASSETS } from './assets'

/**
 * Moorhen's runtime assets, served from this origin.
 *
 * `urlPrefix` is the root of the tree scripts/sync-moorhen-assets.mjs copies
 * out of node_modules. MoorhenContainer resolves everything it fetches at
 * runtime from it: coot, gemmi and the worker under wasm/, moorhen.css, the
 * pixmaps, the rotamer tarballs and the monomer dictionaries. No trailing
 * slash -- Moorhen writes `${urlPrefix}/...` itself.
 *
 * Both are built from BASE_URL rather than written absolute, so the build still
 * works when it is dropped under a subpath. Pointing the monomer library at
 * raw.githubusercontent.com -- which is what Moorhen's own default used to do
 * -- cannot work here: the page is cross-origin isolated for SharedArrayBuffer
 * and GitHub sends no CORP header, so every dictionary fetch is blocked, coot
 * gets no description of the residue, and an unknown monomer can leave the
 * molecule with no mesh at all rather than just one badly drawn residue.
 *
 * The bundled library covers 36 monomers. A residue outside it still has no
 * dictionary: 2OOM's locked nucleic acids, 10C and LCA, are the case in hand.
 * Those have to be vendored into public/MoorhenAssets/monomers/<first char>/.
 */
const urlPrefix = `${MOORHEN_ASSETS}/MoorhenAssets`
const monomerLibraryPath = `${urlPrefix}/monomers/`

// Carbon colours. Everything else keeps coot's element colours -- nitrogen
// blue, oxygen red, phosphorus orange -- so these only have to tell the
// molecules apart.
//
// The frame reference is gold. That does sit near coot's phosphorus orange,
// but a phosphorus is one atom in a backbone and the reference is a whole
// molecule of gold carbons, so they read differently in practice.
//
// The bodyframe reference is light green, which has nothing else near it in
// this palette: the two references are frequently different curated pairs,
// sitting a few tenths of an angstrom apart, so the one thing their colours
// must do is never be mistaken for each other.
// The whole structure, in every mode. White rather than coot's per-chain
// colours so that the only colour in the view is the rods'.
const RIBBON_COLOUR = '#ffffff'

/**
 * The gemmi polymer types that are protein.
 *
 * Moorhen parses one of these per chain on load and keeps it on `sequences`;
 * 1 and 2 are the L and D peptide senses, 3 to 5 the nucleic ones, which is
 * how Moorhen's own `hasDNA` is worked out.
 */
const PROTEIN_POLYMER = [1, 2]

/** The colour group of an unpaired base that is inside a helix after all. */
const DUPLEX_UNPAIRED = 'duplexUnpaired'

/** For a structure with no rods yet, so nothing has to special-case null. */
const EMPTY_IN_HELIX: UnpairedInHelix = { all: new Set(), facing: new Set() }

/**
 * `unpairedInHelix`, remembered for the last set of rods it was asked about.
 *
 * It runs the helix walk, which is the most expensive thing on this page that
 * is not a surface, and two things need the answer at different moments: the
 * draw, which has the rods in hand before they are state, and the panel,
 * which has them after. Keyed on identity, so a new analysis simply misses.
 */
let lastInHelix: {
  rods: PairRods
  annotation: Annotation
  ids: UnpairedInHelix
} | null = null
function inHelixFor(rods: PairRods, annotation: Annotation): UnpairedInHelix {
  if (lastInHelix?.rods === rods && lastInHelix.annotation === annotation) {
    return lastInHelix.ids
  }
  const ids = unpairedInHelix(rods, annotation)
  lastInHelix = { rods, annotation, ids }
  return ids
}

/**
 * What a coot failure can be said to be.
 *
 * An un-caught C++ exception crossing the embind boundary arrives as an
 * object with nothing on it -- `{stack: undefined}` is the whole of what
 * console.warn prints -- so this says what little can be said rather than
 * logging a blank.
 */
function describeCoot(err: unknown): string {
  if (err instanceof Error && err.message !== '') return err.message
  if (typeof err === 'number') return `WebAssembly exception at ${err}`
  return 'the exception carried no message'
}
const PAIR_COLOUR = '#ffffff'
const ENV_COLOUR = '#9aa3af'
export const REFERENCE_COLOUR = '#f59e0b'
export const BODYFRAME_COLOUR = '#86efac'

/**
 * The prefix every rod's uniqueId carries, so they can be cleared as a group.
 *
 * removeVectorsMatchingIDString filters on uniqueId.includes(...), which is
 * the only bulk removal 1.1.2 exports as a plain action. Nothing else in this
 * app makes a vector, so emptyVectors would do as well today — this is here so
 * that if something ever does, it survives a redraw of the rods.
 */
const ROD_ID = 'napair-rod:'

/**
 * The same segment, grown along its own axis: `back` angstroms beyond `from`
 * and `front` beyond `to`.
 *
 * The two ends are separate because a stub only wants one of them. Its `from`
 * end is an anchor on the backbone and should bury itself in the ribbon like a
 * rung's; its `to` end is deliberately in mid-air, and lengthening that would
 * make it look like a rung whose partner failed to draw.
 *
 * A degenerate segment is returned untouched rather than divided by zero; the
 * wasm does not emit one, and a rod of no length would be invisible anyway.
 */
function extend(
  from: [number, number, number],
  to: [number, number, number],
  back: number,
  front: number
): [[number, number, number], [number, number, number]] {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]]
  const len = Math.hypot(d[0], d[1], d[2])
  if (len < 1e-6) return [from, to]
  const u = d.map((c) => c / len)
  return [
    [from[0] - u[0] * back, from[1] - u[1] * back, from[2] - u[2] * back],
    [to[0] + u[0] * front, to[1] + u[1] * front, to[2] + u[2] * front],
  ]
}

/**
 * How thick a rod is, in angstroms.
 *
 * Moorhen's own default is 0.07, which is right for the dashed line it draws
 * between two hydrogen-bonded atoms and far too thin here: these are the
 * structure's rungs, read at the scale of a whole duplex, and at 0.07 they
 * disappear. This is rather thicker than the stick bases it replaces, because
 * a rung is one object spanning the pair where the ladder was two stubs, and
 * it has to hold its own against the ribbon on either side of it.
 */
const ROD_RADIUS = 0.6

/**
 * How far past each base's anchor a rod runs, in angstroms.
 *
 * The anchor is the glycosidic nitrogen, which is where the base meets its own
 * sugar -- but the ribbon is drawn through the backbone, a little further out
 * again, so a rod that stopped exactly at the anchor left a visible gap at
 * both ends and read as floating between the strands. Extending it along its
 * own axis closes that: the overhang buries itself in the ribbon, which is
 * what makes it look attached.
 *
 * Along the axis rather than towards each C1' because the two are close enough
 * at this thickness to be indistinguishable, and the axis needs no second
 * atom to be found.
 */
const ROD_OVERHANG = 1.2

/**
 * How close two rods have to be, midpoint to midpoint, to count as the same
 * region of interest, and how many it takes to be a region at all.
 *
 * 10 A is about three base steps along a helix, so a run of them connects and
 * two on opposite sides of a junction usually do not. Three is the smallest
 * number that is a cluster rather than a coincidence.
 */
const REGION_CUTOFF = 10
const REGION_MIN = 2

/** How solid a region's surface is. Low enough to read the rods through it. */
const REGION_OPACITY = 0.35

/**
 * The Gaussian surface a region is drawn as.
 *
 * Tuned to be an envelope rather than a surface: at Moorhen's own defaults
 * (contour 4.0, sigma 4.4) it shrink-wraps the backbone and you are looking at
 * the structure again rather than at the region. The wide `sigma` is what
 * smooths it -- a kernel that broad spreads each atom far enough that the
 * strands merge into one rounded shape with no atomic detail left -- and the
 * contour is then what decides how far out the shape sits. Raising it pulls
 * the envelope in without roughening it, which is the lever to reach for if
 * these come out too big again; it has little left to give past about 6,
 * where the surface is already close to the atoms it is drawn from.
 *
 * `boxRadius` is not just the sampling box's size: dropping it to 8 brings
 * back the lumps the wide sigma was there to remove, as though the kernel were
 * being truncated rather than the box merely cropped. It is also what makes
 * this expensive, since the box is sampled in three dimensions, so it is as
 * small as it can be while the envelope still reads as one smooth shape.
 * About 350 ms per region at this size.
 */
const REGION_SURFACE = {
  sigma: 3.0,
  countourLevel: 5.0,
  boxRadius: 13.0,
  gridScale: 0.7,
  bFactor: 100,
}

/**
 * The same envelope, sized for a region of only a few residues.
 *
 * The settings above were tuned on regions of ten to thirty residues, where
 * the kernel is a fraction of what it wraps. On a hairpin loop of three or
 * four it is most of it: the envelope comes out some 15 A across whatever is
 * inside, so a small region is drawn at the size of a medium one. One blob
 * too big is barely noticeable, which is why this went unnoticed -- but 8B0X
 * has 95 loops threaded along one rRNA chain, closer together than that, and
 * drawn at that size they touch and merge into a single shell over the whole
 * of chain A. Nothing was wrong with the loops; the envelopes were simply not
 * the size of the thing they stood for.
 *
 * `sigma` is the lever, and almost the only one. The surface settles about
 * two sigma out from the atoms it is drawn from, near enough regardless of
 * `countourLevel`: going from 2.6 to 1.5 at the same sigma moves it hardly at
 * all. What the contour does decide is whether there is a surface *at all* --
 * a narrow kernel over a handful of atoms never reaches a high one, and 3.5
 * at sigma 3.0 produced nothing visible -- so it comes down with sigma rather
 * than being tuned for size.
 *
 * 2.2 was still too wide. It pads about four and a half angstroms onto a
 * strand already ten across, and a loop's seven residues are not a ball --
 * they sprawl twenty angstroms and wrap round whatever is next to them, so
 * the envelope reached the neighbouring helices and swallowed them. On 3F2Q,
 * the FMN riboswitch, five correct loops drawn that way covered the molecule.
 * At 1.2 the padding is a little over two angstroms, near enough a molecular
 * surface, and the same five read as five caps.
 *
 * The floor is lower than it looks but it is there: at sigma 0.6 and contour
 * 0.3 nothing forms at all. 1.2 draws a three-residue loop -- 9N3I's at
 * 104-106, 6VMY's at 225-227 -- which is the smallest there can be.
 *
 * The envelope is slightly less smooth than the wide one, there being less
 * kernel to smooth with, but at four residues there is little detail left to
 * show through anyway, and a surface the size of its region is worth more
 * than one that is perfectly round. The smaller box is also some six times
 * cheaper to sample, which on twenty of them is felt.
 */
const REGION_SURFACE_SMALL = {
  sigma: 3.0,
  countourLevel: 2.0,
  boxRadius: 6.0,
  gridScale: 0.7,
  bFactor: 100,
}

/**
 * Residues below which a region takes the tighter settings.
 *
 * Eight is a hairpin loop and most base-triple clusters; a tetrad is twelve
 * and keeps the wider envelope, which suits it -- a quadruplex is a solid
 * body and should read as one.
 */
const REGION_SMALL = 8

/**
 * Regions beyond this and none are drawn.
 *
 * A surface is the expensive representation, far more so than the ribbon, and
 * a structure producing dozens of regions is one where the picture would be a
 * fog rather than something to look at.
 *
 * Counted across every kind that is on, not per kind, because the fog is the
 * fog however it was made. 24 rather than the 12 it was while only one kind
 * could be up at a time: with all three on, twelve was tripped by structures
 * that are perfectly readable -- 1GID comes to 21 -- and the honest number for
 * three kinds is three kinds' worth. At about 350 ms a surface this is some
 * eight seconds in the worst case, which is the real cost of asking for all
 * of it at once.
 */
const REGION_LIMIT = 20

/**
 * The pairs of one model as Moorhen vectors.
 *
 * `coordsMode: "points"` rather than "atoms": the endpoints are already
 * coordinates, and the alternative would have Moorhen resolve two CID
 * selections per rod against the molecule's gemmi structure — thousands of
 * selection lookups to arrive back at numbers the wasm already has.
 *
 * The label is carried but not shown. labelMode "middle" writes it at the
 * rod's midpoint, which is useful for one pair and unreadable for two
 * thousand, so it is left off here and the table remains where a pair is
 * identified.
 */
function rodVectors(
  rods: PairRod[],
  mode: ColourMode,
  back: number,
  front: number,
  // 'p' for a pair, 'u' for an unpaired base. The two id spaces both start at
  // 1, so without this a rung and a stub could claim the same uniqueId.
  kind: 'p' | 'u',
  // The colour group to use instead of the rod's own. Only the stubs inside a
  // helix pass one: the wasm has no idea they are there, so it groups them
  // with every other base it left unpaired.
  group?: string
) {
  return rods.map((rod) => {
    const colour = rgb(groupColour(group ?? rod.group, mode))
    const [from, to] = extend(rod.from, rod.to, back, front)
    return {
      coordsMode: 'points' as const,
      labelMode: 'none' as const,
      labelText: rod.label,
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
      uniqueId: `${ROD_ID}${kind}${rod.annotation_id}`,
      vectorColour: colour,
      textColour: colour,
      radius: ROD_RADIUS,
      customTags: [],
    }
  })
}

/**
 * The viewer, and the Moorhen redux store it runs on.
 *
 * The provider is here rather than at the root of the app because this module
 * is loaded lazily: anything imported from moorhen/react-lib above this point
 * lands in the entry bundle, and that is 2.7 MB of library on a landing page
 * whose common path is upload, read the table, leave.
 *
 * It has to wrap rather than sit beside the viewer's own hooks -- useSelector,
 * useDispatch and useMoorhenInstance all read the context it provides -- so
 * the component that uses them is a child.
 */
export default function StructureViewer(props: ViewerProps) {
  return (
    <MoorhenProvider>
      <Viewer {...props} />
    </MoorhenProvider>
  )
}

interface ViewerProps {
  annotation: Annotation
  detail: PairDetail | null
  referenceText: string | null
  bodyframeText: string | null
  colourMode: ColourMode
  radius: number
  model: number
  showProtein: boolean
  structureView: (mode: string, model: number, canonical: string) => Promise<StructureView>
  pairVectors: (mode: string, model: number, canonical: string) => Promise<PairRods>
  /**
   * The backbone side of the picture, read from the file rather than
   * calculated: one rod per dinucleotide step and one spur per sugar
   * (ntcSteps.js). Null where the file carries no NtC annotation.
   */
  steps: NtcSteps | null
  exportMmcif: () => Promise<string>
  /**
   * What the line under the view says about the whole structure.
   *
   * The default tells the reader to click a row, which is the truth in the
   * app and nonsense where the viewer stands alone with no table beside it
   * (Embed.tsx). The oversized warning overrides it either way.
   */
  hint?: string
}

function Viewer({
  annotation,
  detail,
  referenceText,
  bodyframeText,
  colourMode,
  radius,
  model,
  showProtein,
  structureView,
  pairVectors,
  steps,
  exportMmcif,
  hint,
}: ViewerProps) {
  const dispatch = useDispatch()
  // The molecule constructor takes the instance now, and reads the command
  // centre, the store and the monomer library path off it. MoorhenProvider in
  // main.tsx puts it on the context; the container starts it.
  const instance = useMoorhenInstance()

  const glRef = useRef(null)
  const timeCapsuleRef = useRef(null)
  const commandCentre = useRef<CommandCentre | null>(null)
  const moleculesRef = useRef(null)
  const mapsRef = useRef(null)
  const activeMapRef = useRef(null)
  const lastHoveredAtomRef = useRef(null)
  const canvasWrapper = useRef<HTMLDivElement>(null)
  /**
   * The whole-structure molecule the current `rods` were measured against, or
   * null while there is not one.
   *
   * The region surfaces hang off it, and they must not hang off any other.
   * Reading the container's molecule list instead raced the load: changing the
   * colour mode re-runs both effects in the same commit, the load deletes the
   * old molecule and draws the new one asynchronously, and the region effect
   * got there first -- attaching a surface to the molecule that was about to
   * be deleted, which left it on screen with nothing holding it. Set at the
   * end of a successful load, cleared at the start of every one.
   */
  const wholeMolecule = useRef<MoorhenMolecule | null>(null)
  /**
   * The whole deposited model as text, once it has been asked for.
   *
   * Only the protein needs it -- everything else is drawn from the document
   * the wasm writes, which holds the polynucleotide chains alone -- so it is
   * fetched on the first draw of the protein and kept for the redraws.
   */
  const fullMmcif = useRef<{ entry: string; text: string } | null>(null)
  /**
   * One protein molecule is drawn or taken away at a time, in order.
   *
   * Not an optimisation. Deleting a molecule and drawing another overlap
   * freely otherwise -- a colour-mode change does exactly that, since it
   * reloads the structure and so takes the protein down and puts it back --
   * and they must not: `deleteBuffers` reads the scene's buffer list on entry
   * and dispatches it back on exit, so a draw landing between the two is
   * undone, and a delete landing inside a draw puts the deleted molecule's
   * buffers back. What that looked like was a protein ribbon that stayed on
   * screen after the button was off, with no molecule left that could remove
   * it -- both molecules having been created and deleted exactly once.
   */
  /** The protein molecule on screen, and the entry it was cut from. */
  const protein = useRef<{ entry: string; mol: MoorhenMolecule } | null>(null)
  /** The entry whose protein should be up, or null for none. */
  const proteinWanted = useRef<string | null>(null)
  /** Whether a draw is in flight, so a second effect run does not start one. */
  const proteinDrawing = useRef(false)
  const proteinWork = useRef<Promise<unknown>>(Promise.resolve())
  /** Bumped when a draw settles, so a run that stood down can look again. */
  const [proteinTick, setProteinTick] = useState(0)
  const queueProteinWork = useCallback((job: () => Promise<unknown>) => {
    // `then(job, job)` so a job that throws does not stop the queue: the next
    // one still has to run, or the protein is stuck on screen.
    proteinWork.current = proteinWork.current.then(job, job)
    return proteinWork.current
  }, [])

  // The pane's own size, measured here and handed to the container.
  //
  // MoorhenContainer sizes its canvas from the store, not from its parent, so
  // in a pane that is not the whole window it has to be told. Without this the
  // canvas keeps window dimensions and the structure is drawn off to one side
  // of the pane, mostly out of sight. 1.x takes it as a prop and dispatches
  // the width and height itself, so this is no longer two dispatches of ours
  // racing its own resize listener.
  const [size, setSize] = useState<[number, number] | undefined>(undefined)

  const collectedProps = {
    glRef,
    timeCapsuleRef,
    commandCentre,
    moleculesRef,
    mapsRef,
    activeMapRef,
    lastHoveredAtomRef,
    urlPrefix,
    monomerLibraryPath,
    size,
    viewOnly: false,
  }

  const backgroundColor = useSelector((s: RootState) => s.sceneSettings.backgroundColor)
  const defaultBondSmoothness = useSelector(
    (s: RootState) => s.sceneSettings.defaultBondSmoothness
  )
  const cootInitialized = useSelector((s: RootState) => s.generalStates.cootInitialized)

  const [fitId, setFitId] = useState<FitId>('glycosidic')
  const [showReference, setShowReference] = useState(true)
  const [showBodyframe, setShowBodyframe] = useState(true)
  // The ribbon can be taken away and the rods left behind, which is the one
  // view that shows the pairing pattern on its own -- a duplex's rungs read as
  // a ladder, a tRNA's as its tertiary contacts, with no backbone over them.
  // The ribbon traces the backbone, and so do the step rods: drawn together
  // the rods are inside it and the picture says the same thing twice. So the
  // ribbon starts off wherever the file has NtC steps to draw, and on where
  // it has none, which is the way it has always been.
  const [showRibbon, setShowRibbon] = useState(() => steps === null)
  // Plain draws atoms rather than a ribbon, and the one switch in the panel
  // means whichever of the two is on screen. They need separate state: with
  // a single flag, starting the ribbon off started plain off too, and plain
  // -- the mode for looking at the model itself -- drew nothing at all.
  const [showAtoms, setShowAtoms] = useState(true)
  // The backbone's own annotation: NtC steps and sugar puckers, read from
  // the file. On by default where the file has them, because they are the
  // reason this pane shows a backbone at all.
  const [showSteps, setShowSteps] = useState(true)
  // Regions of interest: a translucent envelope over each cluster of whatever
  // the chosen kinds pick out. Off by default -- it is a second reading of the
  // same data, and the rods come first.
  //
  // Several kinds at once rather than one: each has its own colour, so a draw
  // with all three up is still readable, and seeing where the unpaired stretch
  // sits relative to the non-canonical pairs is a question the kinds one at a
  // time cannot answer. The checkbox stays as the quick way off and back,
  // which a row of toggles on its own would not give without losing the
  // choice of kinds.
  const [showRegions, setShowRegions] = useState(false)
  const [regionKinds, setRegionKinds] = useState<RegionKind[]>([])
  /** What the last region pass found and drew, or null while it is working. */
  const [regionReport, setRegionReport] = useState<{
    byKind: Partial<Record<RegionKind, number>>
    total: number
    drawn: number
  } | null>(null)
  // Past REGION_LIMIT only the largest are drawn. This is the way through,
  // kept beside `drawAnyway` in spirit: the limit is a guess about what is
  // worth looking at, and the person looking is better placed to judge it.
  const [drawAllRegions, setDrawAllRegions] = useState(false)
  // How solid the ribbon is. Between hidden and solid there is a useful middle
  // the checkbox cannot reach: a faint backbone still says which strand a rod
  // belongs to and which way the helix runs, while the rods read as clearly as
  // they do with it gone. A slider rather than a second on/off, because where
  // that middle sits depends on the structure -- a duplex takes a fainter
  // ribbon than a ribosome.
  const [ribbonOpacity, setRibbonOpacity] = useState(1)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(true)
  // The same thing as `busy`, written synchronously. State is a render
  // behind: on the render where a load starts, an effect reading `busy`
  // still sees false, which is exactly the effect that must not dispatch
  // then. The state stays for the dependency lists, the ref for the guard.
  const drawing = useRef(false)
  // What the last whole-structure draw put on screen as rods, kept so the
  // panel can say how many there are and how many pairs could not get one.
  const [rods, setRods] = useState<PairRods | null>(null)

  const fits = detail?.fits ?? []
  const fit = fits.find((f) => f.id === fitId) ?? fits[0]

  /**
   * Plain: the model itself, drawn as atoms and bonds, with no rods over it
   * and no ribbon.
   *
   * The other two modes answer a question about the annotation -- what class
   * is this pair, what does it score -- and the ribbon is there to hang the
   * rods on. Plain asks none of that, and what was left of it was a white
   * ribbon with one slate rod per pair saying only "a pair is here", which
   * the other two modes say better. As atoms it is the view the other two do
   * not offer: what the file actually contains, in coot's own colours.
   *
   * Everything found from the pairs still works here, regions included: the
   * rods are fetched as always and simply not drawn.
   */
  const atomView = colourMode === 'uniform'
  // Which of the two the panel's switch means, and sets, in this mode.
  const shown = atomView ? showAtoms : showRibbon
  const setShown = atomView ? setShowAtoms : setShowRibbon

  /**
   * The unpaired bases that sit inside a helix after all.
   *
   * Computed once per set of rods and shared by everything that has to tell
   * the two sorts of unpaired base apart -- the stubs' colour, the legend,
   * the region counts and the line under the viewer. It runs the helix walk,
   * which on a ribosome is the most expensive thing on this page that is not
   * a surface, so it must not be done per render or per consumer.
   */
  const inHelix = useMemo(
    () => (rods === null ? EMPTY_IN_HELIX : inHelixFor(rods, annotation)),
    [rods, annotation]
  )

  /** The stubs split on it: single-stranded first, then the ones in a helix. */
  const stubsApart = useMemo(() => {
    if (rods === null) return { alone: [], inside: [] }
    return {
      alone: rods.stubs.filter((stub) => !inHelix.all.has(stub.annotation_id)),
      inside: rods.stubs.filter((stub) => inHelix.all.has(stub.annotation_id)),
    }
  }, [rods, inHelix])

  // The colour groups the rods on screen actually use, for the legend.
  const rodGroups = useMemo(() => {
    if (rods === null || atomView) return []
    const keys = new Set(rods.rods.map((r) => r.group))
    for (const stub of stubsApart.alone) keys.add(stub.group)
    if (stubsApart.inside.length > 0) keys.add(DUPLEX_UNPAIRED)
    return [...keys]
  }, [rods, stubsApart, atomView])

  // How much each region kind has to work with, which both the picker and the
  // line under it read. Counted once per set of rods rather than per render:
  // it is five passes over an array that a ribosome fills with thousands.
  const regionCounts = useMemo(() => {
    if (rods === null) return null
    const counts = {} as Record<RegionKind, number>
    for (const kind of REGION_KINDS) counts[kind] = regionCandidates(kind, rods, inHelix).length
    return counts
  }, [rods, inHelix])

  /** The kinds the picker has on, in the order the picker shows them. */
  const chosenKinds = REGION_KINDS.filter((kind) => regionKinds.includes(kind))

  /**
   * The line under the picker.
   *
   * Written out rather than nested in the JSX: with several kinds there are
   * six things it can say, and the ternary that held three of them was already
   * at the edge of being readable.
   */
  const regionNote = (): string => {
    if (regionCounts === null) return ''
    if (chosenKinds.length === 0) return 'nothing chosen above'
    if (chosenKinds.every((kind) => regionCounts[kind] === 0)) {
      return 'none of these in this structure'
    }
    if (regionReport === null) return 'finding them…'

    // The rule only fits in a sentence while one kind is on; past that the
    // kinds are found three different ways and there is nothing short that
    // covers all of them.
    const rule =
      chosenKinds.length > 1 ? '' : regionRule(chosenKinds[0], REGION_CUTOFF, REGION_MIN)

    const { byKind, total, drawn } = regionReport
    if (total === 0) return rule === '' ? 'none found' : `none found — ${rule}`
    const breakdown =
      chosenKinds.length === 1
        ? ''
        : ' (' +
          chosenKinds
            .filter((kind) => (byKind[kind] ?? 0) > 0)
            .map((kind) => `${REGION_KIND_SHORT[kind]} ${byKind[kind]}`)
            .join(', ') +
          ')'
    // Said plainly when some were left out, since a picture that is missing
    // something has to say so rather than look complete.
    const how =
      drawn < total
        ? `, the ${drawn} largest drawn`
        : rule === ''
          ? ', each wrapped in one surface'
          : `: ${rule}, wrapped in one surface`
    return `${total} region${total === 1 ? '' : 's'}${breakdown}${how}`
  }

  // Past the draw limit the whole structure is not drawn unless it is asked
  // for explicitly. The limit is a guess about cost, not a fact about the
  // file, so there has to be a way through it.
  const pairs = pairsInModel(annotation, model)
  const oversized = tooLargeToDraw(pairs)
  const [drawAnyway, setDrawAnyway] = useState(false)
  const skipWhole = oversized && !drawAnyway

  // A new structure, or a new model, is a new question: an override granted
  // for one of them should not silently carry over to the next. The same goes
  // for the region limit's override, which is the same bargain on a smaller
  // scale.
  useEffect(() => {
    setDrawAnyway(false)
    setDrawAllRegions(false)
  }, [annotation, model])

  useEffect(() => {
    const node = canvasWrapper.current
    if (node === null) return
    const apply = () => {
      const { width, height } = node.getBoundingClientRect()
      if (width > 0 && height > 0) {
        // Compared before setting, or every observer callback would be a new
        // tuple and so a new render.
        setSize((prev) => {
          const next: [number, number] = [Math.round(width), Math.round(height)]
          return prev !== undefined && prev[0] === next[0] && prev[1] === next[1] ? prev : next
        })
      }
    }
    apply()
    const observer = new ResizeObserver(apply)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  /**
   * Put the clip planes and the fog out of reach, and keep them there.
   *
   * Moorhen opens with the slab tight around the view centre -- clip planes
   * at 0 and 1000 from an eye at 250, fog from 250 to 1250 -- and with "reset
   * clipping and fogging on zoom" on, which recomputes both from the zoom
   * (8 and 21 units per unit of zoom) every time it changes. That is the
   * right behaviour for working into a map, where the slab is how you see
   * one layer of density at a time. It is the wrong behaviour here: this pane
   * shows a whole structure, or a pair and everything round it, and both want
   * to be visible at once. The near plane in particular landed so tight that
   * every view was a thin slice through the molecule.
   *
   * So the recalculation goes off and all four planes are pushed past
   * anything that can be drawn. There is no switch for either -- the shader
   * always clips against the planes and always interpolates the fog between
   * its two distances -- so "off" means far enough away to never apply.
   * Ten thousand angstroms is about twenty times the longest dimension of the
   * largest structure this draws.
   *
   * Re-applied after *every* load, not only at startup: loading a molecule
   * puts the defaults back. Half of this recipe does not work -- the flag
   * without the planes, or the planes set once -- which is what produced the
   * slab. The delay at startup is for the race with Moorhen's own preference
   * load, which it persists to localStorage and restores asynchronously.
   */
  const openSlab = useCallback(() => {
    dispatch(setClipStart(10000))
    dispatch(setClipEnd(10000))
    dispatch(setFogStart(10000))
    dispatch(setFogEnd(20000))
  }, [dispatch])

  useEffect(() => {
    if (!cootInitialized) return
    const timer = setTimeout(() => {
      dispatch(setResetClippingFogging(false))
      openSlab()
      // Shadows off. They are off in Moorhen's own defaults, but like the
      // clipping flag this is a preference it persists to localStorage and
      // restores asynchronously, so a browser that was ever told otherwise
      // keeps them -- which is why it is asserted here rather than assumed.
      // They cost nothing to look at in a map and here they put a dark edge
      // under every rod, which reads as another colour.
      dispatch(setDoShadow(false))
      // Moorhen's menu opens expanded, which in a pane this size is a column
      // of eleven buttons over most of the structure. Collapsed it is the
      // hamburger and the logo in the corner, and one click away.
      dispatch(setMainMenuOpen(false))
    }, 500)
    return () => clearTimeout(timer)
  }, [cootInitialized, dispatch, openSlab])

  useEffect(() => {
    if (!cootInitialized) return
    let cancelled = false

    // cootInitialized can flip before MoorhenContainer has populated its refs,
    // and this effect does not re-run when a ref is assigned -- bailing out
    // would leave an empty canvas and no error to explain it.
    const ready = async () => {
      for (let i = 0; i < 150; i++) {
        if (cancelled) return false
        if (commandCentre.current !== null && glRef.current !== null) return true
        await new Promise((r) => setTimeout(r, 100))
      }
      return false
    }

    // No manual camera work here. centreOn(cid, animate, setZoom) already
    // centres and zooms to fit -- moleculeDiameter / 40 for a whole molecule,
    // a fixed 0.4 for any narrower selection -- and it dispatches through the
    // store and animates, redrawing as it goes. Setting zoom afterwards
    // overrides that fit, which is why a structure larger than the one this
    // was first tried on opened at bond-level magnification.
    //
    // It returns silently when the selection matches no atoms, so the cid has
    // to be one the molecule actually has.
    const load = async () => {
      setBusy(true)
      setProblem(null)
      wholeMolecule.current = null
      // The rods are left alone until the molecules are settled; see
      // showRods. Clearing them here would start Moorhen's vector rebuild in
      // the middle of the deletion below, and the two undo each other.

      drawing.current = true

      // Nothing past the draw limit, and the bail comes before coot's runtime
      // is loaded and before the wasm is asked to write the model out -- both
      // of those are part of what makes a ribosome unviewable, so neither is
      // worth paying for a view that is not going to be drawn.
      //
      // Ahead of the ready() poll as well, which can spend 15 seconds waiting
      // for refs this path does not need. Anything already on screen goes
      // first, or coming back from a pair view would leave that pair sitting
      // there as though it were the structure -- and by then the container has
      // long been populated, so the refs are there when it matters.
      if (detail === null && skipWhole) {
        for (const mol of (moleculesRef.current ?? []) as MoorhenMolecule[]) {
          mol.delete()
          dispatch(removeMolecule(mol))
        }
        drawing.current = false
        if (!cancelled) {
          // After the deletion, for the reason showRods gives.
          dispatch(removeVectorsMatchingIDString(ROD_ID))
          setRods(null)
          setBusy(false)
        }
        return
      }

      if (!(await ready())) {
        drawing.current = false
        if (!cancelled) {
          setProblem('the 3D viewer did not finish starting up')
          setBusy(false)
        }
        return
      }

      // No runtime loading of our own here any more. gemmi has to be on window
      // before any molecule is read -- without it loadToCootFromString leaves
      // gemmiStructure null and the first draw fails with a null dereference
      // rather than anything that names the real problem -- and since 1.x the
      // container fetches it from `${urlPrefix}/wasm/` as part of starting up,
      // as its own 1.7 MB module rather than the whole 17 MB coot build.
      // Deliberately not awaited, and deliberately not interleaved with
      // anything else that touches the scene.
      //
      // delete() drops the molecule's buffers synchronously before its first
      // await, so this loop is atomic as written. It must stay that way:
      // MoleculeRepresentation.deleteBuffers reads the buffer list on entry
      // and dispatches it back unconditionally, even when it has nothing of
      // its own to remove -- and a molecule carries several representations
      // that are usually empty (hover, unit cell, environment, selection).
      // So any dispatch that lands between one of those reads and its write
      // is silently undone. Awaiting here opens exactly that gap, and what
      // fell into it was Moorhen's own vector rebuild: the whole structure's
      // ribbon came back from the dead and sat behind the pair view.
      for (const mol of (moleculesRef.current ?? []) as MoorhenMolecule[]) {
        mol.delete()
        dispatch(removeMolecule(mol))
      }

      /**
       * Put this load's rods in the scene, replacing whatever was there.
       *
       * The single point at which this component touches Moorhen's vectors,
       * and it runs after every molecule of the load has been drawn. That
       * ordering is the whole point: a vector change makes MoorhenWebMG
       * rebuild and republish the buffer list asynchronously, and a molecule
       * delete republishes a list it read on entry, so the two interleaving
       * means one of them loses. Afterwards there is nothing left to race.
       */
      const showRods = (drawn: PairRods | null) => {
        dispatch(removeVectorsMatchingIDString(ROD_ID))
        // Kept whatever the mode, because the rods are the data and not only
        // the drawing: the regions are found from them, and they work in
        // plain as much as anywhere. Plain simply does not draw them.
        setRods(drawn)
        if (drawn === null || atomView) return
        // One dispatch for both kinds. They differ only in how they are
        // extended: a rung meets the ribbon at both ends, a stub at one.
        // The stubs in two colours. A base the annotation left unpaired
        // inside a duplex is a different thing from one that is genuinely on
        // its own, and in one colour the second is lost among the first.
        const inside = inHelixFor(drawn, annotation)
        const vectors = [
          ...rodVectors(drawn.rods, colourMode, ROD_OVERHANG, ROD_OVERHANG, 'p'),
          ...rodVectors(
            drawn.stubs.filter((stub) => !inside.all.has(stub.annotation_id)),
            colourMode,
            ROD_OVERHANG,
            0,
            'u'
          ),
          ...rodVectors(
            drawn.stubs.filter((stub) => inside.all.has(stub.annotation_id)),
            colourMode,
            ROD_OVERHANG,
            0,
            'u',
            DUPLEX_UNPAIRED
          ),
        ]
        if (vectors.length > 0) dispatch(addVectors(vectors))

        // The backbone's rods go in at the same point and for the same
        // reason: a vector change races a molecule delete, and here there is
        // nothing left to race.
        dispatch(removeVectorsMatchingIDString(STEP_ID))
        // `drawn === null` is the pair view, which has returned above: the
        // whole structure's backbone over two residues would be a thicket of
        // rods belonging to a molecule that is not on screen.
        if (showSteps && steps !== null) {
          const backbone = stepVectors(steps)
          if (backbone.length > 0) dispatch(addVectors(backbone))
        }
      }

      // Everything this run put in the scene, so that a run which loses the
      // race can take its own work back out again.
      //
      // The list above is the one the container keeps, and it is only as
      // current as the last render -- so a molecule added by a run that was
      // cancelled mid-flight is not in it, and the next run walks straight
      // past it. The molecule is then in the scene with nothing referring to
      // it, and nothing will ever delete it: its buffers stay on screen for
      // the rest of the session, so a pair view would show the whole
      // structure's ribbon behind the pair.
      //
      // Two cancelled runs are routine rather than exotic. StrictMode mounts
      // this effect, tears it down and mounts it again, and clicking a second
      // row before the first has drawn does the same thing.
      const made: MoorhenMolecule[] = []

      // `carbon` recolours the molecule's carbons only. A blanket colour rule
      // does take effect for them -- what it cannot do is override the rest,
      // so nitrogen, oxygen and phosphorus keep coot's element colours. That
      // is exactly what is wanted: the chemistry stays readable, and the
      // carbon colour is what tells the three molecules apart.
      const make = async (
        text: string,
        label: string,
        carbon?: string,
        style: string = 'CBs',
        allAtoms = false,
        // Residues within this molecule to paint in a second colour. The pair
        // uses it to stand out from the neighbourhood it now shares a molecule
        // with. Rules are added before the draw, because a representation
        // binds to the list as it stands when it is created.
        highlight?: { cids: string[]; colour: string }
      ) => {
        const mol = new MoorhenMolecule(instance)
        // Recorded before anything is awaited. A run cancelled while this
        // molecule was loading or drawing still leaves its buffers in the
        // scene, and recording it only once it had drawn successfully is
        // exactly the case that got missed.
        made.push(mol)
        mol.setBackgroundColour(backgroundColor)
        mol.defaultBondOptions.smoothness = defaultBondSmoothness
        // Bond width is left at Moorhen's default. Widening it for the
        // reference, to make a coincident overlay visible, drew the bonds
        // wrong -- atoms as loose blobs with the sticks between them missing.
        await mol.loadToCootFromString(text, label)
        if (mol.molNo === null || mol.molNo === -1) throw new Error(`could not load ${label}`)
        // Before the first draw, not after: a representation binds to the
        // colour-rule list as it stands the moment it is created.
        if (carbon !== undefined) {
          mol.defaultColourRules = []
          // A colour rule is applied two different ways depending on the
          // style: bond styles (CBs, CAs, ligands, VdwSpheres) read the
          // `colour` argument, while everything else -- ribbons included --
          // issues coot's add_colour_rule. 0.22 needed the arguments for that
          // second path passed in by hand, and passing [] left ribbons with a
          // rule carrying nothing, so they rendered default white whichever
          // mode was selected. ColourRule.getCootColourRuleArgs builds them
          // itself now, so there is nothing to get wrong here.
          mol.addColourRule('cid', '/*/*/*/*', carbon, false, allAtoms)
        }
        if (highlight !== undefined && highlight.cids.length > 0) {
          // A second rule rather than a different first one. For a bond style
          // every rule is flattened into one {cid, rgba} list and handed to
          // coot's shim_set_bond_colours, so the narrower selections here win
          // over the molecule-wide rule above without replacing it.
          //
          // It goes second for another reason too: Moorhen reads
          // applyColourToNonCarbonAtoms off the *first* rule only (its own
          // FIXME), so the blanket rule has to keep that slot or this one
          // would decide it for the whole molecule.
          const encoded = highlight.cids.map((cid) => `${cid}^${highlight.colour}`).join('|')
          const rule = new ColourRule(
            'cid',
            '/*/*/*/*',
            highlight.colour,
            mol.commandCentre,
            true,
            allAtoms,
            encoded
          )
          rule.setParentMolecule(mol)
          mol.defaultColourRules = [...mol.defaultColourRules, rule]
        }
        await mol.fetchIfDirtyAndDraw(style)
        dispatch(addMolecule(mol))
        return mol
      }

      try {
        if (detail === null) {
          {
            // The ribbon is white in every mode, and the colour is carried
            // entirely by the rods.
            //
            // It used to be the other way round: residues took the class or
            // score colour through a Moorhen *multi* colour rule
            // ("cid^colour|cid^colour|..."), one selection per contiguous run.
            // That answered the question twice once the rods existed, and it
            // answered it worse -- a residue in two pairs can only show one of
            // them, so the ribbon had to pick a winner, while a rod is one
            // object per annotation and simply shows both. It was also the
            // expensive half: 8B0X alone produced 2,227 selections in a 51 kB
            // rule, and resolving that many against a hundred thousand atoms
            // is what kept large structures off the screen.
            //
            // So the mode is no longer sent to structure_view at all. "plain"
            // asks it for the document and no rules, and one flat white rule
            // covers the molecule.
            const view = await structureView('plain', model, CANONICAL.join(','))
            if (cancelled) return

            const mol = new MoorhenMolecule(instance)
            made.push(mol)
            mol.setBackgroundColour(backgroundColor)
            mol.defaultBondOptions.smoothness = defaultBondSmoothness
            await mol.loadToCootFromString(view.mmcif, annotation.entry_id)
            if (mol.molNo === null || mol.molNo === -1)
              throw new Error('could not load the structure')
            // Before the first draw, not after: a representation binds to the
            // colour-rule list as it stands the moment it is created. Without
            // a rule coot colours by chain, which is a third colour scheme
            // competing with the rods for no reason.
            //
            // Plain is the exception, because there are no rods in it to
            // compete with. It is the mode for looking at the model itself,
            // so coot's own colouring is what it wants -- carbons by chain,
            // everything else by element -- and a flat white one would make
            // an all-atom draw unreadable.
            if (!atomView) {
              mol.defaultColourRules = []
              mol.addColourRule('cid', '/*/*/*/*', RIBBON_COLOUR, false, true)
            }

            // No base ladder. A CRs draw of a nucleic acid is two meshes: the
            // ribbon, and a second one of stick bases that M2T adds only when
            // the molecule reports it has nucleotides
            // (MoorhenMoleculeRepresentation, "m2tStyle === 'Ribbon' &&
            // parentMolecule.hasDNA"). That flag is parsed from the sequences
            // and read in exactly that one place, so clearing it here means
            // precisely "ribbon without the ladder" and nothing else.
            //
            // The ladder is what the rods replace. It marks where each base
            // is; a rod says which two are paired, and carries the pair's own
            // class or score as its colour, which a per-residue stick cannot.
            // Drawn together they would be the same information twice, with
            // the ladder's sticks crossing the rungs.
            mol.hasDNA = false
            // Plain asks for the atoms and nothing else: no ribbon over them,
            // and -- in showRods -- no rods either. The other two modes are
            // about what the annotation says, which is what the rods carry
            // and what the ribbon exists to hang them on. This one is about
            // what is in the file, so it draws the bonds and gets out of the
            // way.
            if (atomView) {
              await mol.fetchIfDirtyAndDraw('CBs')
            } else {
            // Ribbon generation can fail outright on a structure coot cannot
            // trace a polymer through. Moorhen does not notice: buildBuffers
            // dereferences the mesh it never got ("cannot read properties of
            // undefined, reading 'length'") and the viewer is left empty with
            // nothing to explain it. All-atom bonds always draw, so that is
            // the fallback, and it says so rather than looking like a choice.
            try {
              await mol.fetchIfDirtyAndDraw('CRs')
            } catch (err) {
              if (cancelled) return
              console.warn('ribbons failed; falling back to bonds', err)
              // The half-built ribbon has to go first. fetchIfDirtyAndDraw
              // pushes its representation before drawing, so a throw leaves it
              // behind -- and drawing bonds on top then shows fragments of
              // cartoon *and* a full set of sticks.
              for (const rep of mol.representations.filter(
                (r: { style: string }) => r.style === 'CRs'
              )) {
                mol.removeRepresentation(rep.uniqueId)
              }
              // The rule survives the removal -- it is the molecule's, not the
              // representation's -- and it already applies to every atom, not
              // just the carbons, so the all-atom fallback comes out white
              // too. CPK colours here would swamp the rods.
              try {
                await mol.fetchIfDirtyAndDraw('CBs')
                setProblem('this structure could not be drawn as ribbons — showing all atoms')
              } catch {
                // Both styles gone means the molecule produced no mesh at all,
                // and Moorhen reports that only as a null dereference. Say
                // what is actually true instead of passing that on.
                setProblem('this structure could not be drawn')
              }
            }
            }
            dispatch(addMolecule(mol))
            if (cancelled) return

            // The rungs. Drawn after the molecule because they are measured
            // against it -- if the ribbon failed and this is the all-atom
            // fallback, the rods still land on the same coordinates.
            //
            // One dispatch for all of them: Moorhen packs every solid vector
            // into a single instanced buffer, so a ribosome's worth of rods is
            // one draw call rather than one per pair.
            const drawn = await pairVectors(
              colourMode === 'uniform' ? 'plain' : colourMode,
              model,
              CANONICAL.join(',')
            )
            if (cancelled) return
            // Before showRods, which is what wakes the region effect.
            wholeMolecule.current = mol
            showRods(drawn)

            await mol.centreOn('/*/*/*/*', true, true)
            openSlab()
          }
        } else {
          // One pair and its neighbourhood, in one molecule, with the curated
          // reference laid over it. A separate extract rather than a selection
          // on the full structure: it is a few hundred atoms instead of a
          // ribosome.
          //
          // One molecule because the backbone has to run through it. Split per
          // colour -- which is how this worked until Moorhen 1.x -- a pair
          // residue and its neighbour were in different molecules, coot never
          // saw them as consecutive, and the phosphodiester bond between them
          // was missing at every radius.
          const observed = await make(
            detail.structure,
            `pair ${detail.pair_id}`,
            ENV_COLOUR,
            'CBs',
            false,
            { cids: detail.pair_cids, colour: PAIR_COLOUR }
          )

          if (showReference && detail.reference !== null && fit !== undefined && referenceText) {
            // Already fetched: its residue names were needed to decide the
            // overlay's ordering before the transform existed.
            const text = transformCif(referenceText, fit.transform)
            if (cancelled) return
            // Every atom, not just the carbons. The reference is an overlay
            // and has to read as one at a glance; left with element colours
            // its nitrogens, oxygens and phosphates are indistinguishable
            // from the observed pair's, so it stops looking gold at all.
            await make(text, detail.reference, REFERENCE_COLOUR, 'CBs', true)
          }

          // The bodyframe definition's own nearest reference, laid down by its
          // own superposition. One transform, not three: that definition is a
          // single fit over all eight atoms, so there is nothing to choose
          // between -- the fit buttons above belong to the frame overlay only.
          if (SHOW_ALT_METRICS && showBodyframe && detail.bodyframe !== null && bodyframeText) {
            const text = transformCif(
              bodyframeText,
              detail.bodyframe.fit.transform,
              BODYFRAME_CHAINS
            )
            if (cancelled) return
            await make(text, `${detail.bodyframe.reference} (tgm)`, BODYFRAME_COLOUR, 'CBs', true)
          }

          if (cancelled) return
          // No rods over a single pair: the two residues on screen are the
          // pair, so a rod between them would say nothing the view does not.
          showRods(null)
          // Framed on the pair, not on the molecule: the molecule is now the
          // whole neighbourhood, and centring on all of it would pull the
          // camera back to the radius and put the pair somewhere inside.
          //
          // The two residues are usually in different chains, which no single
          // coot selection covers without also catching residues that happen
          // to share a number, so their atoms are fetched per selection and
          // averaged here. setOrigin takes the negated mean, as centreOn's own
          // arithmetic does; the zoom is the fixed one centreOn uses for any
          // selection narrower than a whole molecule, which is what the pair
          // molecule's own diameter used to work out to anyway.
          const framing = detail.pair_cids.length > 0 ? detail.pair_cids : ['/*/*/*/*']
          const atoms = (await Promise.all(framing.map((cid) => observed.gemmiAtomsForCid(cid))))
            .flat()
            .filter((atom) => atom !== undefined)
          if (cancelled) return
          if (atoms.length > 0) {
            const mean = atoms.reduce<number[]>(
              (acc, atom) => [acc[0] + atom.x, acc[1] + atom.y, acc[2] + atom.z],
              [0, 0, 0]
            )
            dispatch(
              setOrigin(mean.map((c: number) => -c / atoms.length) as [number, number, number])
            )
            dispatch(setZoom(0.4))
          } else {
            await observed.centreOn('/*/*/*/*', true, true)
          }
          openSlab()
        }
      } catch (err) {
        if (!cancelled) setProblem(err instanceof Error ? err.message : String(err))
      } finally {
        drawing.current = false
        if (cancelled) {
          // Whatever this run managed to draw before it was overtaken. Undone
          // here rather than left to the next run, which cannot see it.
          for (const mol of made) {
            // A molecule that never finished loading has no imol to close, so
            // delete() can reject; the point here is its buffers, which it
            // drops before it gets that far.
            try {
              await mol.delete()
            } catch {
              /* never loaded */
            }
            dispatch(removeMolecule(mol))
          }
          // Not the rods: they go in synchronously after a cancelled check,
          // so a run that was overtaken never added any -- and clearing them
          // here by their shared id would take the live run's with them.
        } else {
          setBusy(false)
        }
      }
    }

    void load()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    cootInitialized,
    annotation,
    detail,
    colourMode,
    fitId,
    showReference,
    showBodyframe,
    bodyframeText,
    radius,
    model,
    skipWhole,
    openSlab,
    pairVectors,
  ])

  // Applied here rather than in the load, so toggling costs a visibility flip
  // and a redraw instead of reading the structure again. `rods` is in the
  // dependencies because it is set at the end of every whole-structure load:
  // a molecule drawn while the ribbon is hidden has to be hidden too.
  //
  // show()/hide() only flip each buffer's `visible`, so this does not go
  // anywhere near the buffer-list bookkeeping that the deletion path has to
  // be so careful about.
  useEffect(() => {
    if (detail !== null) return
    for (const mol of (moleculesRef.current ?? []) as MoorhenMolecule[]) {
      for (const rep of mol.representations) {
        if (!shown) {
          rep.hide()
          continue
        }
        rep.show()
        // Writes the alpha into the mesh's own colour buffers and marks them
        // transparent, so it has to be re-applied to each newly drawn
        // molecule -- which is what `rods` in the dependencies is for.
        rep.setNonCustomOpacity(ribbonOpacity)
      }
    }
    dispatch(setRequestDrawScene(true))
  }, [shown, ribbonOpacity, detail, rods, dispatch])

  // Flipping the backbone switch is a vector change and nothing else, so it
  // runs on its own rather than redrawing the scene.
  //
  // Never while a draw is in flight, though. A vector change makes
  // MoorhenWebMG rebuild and republish the buffer list asynchronously, and
  // the load deletes the previous molecules in a loop that must stay atomic
  // for exactly that reason -- a dispatch landing in the middle of it is
  // undone, and the deleted molecule's buffers come back from the dead and
  // stay on screen for the rest of the session. Switching the colour mode
  // flips `atomView`, which fires this effect in the same breath as that
  // deletion, and what came back was the whole structure drawn as atoms
  // sitting behind the ribbon.
  //
  // So: while busy, do nothing and let showRods put the rods in at the point
  // the load has made safe. `busy` is in the dependencies, so this runs
  // again the moment the draw is over and the state is settled.
  useEffect(() => {
    if (drawing.current) return
    dispatch(removeVectorsMatchingIDString(STEP_ID))
    if (!showSteps || steps === null || atomView || detail !== null) return
    const backbone = stepVectors(steps)
    if (backbone.length > 0) dispatch(addVectors(backbone))
  }, [showSteps, steps, atomView, detail, busy, dispatch])

  /**
   * The protein, as a second molecule, when it has been asked for.
   *
   * It has to be a second one because the first does not contain any: the
   * document `structure_view` writes holds the polynucleotide chains and
   * nothing else, which is right for everything else the viewer does -- the
   * rods, the regions, the colour rules are all about the nucleic acid, and
   * on a ribosome the protein is most of the atoms in the file. So the
   * protein is not loaded until it is wanted, and what it is loaded from is
   * the annotated mmCIF, which is the whole deposited model.
   *
   * It is **not** put in the store, and it **outlives the loads**. Both of
   * those are the same lesson, learned the same way.
   *
   * A molecule in the store is the whole-structure load's to delete as well
   * as this effect's, and the two cannot agree on whether it is still there:
   * the container's molecule list is only as current as the last render, so
   * each side can miss it. Owned outright, it is deleted exactly once.
   *
   * And it is kept across a reload rather than taken down and put back. A
   * colour-mode change reloads the structure, which ends by dispatching the
   * rods -- and a delete that lands while Moorhen is rebuilding its vector
   * buffers is read back out of the list it is rebuilding from, so the
   * protein came back from the dead and sat there with no molecule left that
   * could remove it. (Counted: four buffers in the scene with the protein up,
   * five after a colour change, four again with the protein switched off.)
   * The same hazard as the ribbon that haunted the pair view, from the same
   * cause. Nothing about the protein changes when the rods are recoloured, so
   * the fix is to leave it alone: `rods` is in the dependencies only so that
   * a first draw waits for the load to finish, and a run that finds the
   * protein already up does nothing at all.
   *
   * Which means it is taken down on the three occasions it should be -- the
   * button off, a pair opened, another structure analysed -- and never in the
   * middle of a reload.
   *
   * The cost of being outside the store is the ribbon checkbox and its
   * opacity slider, which walk it and so do not reach this. The protein has
   * its own button, which is the control for it.
   *
   * Only the protein chains are drawn, and they are found by asking the
   * molecule rather than by reading the file: Moorhen parses a polymer type
   * per chain on load, and 1 and 2 are the two peptide senses.
   */
  useEffect(() => {
    // What should be on screen: an entry id, or nothing.
    const want = showProtein && detail === null ? annotation.entry_id : null
    proteinWanted.current = want

    // Take down what is up, if it is not what is wanted.
    const held = protein.current
    if (held !== null && held.entry !== want) {
      protein.current = null
      void queueProteinWork(async () => {
        await held.mol.delete()
        dispatch(setRequestDrawScene(true))
      })
    }
    // Already up, already on its way, or nothing to do yet.
    if (want === null || protein.current !== null || proteinDrawing.current) return
    if (rods === null) return

    const cancelled = () => proteinWanted.current !== want
    let drawn: MoorhenMolecule | null = null

    const draw = async () => {
      try {
        // Asked for once per structure. The whole-structure load empties the
        // store, so this effect runs again after every one of them -- a
        // colour-mode change included -- and on a ribosome the document is
        // some 17 MB to write out and hand across. Coot still has to read it
        // each time; the worker does not have to write it each time.
        if (fullMmcif.current?.entry !== annotation.entry_id) {
          fullMmcif.current = { entry: annotation.entry_id, text: await exportMmcif() }
        }
        const text = fullMmcif.current.text
        if (cancelled()) return
        const mol = new MoorhenMolecule(instance)
        mol.setBackgroundColour(backgroundColor)
        try {
          await mol.loadToCootFromString(text, `${annotation.entry_id} protein`)
          if (cancelled()) return
          if (mol.molNo === null || mol.molNo === -1)
            throw new Error('could not load the protein')

          const chains = (mol.sequences ?? [])
            .filter((seq: { type: number }) => PROTEIN_POLYMER.includes(seq.type))
            .map((seq: { chain: string }) => seq.chain)
          if (chains.length === 0) {
            setProblem('there is no protein in this structure')
            return
          }

          // Before the representation, which binds the colour-rule list as it
          // stands when it is made -- the same rule the nucleic acid's white
          // ribbon follows, and for the same reason.
          mol.defaultColourRules = []
          mol.addColourRule('cid', '/*/*/*/*', PROTEIN_COLOUR, false, true)
          // The nucleic acid chains are in this document too, and a ribbon
          // over a molecule that reports nucleotides comes with the base
          // ladder M2T adds for them. They are not drawn here and the first
          // molecule already has rods where its ladder would be.
          mol.hasDNA = false
          // One selection naming all the chains: `//A,B,C,D/*/*`.
          //
          // Not `//A/*/*||//B/*/*`, which is how a multi-part selection is
          // written everywhere else in here and which coot rejects outright
          // in a representation -- an unmessaged WebAssembly exception, the
          // whole of whose console form is `{stack: undefined}`. 1NVP, four
          // protein chains around a DNA duplex, was the one that showed it;
          // 1B23 has a single protein chain and so never used the join at
          // all. A comma list inside the chain field is the form that works.
          const cid = `//${chains.join(',')}/*/*`
          try {
            await mol.addRepresentation('CRs', cid)
          } catch (err) {
            // Chain by chain instead, skipping any coot will not take. The
            // selection grammar has been wrong twice now, so losing the whole
            // protein to one awkward chain is not a risk worth carrying --
            // and a representation each is only costly on a structure with
            // very many of them.
            console.warn(`coot would not draw ${cid}: ${describeCoot(err)}`)
            let drew = 0
            for (const chain of chains) {
              try {
                await mol.addRepresentation('CRs', `//${chain}/*/*`)
                drew += 1
              } catch (one) {
                console.warn(`coot would not draw chain ${chain}: ${describeCoot(one)}`)
              }
            }
            if (drew === 0) throw new Error('coot would draw none of the protein chains')
          }
          if (cancelled()) return
          // Handed over only now that it is whole, for the reason the region
          // effect gives: a molecule pushed before its representation is
          // drawn can be deleted mid-draw and leave its buffers behind.
          drawn = mol
          protein.current = { entry: want, mol }
          dispatch(setRequestDrawScene(true))
        } finally {
          // Loaded but not handed over -- cancelled, no protein in it, or a
          // throw on the way -- so it is this run's to take back out.
          if (drawn === null) {
            try {
              await mol.delete()
            } catch {
              /* never loaded */
            }
          }
        }
      } catch (err) {
        if (!cancelled()) {
          console.warn('could not draw the protein', err)
          setProblem('the protein could not be drawn')
        }
      }
    }

    proteinDrawing.current = true
    void queueProteinWork(draw).finally(() => {
      proteinDrawing.current = false
      // Look again, but only if this draw was overtaken -- the button turned
      // off and on again while the file was loading -- which leaves nothing
      // on screen and nothing scheduled, because the run that overtook it
      // found a draw in flight and stood down.
      //
      // Only then. Ticking unconditionally retries a draw that *failed*, and
      // since it fails again the tick comes round again: 1NVP, whose protein
      // coot would not select, tried forty-six times before the button was
      // let go of. A draw that got as far as finishing has had its turn.
      if (cancelled()) setProteinTick((n) => n + 1)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    showProtein,
    detail,
    rods,
    annotation,
    instance,
    backgroundColor,
    exportMmcif,
    proteinTick,
    queueProteinWork,
    dispatch,
  ])

  // The protein is nobody else's to delete, so going away has to take it.
  useEffect(() => {
    return () => {
      const held = protein.current
      protein.current = null
      proteinWanted.current = null
      if (held !== null) void held.mol.delete()
    }
  }, [])

  /**
   * The region surfaces: one fragment molecule per region, cut from the
   * structure already drawn and surfaced on its own.
   *
   * Separate from the load so that turning regions on, or changing which kinds
   * are up, costs a few surfaces rather than reading the whole structure
   * again. The fragments belong to this effect alone -- coot makes them
   * without putting them in the store -- so it has to delete them itself, and
   * the rules about when it may are on `made` below.
   */
  useEffect(() => {
    if (detail !== null || rods === null) {
      setRegionReport(null)
      return
    }

    const mol = wholeMolecule.current
    if (mol === null) return

    let cancelled = false
    // Fragment molecules, one per region. `copyFragmentUsingCid` makes them in
    // coot and hands them back without putting them in the store, so nothing
    // else knows about them: not the container's molecule list, not the load's
    // delete loop, not the ribbon's show/hide. That is convenient -- they are
    // not mistaken for the structure -- and it means this effect owns them
    // outright and has to delete them itself.
    // A fragment joins this list only once its surface is drawn, and until
    // then the iteration that made it deletes it itself. Pushing it earlier
    // leaks: the teardown deletes what it finds and empties the list, so a
    // fragment still inside `addRepresentation` gets deleted and *then* has
    // its surface drawn, leaving buffers in the scene with no molecule left to
    // take them away -- a region that stays on screen after the checkbox is
    // off, and that every redraw adds another of.
    const made: Awaited<ReturnType<typeof mol.copyFragmentUsingCid>>[] = []

    /** Delete every fragment handed over so far, once. */
    const dispose = () => {
      for (const frag of made.splice(0)) {
        try {
          void frag.delete()
        } catch {
          /* already gone */
        }
      }
    }

    const draw = async () => {
      if (!showRegions) {
        setRegionReport(null)
        return
      }

      // Every chosen kind is clustered before any of it is drawn, so the limit
      // below is on the whole picture rather than on each kind in turn: three
      // kinds of eight regions each is twenty-four surfaces, however
      // reasonable each one looked on its own.
      const found = REGION_KINDS.filter((kind) => regionKinds.includes(kind)).map((kind) => ({
        kind,
        regions: findRegions(kind, rods, annotation, REGION_CUTOFF, REGION_MIN),
      }))
      const byKind = Object.fromEntries(found.map((f) => [f.kind, f.regions.length]))
      const all = found.flatMap((f) => f.regions.map((region) => ({ kind: f.kind, region })))

      // Past the limit, the largest rather than none.
      //
      // Refusing outright was the first answer and the wrong one: a structure
      // with thirty-three regions is exactly the one where the question "where
      // is this concentrated" has an answer, and being told only the number is
      // no help. The regions come out of `clusterRods` biggest first, so the
      // ones kept are the ones that were worth a surface, and the ones dropped
      // are three-rod clusters that would have been lost in the rest anyway.
      // The count says how many were left out, and the button beside it draws
      // them.
      const drawing =
        drawAllRegions || all.length <= REGION_LIMIT
          ? all
          : [...all]
              .sort((a, b) => b.region.rods.length - a.region.rods.length)
              .slice(0, REGION_LIMIT)
      setRegionReport({ byKind, total: all.length, drawn: drawing.length })
      if (drawing.length === 0) return

      for (const { kind, region } of drawing) {
        // Each kind's own colour, so they are told apart when up together.
        const colour = REGION_KIND_COLOUR[kind]
        if (cancelled) return
        const cid = regionSelection(region)
        if (cid === '') continue
        try {
          // The region is cut out as a molecule of its own, and the surface
          // is drawn over the whole of it.
          //
          // Not a representation on the structure with a cid, which is what
          // this did first: `MetaBalls` honours a cid but its ball radius is
          // fixed at 0.67 A inside Moorhen, so the envelope was a bumpy cast
          // of the atoms and there was no way to smooth it. `gaussian` is
          // the tunable one and ignores the cid completely -- one residue
          // and the whole molecule give the same mesh -- so the only way to
          // aim it at part of a structure is to hand it a molecule that *is*
          // that part.
          const frag = await mol.copyFragmentUsingCid(cid, false)
          try {
            if (cancelled) return
            // The atoms have to be fetched before anything can be drawn from
            // them. `copyFragmentUsingCid` only does that on the recentring
            // path -- which is no use here, since the camera belongs to the
            // structure -- so without this the fragment has no gemmi
            // structure, the surface comes back empty, and Moorhen reports
            // it as buildBuffers dereferencing a mesh it never got.
            await frag.updateAtoms()
            if (cancelled) return
            // Sized to the region, not to the largest one: see
            // REGION_SURFACE_SMALL.
            frag.gaussianSurfaceSettings =
              regionResidueCount(region) <= REGION_SMALL ? REGION_SURFACE_SMALL : REGION_SURFACE
            await frag.addRepresentation(
              'gaussian',
              '/*/*/*/*',
              false,
              [new ColourRule('molecule', '//', colour, frag.commandCentre, false, true)],
              undefined,
              undefined,
              undefined,
              REGION_OPACITY
            )
            if (cancelled) return
            // Handed over only now that it is whole. Until this line the
            // fragment is this iteration's to delete, which is the point:
            // see the comment on `made`.
            made.push(frag)
          } finally {
            if (!made.includes(frag)) void frag.delete()
          }
        } catch (err) {
          // A selection coot cannot parse throws a WebAssembly exception
          // with no message. Caught so one bad region does not take the rest.
          console.warn('could not draw a region', cid, err)
        }
      }
    }

    // Disposal is synchronous and not awaited: delete() drops a fragment's
    // buffers before its first await, so a whole batch lands in one go rather
    // than interleaving with whatever else is touching the scene.
    void draw().finally(() => {
      if (cancelled) dispose()
    })
    return () => {
      cancelled = true
      dispose()
    }
  }, [showRegions, regionKinds, drawAllRegions, colourMode, rods, detail, annotation])

  // The rods outlive this component otherwise: they are store state, not
  // children, so closing the viewer would leave them in the scene.
  useEffect(
    () => () => {
      dispatch(removeVectorsMatchingIDString(ROD_ID))
    },
    [dispatch]
  )

  return (
    <div className="viewer">
      <div
        className="viewer-canvas"
        ref={canvasWrapper}
        // Moorhen shows a label for the atom under the cursor and clears it on
        // the next hover -- so leaving the canvas, especially quickly, leaves
        // the last label stranded on screen. It is fixed-position, so it ends
        // up floating over the table. Clearing the hovered atom on the way out
        // dismisses it.
        onPointerLeave={() =>
          dispatch(setHoveredAtom({ molecule: null, cid: null, atomInfo: null }))
        }
      >
        {busy && <div className="viewer-busy">Loading…</div>}
        {!busy && detail === null && skipWhole && (
          <div className="viewer-oversized">
            <strong>Too large to draw</strong>
            <p>
              {pairs.toLocaleString()} base pairs in this model. Drawing the whole structure takes
              minutes, and on a structure this size it often fails outright.
            </p>
            <p>Click a row instead — one pair is a few hundred atoms, and it opens at once.</p>
            <button className="ghost small" onClick={() => setDrawAnyway(true)}>
              Draw it anyway
            </button>
          </div>
        )}
        <MoorhenContainer {...collectedProps} />
      </div>

      <div className="viewer-panel">
        {detail === null ? (
          <>
            <div className="viewer-hint">
              <strong>{annotation.entry_id}</strong>
              <span className="dim">
                {skipWhole
                  ? `${pairs.toLocaleString()} base pairs — too large to draw`
                  : (hint ?? 'click a row to focus one base pair')}
              </span>
            </div>
            {/* The legend describes the rods, which are the only coloured
                thing in the view -- and it lists only the groups actually on
                screen, so a structure with no of-concern pair does not get a
                swatch for one. */}
            {rodGroups.length > 0 && (
              <div className="legend">
                {legendKeys(colourMode, rodGroups).map((key) => (
                  <span key={key}>
                    <i style={{ background: groupColour(key, colourMode) }} />
                    {BAND_LABEL[key] ?? key}
                  </span>
                ))}
              </div>
            )}
            {!skipWhole && (
              <label className="checkline">
                <input
                  type="checkbox"
                  checked={shown}
                  onChange={(e) => setShown(e.target.checked)}
                />
                {/* The same switch either way -- it hides the molecule's
                    representations, whichever they are -- but calling an
                    all-atom draw a ribbon would be a lie, and the white
                    swatch means nothing once coot is doing the colouring. */}
                <span>{atomView ? 'Atoms and bonds' : 'Backbone ribbon'}</span>
                {!atomView && (
                  <span className="swatch" style={{ background: RIBBON_COLOUR }} />
                )}
              </label>
            )}
            {!skipWhole && steps !== null && steps.steps.length > 0 && (
              <label className="checkline">
                <input
                  type="checkbox"
                  checked={showSteps}
                  onChange={(e) => setShowSteps(e.target.checked)}
                />
                <span>NtC steps and puckers</span>
                <span className="swatch" style={{ background: PUCKER_COLOUR.north }} />
                <span className="swatch" style={{ background: PUCKER_COLOUR.south }} />
              </label>
            )}
            {/* Nothing to cluster of any kind -- 6ROS, whose every pair is to
                a symmetry mate and so has no rod -- and the whole control
                would be three dead buttons. */}
            {!skipWhole &&
              regionCounts !== null &&
              rods !== null &&
              REGION_KINDS.some((kind) => regionCounts[kind] > 0) && (
                <>
                  <label className="checkline">
                    <input
                      type="checkbox"
                      checked={showRegions}
                      onChange={(e) => setShowRegions(e.target.checked)}
                    />
                    <span>Regions of interest</span>
                    {showRegions &&
                      chosenKinds.map((kind) => (
                        <span
                          key={kind}
                          className="swatch"
                          style={{ background: REGION_KIND_COLOUR[kind] }}
                        />
                      ))}
                  </label>
                  {showRegions && (
                    <div className="region-kinds">
                      {REGION_KINDS.map((kind) => {
                        // A kind with nothing to cluster is shown and disabled
                        // rather than hidden: that a structure has no unpaired
                        // bases at all is worth seeing, and a row of buttons
                        // that changes length as the structure changes is
                        // harder to use than one that does not.
                        const candidates = regionCounts[kind]
                        const on = regionKinds.includes(kind)
                        return (
                          <button
                            key={kind}
                            className={`chip${on ? ' active' : ''}`}
                            disabled={candidates === 0}
                            aria-pressed={on}
                            title={
                              candidates === 0
                                ? 'none in this structure'
                                : `${candidates.toLocaleString()} to cluster`
                            }
                            // Each kind on or off on its own: the three
                            // together answer where the unpaired stretch sits
                            // relative to the non-canonical pairs, which one
                            // at a time cannot.
                            onClick={() =>
                              setRegionKinds((current) =>
                                current.includes(kind)
                                  ? current.filter((k) => k !== kind)
                                  : [...current, kind]
                              )
                            }
                          >
                            <span
                              className="swatch"
                              style={{ background: REGION_KIND_COLOUR[kind] }}
                            />
                            {REGION_KIND_LABEL[kind]}
                          </button>
                        )
                      })}
                    </div>
                  )}
                  {showRegions && <p className="note">{regionNote()}</p>}
                  {/* The way past the limit, offered only where it bites. All
                      of them is often the wrong picture and always a slow one
                      -- a third of a second a surface -- but which of those
                      matters is the viewer's call, not this file's. Shaped
                      like the oversized-structure override above for the same
                      reason. */}
                  {showRegions && regionReport !== null && regionReport.total > REGION_LIMIT && (
                    <button
                      className="ghost small region-more"
                      onClick={() => setDrawAllRegions((all) => !all)}
                    >
                      {drawAllRegions
                        ? `Draw just the ${REGION_LIMIT} largest`
                        : `Draw all ${regionReport.total}`}
                    </button>
                  )}
                </>
              )}
            {!skipWhole && shown && (
              <label className="fade-line">
                <span className="dim">Opacity</span>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={ribbonOpacity}
                  onChange={(e) => setRibbonOpacity(Number(e.target.value))}
                  aria-label="Ribbon opacity"
                />
                <span className="mono">{Math.round(ribbonOpacity * 100)}%</span>
              </label>
            )}
            {/* Said rather than left to be noticed. A structure drawn with no
                rungs at all looks like a failure, and for 6ROS -- half a
                duplex, every pair of it to a symmetry mate -- it is the
                correct result. */}
            {rods !== null && atomView && (
              <p className="note">
                Atoms and bonds in coot's own colours, with no rods and no
                ribbon. The {rods.rods.length.toLocaleString()} base pair
                {rods.rods.length === 1 ? '' : 's'} are still what the regions
                above are found from.
              </p>
            )}
            {rods !== null && !atomView && (
              <p className="note">
                {rods.rods.length.toLocaleString()} base pair
                {rods.rods.length === 1 ? '' : 's'} drawn as rods
                {rods.stubs.length > 0 &&
                  `, ${rods.stubs.length.toLocaleString()} unpaired base${
                    rods.stubs.length === 1 ? '' : 's'
                  } as half rods`}
                {/* Which of them are only unannotated. Said here because the
                    number the summary above gives is every base in no pair,
                    and on a structure like 5C3E most of those are in a
                    duplex -- which is a different thing from the chain being
                    on its own, and the one the eye should go to. */}
                {stubsApart.inside.length > 0 &&
                  ` (${stubsApart.inside.length.toLocaleString()} of them inside a helix)`}
                {rods.symmetry_skipped > 0 &&
                  `, ${rods.symmetry_skipped.toLocaleString()} pair${
                    rods.symmetry_skipped === 1 ? '' : 's'
                  } to a symmetry mate not drawn here`}
                {rods.unplaceable > 0 &&
                  `, ${rods.unplaceable.toLocaleString()} with no anchor atoms`}
                .
              </p>
            )}
            {/* The backbone's own count, said for the same reason as the
                rods': a reader looking at a sparse picture should be able to
                tell "nothing to draw" from "drawn and not visible". */}
            {steps !== null && showSteps && !atomView && (
              <p className="note">
                {steps.steps.length.toLocaleString()} NtC step
                {steps.steps.length === 1 ? '' : 's'} and{' '}
                {steps.spurs.length.toLocaleString()} sugar
                {steps.spurs.length === 1 ? '' : 's'} along the backbone
                {steps.unplaceable > 0 &&
                  `, ${steps.unplaceable.toLocaleString()} step${
                    steps.unplaceable === 1 ? '' : 's'
                  } skipped for want of a phosphate (a 5' end, or a break)`}
                .
              </p>
            )}
          </>
        ) : (
          <>
            <div className="viewer-hint">
              <strong className="mono">
                {detail.pair[0]?.chain}/{detail.pair[0]?.comp}
                {detail.pair[0]?.seq} · {detail.pair[1]?.chain}/{detail.pair[1]?.comp}
                {detail.pair[1]?.seq}
              </strong>
              <span className="dim">
                {detail.subclass} · {detail.environment.length} residues within {radius} Å
              </span>
            </div>

            {detail.reference === null && (!SHOW_ALT_METRICS || detail.bodyframe === null) ? (
              <p className="note">
                This class has no curated reference library, so there is nothing to superimpose.
              </p>
            ) : (
              <>
                {detail.reference !== null && (
                  <>
                    <label className="checkline">
                      <input
                        type="checkbox"
                        checked={showReference}
                        onChange={(e) => setShowReference(e.target.checked)}
                      />
                      <span>Curated reference (RMSD)</span>
                      <span className="swatch" style={{ background: REFERENCE_COLOUR }} />
                    </label>
                    <p className="ref-name mono">{detail.reference}</p>

                    <div className="fits">
                      {fits.map((f) => (
                        <button
                          key={f.id}
                          className={`fit${f.id === fitId ? ' active' : ''}`}
                          onClick={() => setFitId(f.id)}
                          disabled={!showReference}
                          title={FIT_NOTE[f.id]}
                        >
                          <span className="fit-name">{FIT_LABEL[f.id]}</span>
                        </button>
                      ))}
                    </div>
                    <p className="note">{FIT_NOTE[fitId]}.</p>
                  </>
                )}

                {/* The second definition's own nearest reference. No fit
                    buttons: it is one superposition, so there is one way to
                    lay it down and it is the one its RMSD comes from. */}
                {SHOW_ALT_METRICS && detail.bodyframe !== null && (
                  <>
                    <label className="checkline">
                      <input
                        type="checkbox"
                        checked={showBodyframe}
                        onChange={(e) => setShowBodyframe(e.target.checked)}
                      />
                      {/* One flex item: .checkline is a flex row with a gap,
                          so a bare <sub> would be centred and spaced off
                          rather than tucked under the name. */}
                      <span>
                        Curated reference (RMSD<sub className="lc">tgm</sub>)
                      </span>
                      <span className="swatch" style={{ background: BODYFRAME_COLOUR }} />
                    </label>
                    <p className="ref-name mono">{detail.bodyframe.reference}</p>
                    <p className="note">
                      {detail.bodyframe.reference === detail.reference
                        ? 'the same curated pair, fitted over all eight comparison atoms at once'
                        : 'fitted over all eight comparison atoms at once'}
                      . The reference behind RMSD<sub className="lc">tgm</sub> and NAPASCO
                      <sub className="lc">hor</sub>.
                    </p>
                  </>
                )}
              </>
            )}
          </>
        )}

        {problem !== null && <pre className="error">{problem}</pre>}
      </div>
    </div>
  )
}
