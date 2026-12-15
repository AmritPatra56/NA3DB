// Every way to save this entry is a button with the arrow (visual identity, section 7):
// four filled buttons, two on a row; the report page is for search results (19.10).
// The ZIP link stays put so scripts can fetch it; /download/urls.txt lists them all.
function Links({ pdbId, fasta, pairs }) {
  const id = encodeURIComponent(pdbId);
  return (
    <div className="link_files">
      {fasta > 0 && <a className="download" href={`/structure/${id}/fasta`} download>Sequences as FASTA</a>}
      {pairs && <a className="download" href={`/api/entries/${id}/base_pairs?format=csv`} download>Base pairs as CSV</a>}
      <a className="download" href={`/api/entries/${id}`} download={`${pdbId}.json`}>This entry as JSON</a>
      <a className="download" href={`/download/${id}.zip`} download>Annotated mmCIF as ZIP</a>
    </div>
  );
}

export default Links;
