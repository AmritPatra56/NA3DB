import BrowseCard from "./BrowseCard.jsx";
import { useMedia } from "../hooks/useMedia.js";
import { THREE_COLUMNS, TWO_COLUMNS, browseColumns } from "../browseColumns.js";

// Each column stacks its own cards, so a list opening in one never pushes the others apart.
function BrowseColumns({ cards, answers, onAnswer, onTick }) {
  const three = useMedia(THREE_COLUMNS);
  const two = useMedia(TWO_COLUMNS);
  const columns = browseColumns(cards, three ? 3 : two ? 2 : 1);
  return (
    <div className="browse picking" style={{ "--columns": columns.length }}>
      {cards.length > 0 && columns.map((col) => (
        <div key={col.map((c) => c.area).join(" ")} className="browse_column">
          {col.map((card) => (
            <BrowseCard key={card.area} card={card} answers={answers} onAnswer={onAnswer} onTick={onTick} />
          ))}
        </div>
      ))}
    </div>
  );
}

export default BrowseColumns;
