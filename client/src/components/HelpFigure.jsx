// The help's own drawings.
//
// They are drawn here rather than kept as image files so they take the page's
// colours: every class below is one the real pictures use (public/style.css),
// which is why a stem in the figure is the green a stem is everywhere else,
// and why both themes work without a second copy of each drawing.

// The arc picture, taken apart: the molecule as a line, its pairs as arcs.
function ArcAnatomy() {
  return (
    <svg className="fig" viewBox="0 0 600 180" role="img"
         aria-label="A molecule drawn as a line, with its base pairs as arcs above and below it">
      <path className="arc_strand" d="M 60 120 H 540" />
      <text className="arc_name arc_end" x="52" y="124">5′</text>
      <text className="arc_name" x="548" y="124">3′</text>

      {/* A stem: three canonical pairs nested inside one another. */}
      <path className="arc_wc" fill="none" strokeWidth="2.2" d="M 100 120 C 100 36 260 36 260 120" />
      <path className="arc_wc" fill="none" strokeWidth="2.2" d="M 120 120 C 120 50 240 50 240 120" />
      <path className="arc_wc" fill="none" strokeWidth="2.2" d="M 140 120 C 140 64 220 64 220 120" />

      <path className="arc_gu" fill="none" strokeWidth="2.2" d="M 300 120 C 300 72 360 72 360 120" />

      {/* A pair that crosses the stem, drawn under the line so the secondary
          structure above stays readable. */}
      <path className="arc_nc" fill="none" strokeWidth="2.2" d="M 180 120 C 180 176 460 176 460 120" />

      <circle className="fig_dot" cx="420" cy="120" r="4.5" />

      <text className="fig_label fig_mid" x="180" y="26">a stem</text>
      <text className="fig_label fig_mid" x="330" y="62">G–U wobble</text>
      <text className="fig_label fig_mid" x="320" y="172">a crossing pair</text>
      <text className="fig_label fig_mid" x="420" y="106">modified</text>
    </svg>
  );
}

// The sequence map, taken apart: one column per nucleotide, the backbone step
// above it, the pairing below it, one row per family.
const SEQ = ["G", "C", "U", "G", "A", "c", "G", "U", "A", "A", "C", "A", "G", "C"];
const TALL = [38, 34, 30, 22, 12, 18, 31, 27, 33, 29, 35, 30, 36, 0];
const WC = ["(", "(", "(", ".", ".", ".", ".", ".", ".", ".", ".", ")", ")", ")"];
const CWW = [".", ".", ".", "(", ".", ".", ".", ")", ".", ".", ".", ".", ".", "."];
const column = (i) => 96 + i * 33;

function SequenceMap() {
  return (
    <svg className="fig" viewBox="0 0 600 190" role="img"
         aria-label="A sequence map: a bar per backbone step, the sequence, then one bracket row per base pair family">
      {SEQ.map((letter, i) => (
        <g key={i}>
          {/* The step to the next nucleotide: colour is its NtC class, height
              its confal score. The last column has no step after it. */}
          {TALL[i] > 0 &&
            <rect className="fig_bar" x={column(i) - 11} y={62 - TALL[i]} width="22" height={TALL[i]} rx="2" />}
          <text className={"fig_seq fig_mid" + (letter === letter.toLowerCase() ? " fig_seq_mod" : "")}
                x={column(i)} y="88">{letter}</text>
          <text className="fig_bracket fig_mid" x={column(i)} y="118">{WC[i]}</text>
          <text className="fig_bracket fig_mid" x={column(i)} y="144">{CWW[i]}</text>
        </g>
      ))}

      <text className="fig_row fig_end" x="78" y="46">steps</text>
      <text className="fig_row fig_end" x="78" y="88">seq</text>
      <text className="fig_row fig_end" x="78" y="118">WC</text>
      <text className="fig_row fig_end" x="78" y="144">cWW</text>

      <text className="fig_note" x="96" y="172">height is the confal score, colour the NtC class · a lower case letter is a modified nucleotide</text>
    </svg>
  );
}

// By the name help_guide.js asks for. An unknown name draws nothing rather
// than breaking the page, and help.test.js makes sure there is no such name.
export const FIGURES = { "arc-anatomy": ArcAnatomy, "sequence-map": SequenceMap };

function HelpFigure({ name }) {
  const Drawing = FIGURES[name];
  return Drawing ? <Drawing /> : null;
}

export default HelpFigure;
