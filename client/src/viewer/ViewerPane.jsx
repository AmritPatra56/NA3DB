import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MoorhenProvider } from "moorhen/react-lib";
import { COLOUR_MODE_LABEL, PROTEIN_COLOUR } from "./colouring";
import { fetchEntry } from "./pdbEntry";
import { curatedResidues, fetchCurated } from "./curatedCif";
import { ntcSteps } from "./ntcSteps.js";
import { findPair } from "./focus.js";
import { useNapair } from "./useNapair";
import { fileAnnotation, fileRods } from "./fileAnnotation.js";
import { anchorAtoms } from "./ntcSteps.js";
import { nucleicOnly } from "./nucleicOnly.js";
import { STAGE_LABEL } from "./types";
import "./viewer.css";

// The viewer is 2 MB of Moorhen and a WebGL context, so it is not in the main
// chunk: the import starts when the reader asks for the 3D, not when the page
// loads.
const StructureViewer = lazy(() => import("./StructureViewer"));

/**
 * The NAPAIR viewer, in the page rather than in a frame.
 *
 * It was an iframe to /viewer until now, because Moorhen needs
 * SharedArrayBuffer and so a cross-origin-isolated document; the server sends
 * those headers on every page of the app, so the frame is no longer the only
 * way to get them. In one tree the viewer can be told what the tables are
 * pointing at, which a frame could only hear through postMessage.
 *
 * The entry comes from /cif/<ID>.cif, the annotated file the database was
 * loaded from, and is annotated by the NAPAIR wasm in a worker.
 */
// The page's "Colour pairs by" switch speaks NA3DB's words; the viewer speaks
// NAPAIR's. "Plain" has no counterpart on the page and is the pane's own.
const FROM_PAGE = { type: "class", napasco: "napasco" };

const RADIUS = 3.5;

