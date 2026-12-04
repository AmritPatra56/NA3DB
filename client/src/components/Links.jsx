import { withSource } from "../pairSource.js";

function Links({ pdbId, source, fasta, pairs }) {
  const id = encodeURIComponent(pdbId);
  return (
    <>
      <div className="link_files">
        {fasta > 0 && <a className="download" href={`/structure/${id}/fasta`} download>Sequences as FASTA</a>}
        {pairs && <a className="download" href={withSource(`/api/entries/${id}/base_pairs?format=csv`, source)} download>Base pairs as CSV</a>}
      </div>
      <ul className="link_list">
        <li><a href={`/report?entry_id=${id}`}>Report of this entry, as CSV or Excel</a></li>
        <li><a href={`/api/entries/${id}`}>This entry as JSON</a></li>
      </ul>
    </>
  );
}

export default Links;
