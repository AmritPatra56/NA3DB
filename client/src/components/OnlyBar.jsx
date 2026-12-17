// The top of the Explore in 3D page (25.15): what it is, and the way to the whole page.
function OnlyBar({ onAll }) {
  return (
    <div className="linked_bar">
      <span className="linked_title">Explore in 3D</span>
      <button type="button" className="download download_small only_all" onClick={onAll}>Show all sections</button>
    </div>
  );
}

export default OnlyBar;