function ViewerPane({ pdbId, colourBy = "type", focus = null, onClearFocus, hint }) {
  const [colourMode, setColourMode] = useState(FROM_PAGE[colourBy] ?? "class");
  const [showProtein, setShowProtein] = useState(false);

  // The switch in the section header drives all three views, so the 3D
  // follows it like the 1D and the 2D do. Picking "Plain" in the pane is a
  // local override, and it lasts until the reader moves that switch again.
  //
  // Adjusted while rendering rather than in an effect: an effect would draw
  // the pane once in the old colours before correcting itself, and these are
  // thousands of vectors to send twice.
  const [pageColour, setPageColour] = useState(colourBy);
  if (pageColour !== colourBy) {
    setPageColour(colourBy);
    setColourMode(FROM_PAGE[colourBy] ?? "class");
  }

  const { status, analyze, exportMmcif, pairDetail, pairVectors, structureView } = useNapair();
  const [bytes, setBytes] = useState(0);
  // The file itself, kept after the wasm has had it: the NtC steps and the
  // sugar puckers are stated in it rather than calculated, so they are read
  // here instead of being asked of the worker.
  const [cif, setCif] = useState(null);
  const [filename, setFilename] = useState(null);
  // What the server built: the assembly's id and how many chains it added,
  // or why it did not build one. The reader is told, because "this is more
  // than was deposited" changes what the picture means.
  const [built, setBuilt] = useState(null);
  const [fetchError, setFetchError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [index, setIndex] = useState(0);
  // The run starts from an effect, which StrictMode mounts twice; this keeps
  // the entry from being fetched and annotated two or three times over.
  const started = useRef(null);

  useEffect(() => {
    const key = `${pdbId}#${attempt}`;
    if (started.current === key) return undefined;
    started.current = key;

    let cancelled = false;
    setFetchError(null);
    setBytes(0);
    setCif(null);
    setBuilt(null);
    void (async () => {
      try {
        const entry = await fetchEntry(pdbId, (n) => { if (!cancelled) setBytes(n); });
        const { text, filename } = entry;
        if (cancelled) return;
        setCif(text);
        setBuilt({ assembly: entry.assembly ?? null, copies: entry.copies ?? 0, tooBig: entry.tooBig ?? null });
        setFilename(filename);
      } catch (err) {
        if (!cancelled) setFetchError(err instanceof Error ? err.message : String(err));
      }
    })();

    return () => { cancelled = true; };
  }, [pdbId, attempt]);

  // The annotation the file states, which is the same work the wasm would
  // do: NApair wrote these categories when the entry was annotated, so a
  // reader waits for a fetch rather than for a run. Null for a file that
  // carries none -- one from RCSB, say -- and then the wasm answers as it
  // always did.
  const fromFile = useMemo(() => {
    if (cif === null) return null;
    try {
      return fileAnnotation(cif);
    } catch {
      return null;
    }
  }, [cif]);

  const annotation = fromFile ?? (status.kind === "done" ? status.annotation : null);

  // The wasm is wanted only once a pair is opened: the neighbourhood within
  // the radius and the fit of a curated reference onto the pair are
  // calculations, not something the file states. Analysing is seconds on a
  // duplex and a minute on a ribosome, so it waits until a reader asks for
  // a pair rather than happening before anything is on screen.
  const [wantWasm, setWantWasm] = useState(false);
  const analysed = useRef(null);

  useEffect(() => {
    if (!wantWasm || cif === null || filename === null) return;
    if (analysed.current === cif) return;
    analysed.current = cif;
    void analyze(new File([cif], filename, { type: "chemical/x-mmcif" }));
  }, [wantWasm, cif, filename, analyze]);

  // What the page is pointing at, opened in the viewer: the pair itself and
  // the curated reference laid over it, exactly as the NAPAIR browser's own
  // table does it. Kept apart from `focus` so a pair that is still loading
  // leaves the previous one on screen rather than emptying the view.
  const [selected, setSelected] = useState(null);
  // The wasm's own annotation, not the file's: pairDetail is asked for by
  // an id the wasm assigned, so the pair has to be found again in its list
  // rather than trusted to be numbered the same way.
  const pairs = status.kind === "done" ? status.annotation.base_pairs : null;

  const [pointedAt, setPointedAt] = useState(focus);
  if (pointedAt !== focus) {
    setPointedAt(focus);
    // Pointing somewhere else closes the open pair at once, rather than a
    // render later with the wrong pair still on screen.
    if (focus?.kind !== "pair") setSelected(null);
    // Asking for a pair is what makes the wasm worth starting.
    else setWantWasm(true);
  }

  useEffect(() => {
    if (focus?.kind !== "pair" || pairs === null) return undefined;

    let cancelled = false;
    void (async () => {
      try {
        const found = findPair(pairs, focus.at, focus.model ?? null);
        if (found === null) { if (!cancelled) setSelected(null); return; }
        let detail = await pairDetail(found.annotation_id, RADIUS);
        let referenceText = null;

        // The curated file is fetched before the overlay is computed: its
        // residue names decide which way round the reference goes, and the
        // geometry cannot say, because for a class whose bases are of one
        // kind the four comparison atoms are the same in both. Asked again
        // with the names, the wasm puts like base on like.
        if (detail.reference !== null) {
          referenceText = await fetchCurated(detail.reference_class ?? detail.subclass, detail.reference);
          const comps = curatedResidues(referenceText);
          if (comps !== null) detail = await pairDetail(found.annotation_id, RADIUS, comps);
        }

        if (!cancelled) setSelected({ detail, referenceText });
      } catch {
        // The pair stays unopened and the whole model stays on screen. A
        // failed overlay is not worth replacing the view with an error.
        if (!cancelled) setSelected(null);
      }
    })();

    return () => { cancelled = true; };
  }, [focus, pairs, pairDetail]);

  // Parsing the whole file is milliseconds on a decamer and tens of them on a
  // ribosome, so it is done once per entry and model rather than per draw.
  const shownModel = annotation?.models?.[index]?.model ?? 1;

  // The anchor atoms of each model, read once rather than per draw: on a
  // ribosome that is a pass over a hundred thousand rows, and a colour-mode
  // change alone asks for the rods again.
  const atomsByModel = useRef(new Map());
  useEffect(() => { atomsByModel.current = new Map(); }, [cif]);
  const atomsFor = useCallback((model) => {
    const cache = atomsByModel.current;
    if (!cache.has(model)) cache.set(model, anchorAtoms(cif, model));
    return cache.get(model);
  }, [cif]);

  // What the wasm used to be asked for, answered from the file instead. The
  // signatures are its own, so StructureViewer cannot tell the difference.
  const fileStructureView = useCallback(
    async (mode, model) => ({ mode, atoms: 0, mmcif: nucleicOnly(cif, model), rules: [] }),
    [cif]);
  const filePairVectors = useCallback(
    async (mode, model) => fileRods(fromFile, atomsFor(model), { mode, model }),
    [fromFile, atomsFor]);
  const fileExportMmcif = useCallback(async () => cif, [cif]);
  const steps = useMemo(() => {
    if (cif === null) return null;
    try {
      const found = ntcSteps(cif, shownModel);
      return found.steps.length > 0 ? found : null;
    } catch {
      // An entry with no NtC annotation, or a loop this reader does not
      // understand: the pane simply has no backbone to draw.
      return null;
    }
  }, [cif, shownModel]);

  // A wasm error only matters where the wasm is what the view depends on.
  const trouble = fetchError ?? (fromFile === null && status.kind === "error" ? status.message : null);
  if (trouble !== null) {
    return (
      <div className="pane-right">
        <div className="embed-centre">
          <h2>Could not show {pdbId} in 3D</h2>
          <pre className="error">{trouble}</pre>
          <button className="primary" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
        </div>
      </div>
    );
  }

  if (annotation === null) {
    const running = status.kind === "running";
    return (
      <div className="pane-right">
        <Waiting pdbId={pdbId}
                 label={running ? (STAGE_LABEL[status.stage] ?? "Working") : "Reading the structure"}
                 bytes={running ? 0 : bytes} />
      </div>
    );
  }

  const models = annotation.models ?? [];
  const current = models[index];

  return (
    <div className="pane-right">
      <div className="colour-bar">
        <span className="dim">Colour</span>
        {["class", "napasco", "uniform"].map((mode) => (
          <button key={mode} className={`chip${mode === colourMode ? " active" : ""}`}
                  aria-pressed={mode === colourMode}
                  onClick={() => setColourMode(mode)}>{COLOUR_MODE_LABEL[mode]}</button>
        ))}
        {/* Off by default: the entry is here for its nucleic acid, and in a
            ribosome the protein is most of the file. */}
        <button className={`chip toggle${showProtein ? " active" : ""}`} aria-pressed={showProtein}
                onClick={() => setShowProtein((on) => !on)}>
          <span className="swatch" style={{ background: PROTEIN_COLOUR }} />
          Protein
        </button>
        {models.length > 1 && (
          <span className="embed-models">
            <button className="chip" onClick={() => setIndex((i) => Math.max(0, i - 1))}
                    disabled={index === 0} aria-label="Previous model">‹</button>
            <span className="dim">Model {current?.model} · {index + 1} of {models.length}</span>
            <button className="chip" onClick={() => setIndex((i) => Math.min(models.length - 1, i + 1))}
                    disabled={index === models.length - 1} aria-label="Next model">›</button>
          </span>
        )}
        {built !== null && (built.copies > 0 || built.tooBig !== null) && (
          <span className="dim">
            {built.tooBig === null
              ? `Assembly ${built.assembly} · ${built.copies} chain${built.copies === 1 ? "" : "s"} built by symmetry`
              : "As deposited · the assembly is too large to draw"}
          </span>
        )}
        {selected !== null && (
          // Picking a row zooms the pair and hides the rest of the model, so
          // there has to be a way back that is not "find the row you came
          // from". Last in the bar, and pushed to the far edge by its own
          // margin, so it does not move as the controls beside it change.
          <button className="chip back-whole" onClick={() => { setSelected(null); onClearFocus?.(); }}>
            ← Back to the structure
          </button>
        )}
      </div>
      <Suspense fallback={<div className="viewer-busy">Loading the 3D viewer…</div>}>
        <StructureViewer
          annotation={annotation}
          detail={selected?.detail ?? null}
          referenceText={selected?.referenceText ?? null}
          bodyframeText={null}
          colourMode={colourMode}
          radius={RADIUS}
          model={current?.model ?? 1}
          showProtein={showProtein}
          structureView={fromFile === null ? structureView : fileStructureView}
          pairVectors={fromFile === null ? pairVectors : filePairVectors}
          steps={steps}
          exportMmcif={fromFile === null ? exportMmcif : fileExportMmcif}
          hint={hint ?? "drag to turn, scroll to zoom"}
        />
      </Suspense>
    </div>
  );
}

// Tens of seconds is ordinary for a large entry, and a spinner on its own
// looks stuck in a panel this size.
function Waiting({ pdbId, label, bytes }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="embed-centre">
      <div className="spinner" />
      <p className="lede">{label}{seconds > 2 ? ` · ${seconds}s` : ""}</p>
      <p className="note">
        {bytes > 0 ? `${(bytes / 1e6).toFixed(1)} MB read · ` : ""}
        {pdbId} is annotated in this tab. Large structures take a minute or two.
      </p>
    </div>
  );
}

// MoorhenProvider holds the coot instance and the redux store the viewer
// reads; it wraps the pane rather than the page, so nothing is started until
// the reader opens the 3D.
export default function ViewerPaneProvider(props) {
  return (
    <MoorhenProvider>
      <ViewerPane {...props} />
    </MoorhenProvider>
  );
}

export { COLOUR_MODE_LABEL, PROTEIN_COLOUR };
