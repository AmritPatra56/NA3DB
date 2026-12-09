// Opens the linked workspace in place of the tiles: the 1D and 2D together, each lighting the other.
function ViewLink({ linked, onLink }) {
  return (
    <button type="button" className="secondary secondary_small band_link" aria-pressed={linked} onClick={onLink}
            title="Show the 1D and 2D together: pointing at a nucleotide in one lights it in the other">
      {linked ? "Close linked view" : "Linked view"}
    </button>
  );
}

export default ViewLink;
