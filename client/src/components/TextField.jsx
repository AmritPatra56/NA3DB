import { ID_TEXT_LIMIT, TEXT_LIMIT } from "../constants.js";

function TextField({ filter, value, onValue }) {
  return (
    <div className="field">
      <label htmlFor={filter.key}>{filter.label}</label>
      <input type="text" maxLength={filter.key === "entry_id" ? ID_TEXT_LIMIT : TEXT_LIMIT} id={filter.key} name={filter.key} placeholder={filter.placeholder}
             aria-describedby={filter.hint ? `${filter.key}_hint` : undefined}
             value={value} onChange={(e) => onValue(e.target.name, e.target.value)} />
      {filter.hint && <p className="field_note" id={`${filter.key}_hint`}>{filter.hint}</p>}
    </div>
  );
}

export default TextField;
