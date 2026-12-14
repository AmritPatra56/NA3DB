// The shape of the document produced by napair::to_json (NAPAIR_C
// include/napair/json_io.hpp). Mirrored by hand rather than generated, so any
// change on the C++ side shows up here as a type error rather than as
// undefined at runtime.
//
// mmCIF's '.' (inapplicable) and '?' (unknown) both arrive as null.

export interface Residue {
  label_asym_id: string | null
  label_entity_id: string | null
  label_seq_id: string | null
  label_comp_id: string | null
  pdb_ins_code: string | null
  label_alt_id: string | null
  struct_oper_id: string | null
  auth_asym_id: string | null
  auth_seq_id: string | null
  /** Human-readable label the C++ assembles, e.g. "E/U33.A". */
  display: string
}

/**
 * The bodyframe_trimgeo score, which the table shows as RMSD_tgm and
 * NAPASCO_tgm.
 *
 * A second definition of the same quantity, not a refinement of the first. It
 * differs in both halves of the calculation: the RMSD is one superposition
 * over all eight comparison atoms of the pair taken as a single rigid body,
 * rather than the average of two one-sided fits, and the five nearest
 * distances are aggregated by a trimmed geometric mean rather than by
 * 1/sqrt(sum of squares). It therefore has its own CDF calibration, its own
 * preferred/of_concern verdict, and its own nearest curated reference — which
 * is frequently a different file from the frame definition's.
 *
 * The two scores are not comparable in absolute value, only in what they rank.
 */
/**
 * One of the k curated references a score was measured against, closest first.
 *
 * Worth having all of them because the RMSD column and the score describe
 * different references: the RMSD is the nearest one, which the trimmed
 * geometric mean then discards along with the furthest. A pair 0.05 Å from one
 * reference and 0.25 Å from the rest gets a flattering RMSD and a poor score,
 * and only the list tells that apart from a genuine neighbourhood of matches.
 *
 * Absent — not an empty array — when validation did not run.
 */
export interface Neighbour {
  rmsd: number | null
  curated_bp: string | null
}

export interface BodyframeValidation {
  rmsd: number | null
  napasco: number | null
  /** "preferred" | "of_concern" | "not_applicable", scored on its own curves. */
  annotation: string | null
  nearest_curated_bp: string | null
  nearest?: Neighbour[]
}

/**
 * The holdout-radius calibration of the bodyframe metric, shown as
 * NAPASCO_hor.
 *
 * Not a third geometry: the RMSD, the nearest reference and the trimmed
 * geometric mean behind it are the ones in `bodyframe`. Only the curve the
 * metric is read against differs.
 *
 * The bodyframe curves are fitted to reference-to-reference distances by
 * leave-one-out, then applied to query-to-reference distances. Those two agree
 * only where the curated references sample a subclass as evenly as real pairs
 * occupy it; where they do not, the curve describes a neighbourhood no
 * observed pair can reach and the score collapses towards zero however good
 * the pair is. The HOR curves are fitted to the same references with one
 * change: when a reference is measured against the others, neighbours closer
 * than that subclass's radius are left out, so it is measured the way an
 * observed pair is — an observed pair having no near-twin of itself in the
 * library.
 *
 * The radius is tuned per subclass rather than assumed, and 26 of the 70
 * subclasses come out at zero and are calibrated exactly as before. Nothing is
 * pruned from the library; only the calibration differs. That is why both
 * scores are shown rather than one replacing the other.
 */
export interface HorValidation {
  napasco: number | null
  /** "preferred" | "of_concern" | "not_applicable", on the HOR curves. */
  annotation: string | null
}

/** The other two definitions, reported only when the C++ is asked for them. */
export interface AltValidation {
  rmsd: number | null
  napasco: number | null
  nearest_curated_bp: string | null
}

export interface Validation {
  rmsd: number | null
  napasco: number | null
  /** "preferred" | "of_concern" | "not_applicable" */
  annotation: string | null
  nearest_curated_bp: string | null
  /** The frame definition's k nearest; see Neighbour. */
  nearest?: Neighbour[]
  details: string | null
  /** Null when the class has no curated library to score against. */
  bodyframe: BodyframeValidation | null
  /** Null when the HOR curves have nothing for this class. */
  hor: HorValidation | null
  edge: AltValidation | null
  glyco: AltValidation | null
}

/**
 * One annotation, not one pair: a pair may carry more than one, and each
 * becomes its own row. `id` identifies the pair and `annotation_id` the row,
 * and both match the ids in the mmCIF output.
 */
