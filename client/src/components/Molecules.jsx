import { Fragment } from "react";
import MoleculeGroup from "./MoleculeGroup.jsx";
import { groupAnchor } from "../structure.js";

// FASTA sits at the end of the first line: Jump to, or the summary when there is no Jump to.
function Molecules({ sectionId, pdbId, groups, summary, end, onPickMissing }) {
  const jump = groups.length > 1;
  return (
    <>
      {jump && (
        <div className="jump_to molecules_top">
          <span>Jump to: {groups.map((group, i) => (
            <Fragment key={group.kind}>{i > 0 && " · "}<a href={`#${groupAnchor(sectionId, group.kind)}`}>{group.title}</a></Fragment>
          ))}</span>
          {end}
        </div>
      )}
      {(summary || (!jump && end)) && (
        <div className={"molecules_summary" + (jump ? "" : " molecules_top")}><span>{summary}</span>{!jump && end}</div>
      )}
      {groups.map((group) => (
        <div id={groupAnchor(sectionId, group.kind)} key={group.kind}>
          <MoleculeGroup pdbId={pdbId} group={group} onPickMissing={onPickMissing} />
        </div>
      ))}
    </>
  );
}

export default Molecules;
