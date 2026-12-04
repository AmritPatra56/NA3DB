import { useRef, useState } from "react";
import StructureFacts from "./StructureFacts.jsx";
import Molecules from "./Molecules.jsx";
import Views from "./Views.jsx";
import ViewLink from "./ViewLink.jsx";
import Sources from "./Sources.jsx";
import BasePairs from "./BasePairs.jsx";
import NtcFamilies from "./NtcFamilies.jsx";
import MapGuide from "./MapGuide.jsx";
import SeqMap from "./SeqMap.jsx";
import SameSeq from "./SameSeq.jsx";
import { NO_SAME_SEQUENCE, NO_BASE_PAIRS } from "../constants.js";
import PairSwitch from "./PairSwitch.jsx";
import ColourSwitch from "./ColourSwitch.jsx";
import { withSource } from "../pairSource.js";
import Citation from "./Citation.jsx";
import Links from "./Links.jsx";
import EntryFasta from "./EntryFasta.jsx";
import Section from "./Section.jsx";
import ViewsEdge from "./ViewsEdge.jsx";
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
import { rowsByPair } from "../lbn.js";
import { useViewsShare } from "../hooks/useViewsShare.js";
import { pushMark, back, backTo } from "../address.js";
import { shareStyle, SHARE } from "../viewsShare.js";

function Structure({ entry, molecules, pairs, source, onSource, expanded, help }) {
  const [navFolded, toggleNav] = useRemembered("section_nav", "folded", "open");
  const body = useRef(null);
  const views = useViewsShare(body);
  const { reading, view: followView } = useReading();
  const narrow = useMedia(NARROW);
  const choice = useViewChoice(entry.viewer, followView);
  const link = usePairLink();
  const note = useHelp();
  const folds = useFolds();
  // Linked view needs the room, so it widens the views without changing the remembered width.
  const share = choice.linked ? SHARE.max : views.share;
  // Full screen is its own history step, so the browser's Back closes it.
  const full = choice.linked && expanded?.views === "full";
  const showPair = (a, b, row) => {
    choice.onShow("1d");
    link.onShowPair(a, b, row);
  };

  // Each picture colours its pairs by type (as always) or by NAPASCO band, NApair's pairs only (12.13).
  const [colours, setColours] = useState({ views: "type", arcs: "type", map: "type" });
  const colourBy = (pic) => (source === "napair" ? colours[pic] : "type");
  const colourSwitch = (pic) => source === "napair" && (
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
      tools: (
        <>
          {colourSwitch("views")}
          {!full && <ViewLink linked={choice.linked} onLink={choice.onLink} />}
          {!choice.linked && (
            <button type="button" className="download download_small band_swap" aria-pressed={views.wide} onClick={views.onWide}>
              <span className="band_swap_say">{views.wide ? "Shrink views" : "Enlarge views"}</span>
            </button>
          )}
        </>
      ),
      body: nucleicChains > 0 && <Views pdbId={entry.pdb_id} source={source} colourBy={colourBy("views")} viewer={entry.viewer} choice={choice} pin={link.pin}
                                         full={full} onFull={() => pushMark({ views: "full" })} onLeave={back}
                                         tableRows={rowsByPair(pairs.base_pairs?.rows ?? [])} onFindRow={link.onFindRow} /> },
    { id: "overview", title: "Overview", group: "overview",
      body: <StructureFacts rows={shown.filter((row) => !CONFORMATION.has(row.key))} pdbId={entry.pdb_id} cited={Boolean(entry.citation)} /> },
    { id: "molecules", title: "Molecules", group: "composition", empty: rowCount(groups.molecules) === 0,
      tools: <EntryFasta pdbId={entry.pdb_id} fasta={molecules.fasta} />,
      body: <Molecules sectionId="molecules" pdbId={entry.pdb_id} groups={groups.molecules} summary={molecules.summary} /> },
    { id: "sources", title: "Sources", group: "composition", empty: !molecules.sources?.rows.length,
      body: molecules.sources?.rows.length > 0 && <Sources sources={molecules.sources} /> },
    { id: "modified-nucleotides", title: "Modified nucleotides", group: "composition",
      empty: rowCount(groups["modified-nucleotides"]) === 0,
      body: <Molecules sectionId="modified-nucleotides" pdbId={entry.pdb_id} groups={groups["modified-nucleotides"]} /> },
    { id: "ligands", title: "Ligands", group: "composition", empty: rowCount(groups.ligands) === 0,
      body: <Molecules sectionId="ligands" pdbId={entry.pdb_id} groups={groups.ligands} /> },
    { id: "base-pairs", title: "Base pairs", group: "structure", empty: !pairs.base_pairs, none: NO_BASE_PAIRS,
      tools: pairs.base_pairs && <>
        {pairs.arc_view.arcs && colourSwitch("arcs")}
        <a className="download download_small" href={withSource(`/api/entries/${entry.pdb_id}/base_pairs?format=csv`, source)} download title="Download every pair as CSV">CSV</a>
      </>,
      body: pairs.base_pairs && <BasePairs pdbId={entry.pdb_id} source={source} colourBy={colourBy("arcs")} bp={pairs.base_pairs} napasco={pairs.napasco} view={pairs.arc_view}
                                      expanded={expanded?.arc === pairs.arc_view.key}
                                      onExpand={() => pushMark({ arc: pairs.arc_view.key })} onCollapse={back}
                                      rowOn={link.rowOn} find={link.find} onShowPair={showPair} /> },
    { id: "conformation", title: "Conformation", group: "structure",
      empty: conformation.length === 0,
      body: <><StructureFacts rows={conformation} />{pairs.ntc?.families.length > 0 && <NtcFamilies ntc={pairs.ntc} />}</> },
    { id: "sequence-map", title: "Sequence map", group: "structure", empty: nucleicChains === 0,
      tools: nucleicChains > 0 && (<>
        {colourSwitch("map")}
        <button type="button" className="download download_small band_full" aria-haspopup="dialog"
                title="The whole window, with a list of every strand" onClick={openMap}>Full screen</button>
      </>),
      body: nucleicChains > 0 && <><MapGuide /><SeqMap pdbId={entry.pdb_id} source={source} colourBy={colourBy("map")} expanded={expanded?.seqmap === true}
                                                        onCollapse={back} /></> },
    { id: "same-sequence", title: "Same sequence", group: "structure", empty: !entry.same_entries, none: NO_SAME_SEQUENCE,
      body: entry.same_entries > 0 && <SameSeq pdbId={entry.pdb_id} source={source} expanded={expanded?.sameseq}
                                               onExpand={(ref) => pushMark({ sameseq: ref })} onCollapse={back} /> },
    // Kept as "citations" so old #citations links still work.
    { id: "citations", title: "Citation", group: "references", empty: !entry.citation,
      body: entry.citation && <Citation pdbId={entry.pdb_id} c={entry.citation} text={entry.cite_text}
                                        unpublished={entry.cite_unpublished} authors={entry.cite_authors} /> },
    { id: "links", title: "Links and downloads", group: "references",
      body: <Links pdbId={entry.pdb_id} source={source} fasta={molecules.fasta.all} pairs={Boolean(pairs.base_pairs)} /> },
  ];

  return (
    <div className="results_area">
      <div className="results_area_header">
        <h1>{entry.pdb_id}</h1>
        <PairSwitch source={source} onSource={onSource} />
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