export interface BasePair {
  id: number
  annotation_id: number
  model: number
  family: string | null
  family_num: string | null
  orientation: string | null
  base_1_edge: string | null
  base_2_edge: string | null
  class: string | null
  subclass: string | null
  details: string | null
  residue_1: Residue
  residue_2: Residue
  validation?: Validation
}

export interface Summary {
  napasco_global: number | null
  base_pairs: number
  preferred: number
  of_concern: number
  not_applicable: number
  unpaired: number
}

export interface ModelSummary extends Summary {
  model: number
}

export interface UnpairedEntry {
  id: number
  model: number
  residue: Residue
}

export interface Annotation {
  entry_id: string
  source_file: string | null
  software: {
    name: string
    version: string
    url: string | null
    bp_params_version: string
    details: string | null
  }
  validated: boolean
  summary: Summary
  models?: ModelSummary[]
  base_pairs: BasePair[]
  unpaired: UnpairedEntry[]
}

/**
 * What the file says about the entry itself, from its header categories.
 *
 * Read straight out of the CIF document by the wasm (see entry_info in
 * napair_wasm.cpp), not from the annotation: NAPAIR looks at none of this, and
 * the JSON it emits is held byte-identical to the native tool's. Anything the
 * file does not say is null — an NMR entry has no resolution, and a working
 * file need not have a title at all.
 */
export interface EntryInfo {
  entry_id: string
  /** `_struct.title`. */
  title: string | null
  /** `_exptl.method`; several, joined with "; ", when the entry lists several. */
  method: string | null
  /** Ångström. The best value, where the file gives more than one. */
  resolution: number | null
  /**
   * Which tag the resolution came from —
   * `_em_3d_reconstruction.resolution` or `_reflns.d_resolution_high` — since
   * the two are not quite the same quantity and the distinction is worth
   * keeping rather than flattening into one number.
   */
  resolution_tag: string | null
}

export type FitId = 'glycosidic' | 'base1' | 'base2'

/** Row-vector convention, as in kabsch.hpp: v' = v * R + t. */
export interface Rigid {
  r: number[]
  t: number[]
}

export interface PairFit {
  id: FitId
  /** What this particular superposition leaves unexplained. */
  rmsd: number
  transform: Rigid
}

export const FIT_LABEL: Record<FitId, string> = {
  glycosidic: 'Glycosidic atoms',
  base1: 'On base 1',
  base2: 'On base 2',
}

export const FIT_NOTE: Record<FitId, string> = {
  glycosidic: "fitted on C1' and N9/N1 of both nucleotides",
  base1: "base 1's four atoms superimposed exactly",
  base2: "base 2's four atoms superimposed exactly",
}

/** Residue ranges that should take one colour; see structure_view in the wasm. */
export interface ColourRule {
  key: string
  residues: number
  /** Coot selections, e.g. "//A/10-14/*". */
  cids: string[]
}

export interface StructureView {
  mode: string
  atoms: number
  /** Every nucleotide of the model, as one document, chains intact. */
  mmcif: string
  rules: ColourRule[]
}

/**
 * One base pair as a rod between its two bases — what replaces the base
 * ladder in the whole-structure view.
 *
 * The ends are the glycosidic nitrogens, N9 on a purine and N1 on a
 * pyrimidine, so the rod spans the pair from one backbone to the other and
 * meets the ribbon where a ladder rung would. See pair_vectors in the wasm.
 *
 * `group` is the same key structure_view returns for the residues, from the
 * same function, so a rod and the two residues it joins always take the same
 * colour — pass it to groupColour with the mode on screen.
 */
export interface PairRod {
  annotation_id: number
  group: string
  class: string
  subclass: string
  napasco: number | null
  from: [number, number, number]
  to: [number, number, number]
  /** "A/G12 · B/C30", built the way the table builds its own labels. */
  label: string
}

export interface PairRods {
  model: number
  rods: PairRod[]
  /**
   * Half a rung on each base that is in no pair, drawn along the direction its
   * partner would have been in.
   *
   * Half-length so a stub and a rung are never confused: a rung crosses to
   * another strand, a stub stops in mid-air. Their `group` is always "other",
   * the key structure_view gives an unpaired residue, so a stub is the colour
   * of the base it grows out of.
   */
  stubs: PairRod[]
  /**
   * Pairs with no rod because the first residue is a symmetry mate, which is
   * not in the document the viewer draws. 6ROS is half a duplex and every one
   * of its pairs is of this kind, so it gets no rods at all.
   */
  symmetry_skipped: number
  /** Pairs whose residues or anchor atoms could not be found. */
  unplaceable: number
}

