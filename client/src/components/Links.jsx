// Every way to save this entry is a button with the arrow (visual identity, section 7):
// the two wanted most often filled, the other two outlined.
function Links({ pdbId, fasta, pairs }) {
  const id = encodeURIComponent(pdbId);
  return (
    <div className="link_files">
      {fasta > 0 && <a className="download" href={`/structure/${id}/fasta`} download>Sequences as FASTA</a>}
      {pairs && <a className="download" href={`/api/entries/${id}/base_pairs?format=csv`} download>Base pairs as CSV</a>}
      <a className="download download_quiet" href={`/report?entry_id=${id}`}>Report as CSV or Excel</a>
      <a className="download download_quiet" href={`/api/entries/${id}`} download={`${pdbId}.json`}>This entry as JSON</a>
    </div>
  );
}

export default Links;
