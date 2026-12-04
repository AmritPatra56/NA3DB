import { bandsIn } from "../napasco.js";

// The NAPASCO key: only the bands this picture has, with the 3D viewer's labels.
function BandKey({ bands }) {
  const shown = bandsIn(bands);
  if (!shown.length) return null;
  return (
    <div className="arc_key band_key" aria-label="NAPASCO colours">
      <span className="band_key_say">NAPASCO</span>
      {shown.map((b) => <span key={b.key}><i style={{ background: b.colour }}></i>{b.label}</span>)}
    </div>
  );
}

export default BandKey;
