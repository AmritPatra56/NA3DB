import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router";
import StructureFacts from "./StructureFacts.jsx";
import Molecules from "./Molecules.jsx";
import Views from "./Views.jsx";
import ViewsTools from "./ViewsTools.jsx";
import Sources from "./Sources.jsx";
import BasePairs from "./BasePairs.jsx";
import Conformation from "./Conformation.jsx";
import MapGuide from "./MapGuide.jsx";
import SeqMap from "./SeqMap.jsx";
import SameSeq from "./SameSeq.jsx";
import { NO_SAME_SEQUENCE, NO_BASE_PAIRS } from "../constants.js";
import ColourSwitch from "./ColourSwitch.jsx";
import Citation from "./Citation.jsx";
import Links from "./Links.jsx";
import EntryFasta from "./EntryFasta.jsx";
import SectionBar from "./SectionBar.jsx";
import Section from "./Section.jsx";
import ViewsEdge from "./ViewsEdge.jsx";
import HitLine from "./HitLine.jsx";
import SectionNav from "./SectionNav.jsx";
import { SHOWN_ELSEWHERE, CONFORMATION, NUCLEIC_KINDS, groupsBySection, rowCount } from "../structure.js";
import { NARROW } from "../reading.js";
import { useMedia } from "../hooks/useMedia.js";
import { useReading } from "../hooks/useReading.js";
import { useRemembered } from "../hooks/useRemembered.js";
import { useViewChoice } from "../hooks/useViewChoice.js";
import { useHelp } from "../hooks/useHelp.js";
import { useFolds } from "../hooks/useFolds.js";
import { usePairLink } from "../hooks/usePairLink.js";
import { useLitGroup } from "../hooks/useLitGroup.js";
import { useKept } from "../hooks/useKept.js";
import { groupMembers, groupLine, litOf } from "../pairGroup.js";
import { rowsByPair } from "../lbn.js";
import { isStepPick, stepTitle } from "../steps.js";
import { seqPick } from "../seqHit.js";
import { useViewsShare } from "../hooks/useViewsShare.js";
import { pushMark, replaceMark, back, backTo } from "../address.js";
import { shareStyle, SHARE } from "../viewsShare.js";

