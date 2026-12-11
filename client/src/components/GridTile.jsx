import { Link } from "react-router";
import { entryHref, tileFacts } from "../resultCard.js";
import { hitHref, hitWhere } from "../seqHit.js";
import StructureThumb from "./StructureThumb.jsx";

// With a sequence match, the tile opens on the first hit, lit (13.9).
function GridTile({ entry }) {
  const hit = entry.seq_match?.hits[0];
  return (
    <Link className="grid_tile" data-id={entry.pdb_id} to={hit ? hitHref(entry.pdb_id, hit) : entryHref(entry.pdb_id)}>
      <span className="grid_tile_picture" aria-hidden="true"><StructureThumb pdbId={entry.pdb_id} /></span>
      <span className="grid_tile_text">
        <b>{entry.pdb_id}</b>
        <span className="grid_tile_title">{entry.title}</span>
        <span className="grid_tile_facts">{tileFacts(entry)}</span>
        {hit && <span className="grid_tile_seq">{hitWhere(hit)} <code><mark>{hit.hit}</mark></code></span>}
      </span>
    </Link>
  );
}

export default GridTile;
