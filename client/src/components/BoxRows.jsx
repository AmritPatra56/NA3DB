import { joinWord } from "../answers.js";
import { BOX_ROW_NAMES, BOX_ROW_NOTES } from "../constants.js";

// The picks in the home page box, one row per question, each with a × to take it back (25.8).
function BoxRows({ rows, onRemove }) {
  return rows.map(({ area, chips }) => (
    <div className="box_row" key={area}>
      <span className="box_label" title={BOX_ROW_NOTES[area]}>{BOX_ROW_NAMES[area]}</span>
      {chips.map((chip, i) => {
        const word = joinWord(chips[i - 1], chip);
        return (
          <span className="box_pick" key={chip.held ?? chip.answer + "|" + (chip.option ?? "")}>
            {word && <span className="box_join">{word}</span>}
            <span className={chip.not ? "box_chip box_chip_not" : "box_chip"}>
              {chip.text}
              <button type="button" className="box_chip_x" aria-label={"Remove " + chip.text}
                      onClick={() => onRemove(chip)}>×</button>
            </span>
          </span>
        );
      })}
    </div>
  ));
}

export default BoxRows;
