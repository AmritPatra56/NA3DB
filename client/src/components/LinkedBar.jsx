// The top of the linked workspace. Full screen is left with the browser's Back (or Esc), so it has no button.
function LinkedBar({ full, onFull }) {
  return (
    <div className="linked_bar">
      <span className="linked_title">1D and 2D linked</span>
      {!full && (
        <button type="button" className="secondary secondary_small linked_full" onClick={onFull}
                title="Use the room of the whole page; Back returns">Full screen</button>
      )}
    </div>
  );
}

export default LinkedBar;