export interface EnvResidue {
  cid: string
  chain: string
  seq: string
  comp: string
}

export interface BodyframeOverlay {
  reference: string
  /** The class the reference was scored in, and so the directory its file is in. */
  reference_class: string
  swapped: boolean
  /** "score" or "residue name": what decided which way round it goes. */
  ordered_by: string
  /** Equals the `bodyframe.rmsd` in the table. */
  pair_rmsd: number
  fit: { id: string; rmsd: number; transform: Rigid }
}

/**
 * One annotation examined up close: the residues around it, an mmCIF extract
 * holding just those, and the transform that lays the curated reference the
 * pair was scored against on top of it.
 */
export interface PairDetail {
  annotation_id: number
  pair_id: number
  model: number
  subclass: string
  /** True when the pair's first residue is a symmetry mate. */
  symmetry: boolean
  pair: EnvResidue[]
  /** Null when the pair's class has no curated reference library. */
  reference: string | null
  /**
   * The class the reference was scored in, and so the directory its file is
   * in. Normally the same as `subclass`, and carried separately because it is
   * the lookup that matters rather than the label.
   */
  reference_class?: string
  /**
   * The ways the reference can be laid over the pair. Null when there is no
   * reference.
   *
   *  - `glycosidic` fits the four anchor atoms, C1' and the glycosidic
   *    nitrogen of each nucleotide. The tightest overlay, and the one that
   *    shows the pair's geometry rather than either base's.
   *  - `base1` superimposes base 1 exactly; its `rmsd` is the deviation left
   *    on base 2.
   *  - `base2` is the mirror of that.
   *
   * The score in the table is the mean of the `base1` and `base2` deviations,
   * which is why neither alone equals it, and why `glycosidic` — fitting four
   * atoms instead of measuring four — is smaller than all three.
   */
  fits: PairFit[] | null
  /**
   * The bodyframe_trimgeo definition's own overlay: its own nearest reference,
   * and the single eight-atom superposition that lays it down. One transform
   * rather than three, because that definition is one superposition — there is
   * no choice of fit to offer. Null when it found no reference.
   */
  bodyframe: BodyframeOverlay | null
  swapped?: boolean
  /** The score recomputed from these atoms; equals the table's RMSD. */
  pair_rmsd?: number
  environment: EnvResidue[]
  atoms: number
  /**
   * The pair and its neighbourhood as one mmCIF document.
   *
   * One, not two. They were split per carbon colour until Moorhen 1.x, and the
   * cost was the chain: a pair residue and its neighbour sat in different
   * molecules, so coot never saw them as consecutive and the phosphodiester
   * bond between them was never drawn. A bond representation takes per-residue
   * colours now, so one molecule carries both.
   */
  structure: string
  /**
   * Coot selections for the pair's two residues inside `structure`, so the UI
   * can colour them apart from the neighbourhood.
   *
   * Usually two. A residue with an insertion code contributes none — there is
   * no spelling of one coot reliably parses — and is then drawn in the
   * neighbourhood's colour.
   */
  pair_cids: string[]
}

/**
 * The twelve Leontis-Westhof families, in their canonical order.
 *
 * Not an arbitrary ordering for the buttons: it is the numbering the C++
 * already emits as `family_num`, 1 through 12, so a row's position here and
 * its own `family_num` agree. Edges run Watson-Crick, Hoogsteen then Sugar,
 * cis before trans within each pairing.
 */
export const FAMILIES = [
  'cWW', // 1
  'tWW', // 2
  'cWH', // 3
  'tWH', // 4
  'cWS', // 5
  'tWS', // 6
  'cHH', // 7
  'tHH', // 8
  'cHS', // 9
  'tHS', // 10
  'cSS', // 11
  'tSS', // 12
] as const

/** Stages the C++ reports as it works; see napair_wasm.cpp. */
export type Stage =
  | 'loading'
  | 'ready'
  | 'reading'
  | 'parsing'
  | 'pairing'
  | 'validating'
  | 'summarising'
  | 'done'

export const STAGE_LABEL: Record<Stage, string> = {
  loading: 'Loading the analysis engine',
  ready: 'Ready',
  reading: 'Reading the file',
  parsing: 'Parsing the structure',
  pairing: 'Annotating base pairs',
  validating: 'Scoring against the curated sets',
  summarising: 'Summarising',
  done: 'Done',
}
