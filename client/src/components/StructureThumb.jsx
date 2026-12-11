import { useState } from "react";

// The picture of one structure, drawn by db/render_thumbnails.py and served
// from /assets/thumbs: the nucleic acid as a cartoon, RNA blue and DNA orange,
// a shade apart for each strand, stood up so its longest axis runs down the
// frame.
//
// An entry whose picture has not been drawn yet keeps the empty slot it had
// before. The image takes itself out of the page on error rather than leaving
// the browser's broken icon, so a half-drawn set looks like the old empty
// frames and not like a fault.
function StructureThumb({ pdbId }) {
  const [missing, setMissing] = useState(false);
  if (missing) return null;

  return (
    <img className="structure_thumb" alt="" loading="lazy" decoding="async"
         src={`/assets/thumbs/${encodeURIComponent(String(pdbId).toUpperCase())}.png`}
         onError={() => setMissing(true)} />
  );
}

export default StructureThumb;
