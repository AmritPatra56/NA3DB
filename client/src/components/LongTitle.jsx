import { useLayoutEffect, useRef, useState } from "react";
import { useSize } from "../hooks/useSize.js";

// A title cut at two lines, with "more" to read the rest (phones cannot hover for the title text).
function LongTitle({ text }) {
  const box = useRef(null);
  const size = useSize(box);
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);

  useLayoutEffect(() => {
    const measure = (el) => setCut(el.scrollHeight > el.clientHeight + 1);
    if (!open) measure(box.current);
  }, [open, text, size?.width]);

  return (
    <>
      <span ref={box} className={open ? "ss_open" : undefined} title={text}>{text}</span>
      {(cut || open) && (
        <button type="button" className="ss_title_more" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "less" : "more"}
        </button>
      )}
    </>
  );
}

export default LongTitle;