function Structure({ entry, molecules, pairs, expanded, help }) {
  const [navFolded, toggleNav] = useRemembered("section_nav", "folded", "open");
  const body = useRef(null);
  const views = useViewsShare(body);
  const { reading } = useReading();
  const narrow = useMedia(NARROW);
  const choice = useViewChoice(entry.viewer);
  const link = usePairLink();
  const note = useHelp();
  const folds = useFolds();
  // Linked view needs the room, so it widens the views without changing the remembered width.
  const share = choice.linked ? SHARE.max : views.share;
  // Full screen is its own history step, so the browser's Back closes it.
  // 3D only, from a result card (25.15): the 3D alone takes the page; Back returns to the results.
  const only = expanded?.views === "3d";
  const full = only || (choice.linked && expanded?.views === "full");
  const shownChoice = only ? { ...choice, linked: false, open: "3d" } : choice;
  // The 2D can show the pair too, so it stays open; from the 3D, the 1D shows it.
  // A count picked in Base pairs lights its pairs or bases up in the 1D and 2D (13.1).
  // A sequence search hit opened from a result card starts lit (13.9).
  const location = useLocation();
  const group = useLitGroup(full, seqPick(location.search));
  const bp = pairs.base_pairs;
  // An NtC or CANA picked in Conformation lights its steps instead; each view finds them in its own steps (13.6).
  const stepPick = isStepPick(group.pick) ? group.pick : null;
  // A difference picked in Same sequence lights its nucleotides (13.7).
  const diffPick = group.pick?.by === "diff" || group.pick?.by === "seq" ? group.pick : null;
  const seqHit = group.pick?.by === "seq" ? group.pick : null;
  const members = useMemo(() => (group.pick && bp && !isStepPick(group.pick) && !diffPick ? groupMembers(group.pick, bp.rows, pairs.napasco?.unpaired_at ?? [], Boolean(bp.sentence)) : null),
                          [group.pick, bp, pairs.napasco, diffPick]);
  const glow = useMemo(() => {
    if (stepPick) return { ends: new Set(), pairs: new Set(), steps: stepPick };
    if (diffPick) return { ends: new Set(diffPick.ends), pairs: new Set(diffPick.pairs), chain: diffPick.chain,
                           find: diffPick.by === "seq" ? diffPick.key : null };
    return members ? litOf(members) : null;
  }, [members, stepPick, diffPick]);
  // A sequence hit needs the 1D or 2D: from a remembered 3D, the 1D opens.
  const seqShown = useRef(false);
  useEffect(() => {
    if (seqShown.current || group.pick?.by !== "seq") return;
    seqShown.current = true;
    if (!choice.linked && choice.open === "3d") choice.onShow("1d");
  }, [group.pick, choice]);
  const stepLine = stepPick ? { title: stepTitle(stepPick, pairs.ntc), items: [] } : null;
  const ensemble = pairs.napasco?.models.length > 1;
  const line = members ? groupLine(group.pick, members, bp.bar, Boolean(bp.sentence), ensemble ? bp.model : null) : null;
  // One kept nucleotide for the 1D, the 2D and the Sequence map (13.2).
  const kept = useKept();
  // What the 3D is pointing at. The pictures work in positions along a
  // strand; the viewer annotates the file itself and knows residues by name,
  // so it is given the row's `at` rather than its `ends` (detail.js).
  const [focus, setFocus] = useState(null);
  const showPair = (a, b, row, pair) => {
    // The 3D can show a pair itself, so a reader who is looking at it is not
    // thrown back to the 1D for having picked a row.
    if (choice.open !== "2d" && choice.open !== "3d") choice.onShow("1d");
    link.onShowPair(a, b, row);
    kept.onSet(a, "table");
    if (pair?.at) setFocus({ kind: "pair", at: pair.at, model: bp?.model ?? null, row });
  };
  // A row of the NtC table: its two nucleotides in the 1D or 2D. The 3D cannot show a step yet (24.60).
  const showStep = (a, b, row) => {
    if (choice.open !== "2d") choice.onShow("1d");
    link.onShowPair(a, b, row);
    kept.onSet(a, "table");
  };
  // Out of 3D only onto the whole page, in the same history step.
  const showAll = () => replaceMark(null);
  // From the Sequence map: up to Views, on a picture that can show the nucleotide.
  const showInViews = () => {
    if (!choice.linked && choice.open === "3d") choice.onShow("1d");
    document.getElementById("views")?.scrollIntoView({ block: "start" });
  };
  // A missing run in Molecules: kept like any pick, then up to Views to see where it would be (13.3).
  const pickMissing = (at) => {
    kept.onSet(at, "molecules");
    showInViews();
  };

  // Each picture colours its pairs by type (as always) or by NAPASCO band, NApair's pairs only (12.13).
  const [colours, setColours] = useState({ views: "type", arcs: "type", map: "type" });
  const colourBy = (pic) => colours[pic];
  const colourSwitch = (pic) => (
    <ColourSwitch value={colours[pic]} onChange={(v) => setColours((was) => ({ ...was, [pic]: v }))} />
  );

  const navInert = navFolded && !narrow;
  const navLabel = navFolded ? "Show the sections" : "Hide the sections";

  const shown = entry.rows.filter((row) => !SHOWN_ELSEWHERE.has(row.key));
  const conformation = shown.filter((row) => CONFORMATION.has(row.key));

  const nucleicChains = entry.entities
    .filter((e) => NUCLEIC_KINDS.has(e.kind))
    .reduce((n, e) => n + e.chains.length, 0);

  // From the band, so it opens even when the section is folded.
  const openMap = () => {
    if (folds.folded.has("sequence-map")) folds.onFold("sequence-map");
    pushMark({ seqmap: true });
  };
  const groups = groupsBySection(molecules);
  const sections = [
    { id: "views", title: "Views", group: "views", empty: nucleicChains === 0,
      body: nucleicChains > 0 && <><ViewsTools switcher={colourSwitch("views")} only={only} full={full} linked={choice.linked} onLink={choice.onLink} wide={views.wide} onWide={views.onWide} />
        {seqHit && <HitLine pdbId={entry.pdb_id} pick={seqHit} onClear={group.onClear} />}<Views pdbId={entry.pdb_id} colourBy={colourBy("views")} viewer={entry.viewer} choice={shownChoice} only={only} onAll={showAll} pin={link.pin} kept={kept} focus={focus} onClearFocus={() => setFocus(null)}
                                         full={full} onFull={() => pushMark({ views: "full" })} onLeave={back}
                                         tableRows={rowsByPair(pairs.base_pairs?.rows ?? [])} onFindRow={link.onFindRow} glow={glow}
                                         steps={pairs.ntc?.families.length > 0} /></> },
    { id: "overview", title: "Overview", group: "overview",
      body: <StructureFacts rows={shown.filter((row) => !CONFORMATION.has(row.key))} pdbId={entry.pdb_id} cited={Boolean(entry.citation)} /> },
    { id: "molecules", title: "Molecules", group: "composition", empty: rowCount(groups.molecules) === 0,
      body: <Molecules sectionId="molecules" pdbId={entry.pdb_id} groups={groups.molecules} summary={molecules.summary} onPickMissing={pickMissing}
                       end={molecules.fasta.all > 0 && <EntryFasta pdbId={entry.pdb_id} fasta={molecules.fasta} />} /> },
    { id: "sources", title: "Sources", group: "composition", empty: !molecules.sources?.rows.length,
      body: molecules.sources?.rows.length > 0 && <Sources sources={molecules.sources} /> },
    { id: "modified-nucleotides", title: "Modified nucleotides", group: "composition",
      empty: rowCount(groups["modified-nucleotides"]) === 0,
      body: <Molecules sectionId="modified-nucleotides" pdbId={entry.pdb_id} groups={groups["modified-nucleotides"]} /> },
    { id: "ligands", title: "Ions and ligands", group: "composition", empty: rowCount(groups.ligands) === 0,
      body: <Molecules sectionId="ligands" pdbId={entry.pdb_id} groups={groups.ligands} /> },
    { id: "base-pairs", title: "Base pairs", group: "structure", empty: !pairs.base_pairs, none: NO_BASE_PAIRS,
      body: pairs.base_pairs && <><SectionBar lead={pairs.arc_view.arcs && colourSwitch("arcs")}
        end={<a className="download download_small" href={`/api/entries/${entry.pdb_id}/base_pairs?format=csv`} download title="Download every pair as CSV">CSV</a>} />
                                <BasePairs pdbId={entry.pdb_id} colourBy={colourBy("arcs")} bp={pairs.base_pairs} napasco={pairs.napasco} view={pairs.arc_view}
                                      expanded={expanded?.arc === pairs.arc_view.key}
                                      onExpand={() => pushMark({ arc: pairs.arc_view.key })} onCollapse={back}
                                      rowOn={link.rowOn} find={link.find} onShowPair={showPair} onFindRow={link.onFindRow}
                                      group={{ ...group, line }} /></> },
    { id: "conformation", title: "Conformation", group: "structure",
      empty: conformation.length === 0,
      body: <Conformation rows={conformation} ntc={pairs.ntc} group={{ ...group, line: stepLine }}
                         table={{ pdbId: entry.pdb_id, rowOn: link.rowOn, find: link.find, onShowStep: showStep }} /> },
    { id: "sequence-map", title: "Sequence map", group: "structure", empty: nucleicChains === 0,
      body: nucleicChains > 0 && <SeqMap pdbId={entry.pdb_id} colourBy={colourBy("map")} expanded={expanded?.seqmap === true} onCollapse={back}
                                         kept={kept} onShowInViews={showInViews}
                                         lead={colourSwitch("map")} guide={<MapGuide />}
                                         tail={<button type="button" className="download download_small band_full" aria-haspopup="dialog"
                                                       title="The whole window, with a list of every strand" onClick={openMap}>Full screen</button>} /> },
    { id: "same-sequence", title: "Same sequence", group: "related", empty: !entry.same_entries, none: NO_SAME_SEQUENCE,
      body: entry.same_entries > 0 && <SameSeq pdbId={entry.pdb_id} expanded={expanded?.sameseq} light={group}
                                               onExpand={(ref) => pushMark({ sameseq: ref })} onCollapse={back} /> },
    // Kept as "citations" so old #citations links still work.
    { id: "citations", title: "Citation", group: "references", empty: !entry.citation,
      body: entry.citation && <Citation pdbId={entry.pdb_id} c={entry.citation} text={entry.cite_text}
                                        unpublished={entry.cite_unpublished} authors={entry.cite_authors} /> },
    { id: "links", title: "Downloads", group: "references",
      body: <Links pdbId={entry.pdb_id} fasta={molecules.fasta.all} pairs={Boolean(pairs.base_pairs)} /> },
  ];

  return (
    <div className="results_area">
      <div className="results_area_header">
        <h1>{entry.pdb_id}</h1>
      </div>
      <div className="results_area_body">
        <div className={`structure_page${navFolded ? " nav_folded" : ""}${full ? " views_full_page" : ""}${views.edge.dragging ? " views_dragging" : ""}`}>
          <SectionNav sections={sections} current={full ? "views" : reading} inert={navInert} onLeave={full ? backTo : null} />
          <div className="nav_edge">
            <button type="button" className="panel_handle nav_handle" aria-controls="section_nav"
                    aria-expanded={!navFolded} aria-label={navLabel} title={navLabel} onClick={toggleNav}>
              <i className="arrow arrow_side" aria-hidden="true"></i>
            </button>
          </div>
          <div className="detail_body" ref={body} style={{ "--rows": sections.length, ...shareStyle(share) }}>
            {nucleicChains > 0 && !full && <ViewsEdge {...views.edge} />}
            {sections.map((s) => (
              <Section key={s.id} id={s.id} title={s.title} group={s.group} empty={s.empty} none={s.none} tools={s.tools}
                       help={help?.[s.id]} helpOpen={note.open === s.id} onHelp={note.onToggle} onHelpClose={note.onClose}
                       folded={folds.folded.has(s.id)} onFold={folds.onFold}>{s.body}</Section>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default Structure;
