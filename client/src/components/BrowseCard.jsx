import BrowseRow from "./BrowseRow.jsx";

function BrowseCard({ card, answers, onAnswer, onTick }) {
  const { question, hint, rows, foot } = card;
  return (
    <section className="browse_card">
      <h2>{question}</h2>
      <p className="browse_hint">{hint}</p>
      <ul className="browse_rows">
        {rows.map((row) => (
          <BrowseRow key={row.label} row={row}
                     answer={answers[row.label]?.answer ?? "off"}
                     ticked={answers[row.label]?.ticked ?? []}
                     onAnswer={(target) => onAnswer(row.label, target)}
                     onTick={(option) => onTick(row.label, option)} />
        ))}
      </ul>
      {foot && <p className="browse_foot">{foot.text}</p>}
    </section>
  );
}

export default BrowseCard;
