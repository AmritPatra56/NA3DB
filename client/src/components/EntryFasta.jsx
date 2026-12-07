import DownloadMenu from "./DownloadMenu.jsx";
import { counted } from "../format.js";

function EntryFasta({ pdbId, fasta }) {
  const url = `/structure/${pdbId}/fasta`;
  if (fasta.na && fasta.na < fasta.all) {
    return (
      <DownloadMenu label="FASTA" title="Download sequences as FASTA">
        <a href={`${url}?only=na`} download>Nucleic acids only <span>{counted(fasta.na, "molecule", "molecules")}</span></a>
        <a href={url} download>All polymers <span>{fasta.all} molecules</span></a>
      </DownloadMenu>
    );
  }
  if (!fasta.all) return null;
  const what = fasta.all === 1 ? "the sequence" : `all ${fasta.all} sequences`;
  return <a className="download download_small" href={url} download title={`Download ${what} as FASTA`}>FASTA</a>;
}

export default EntryFasta;
