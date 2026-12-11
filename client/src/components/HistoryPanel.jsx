import { useEffect } from "react";
import HistoryList from "./HistoryList.jsx";
import { setHistoryOpen, useHistoryOpen } from "../hooks/useHistory.js";

// The drawer beside the rail, over the page; it closes once a search is picked (19.23).
function HistoryPanel() {
  const open = useHistoryOpen();
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      setHistoryOpen(false);
      document.querySelector(".rail-q")?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open) return null;
  const close = () => setHistoryOpen(false);
  return (
    <>
      <div className="history_scrim" onClick={close} />
      <section id="history_panel" className="history_box" aria-label="Your searches">
        <div className="history_head">
          <h2>Your searches</h2>
          <button type="button" className="history_close" aria-label="Close" onClick={close}>‹</button>
        </div>
        <HistoryList onPick={close} />
      </section>
    </>
  );
}

export default HistoryPanel;
