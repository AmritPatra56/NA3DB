// A section's own buttons, on one line at the top of its body, as Sequence map has them (19.13);
// the band above keeps only ? and the chevron.
function SectionBar({ lead, end }) {
  return (
    <div className="seqmap_bar section_bar">
      {lead}
      <span className="seqmap_bar_end">{end}</span>
    </div>
  );
}

export default SectionBar;
