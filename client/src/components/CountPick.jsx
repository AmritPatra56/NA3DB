import { samePick } from "../pairGroup.js";

// A count in Base pairs that lights its pairs or bases up in the views (13.1).
function CountPick({ pick, lit, className, title, disabled, onPick, children }) {
  return (
    <button type="button" className={className ? `count_pick ${className}` : "count_pick"} aria-pressed={samePick(lit, pick)}
            title={title} disabled={disabled} onClick={() => onPick(pick)}>{children}</button>
  );
}

export default CountPick;
