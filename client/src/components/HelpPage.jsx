import { useEffect } from "react";
import { Link, useSearchParams } from "react-router";
import ErrorPage from "./ErrorPage.jsx";
import HelpFigure from "./HelpFigure.jsx";
import { rich } from "../rich.jsx";
import { useApi } from "../hooks/useApi.js";

// The long help: the same site written three times over, for three readers.
//
// The wording is help_guide.js on the server, fetched once as /api/help/guide
// and switched between here, so changing level is instant and does not fetch
// again. The level is in the address (/help?level=expert), as it was on the
// EJS site: a link to one depth can be bookmarked and sent.

const levelNamed = (levels, asked) => levels.find((l) => l.key === asked) ?? levels[0];

function HelpPage() {
  const [params] = useSearchParams();
  const guide = useApi("/api/help/guide");
  const levels = guide.data;
  const level = levels && levelNamed(levels, params.get("level"));

  useEffect(() => {
    document.title = level ? `NA3DB · Help · ${level.name}` : "NA3DB · Help";
  }, [level]);

  if (guide.error) {
    return <ErrorPage heading="Help" message="The help could not be loaded. Reload the page to try again." />;
  }
  if (!level) return null;

  const others = levels.filter((l) => l.key !== level.key);
  return (
    <div className="results_area">
      <div className="results_area_header">
        <h1>Help</h1>
      </div>

      <div className="results_area_body">
        <div className="help_page">
          {/* Real links, not buttons: each level is a page of its own to
              bookmark, and the choice survives a reload. */}
          <div className="help_levels">
            <div className="view_switch" role="group" aria-label="How much you already know">
              {levels.map((l) => (
                <Link key={l.key} to={`/help?level=${l.key}`} aria-pressed={l.key === level.key}>{l.name}</Link>
              ))}
            </div>
          </div>

          <p className="help_who">{level.who}</p>
          <p className="help_blurb">{level.blurb}</p>

          {/* The sections of this level, and a list of them to jump by. Every
              heading has its own id, so a link can point at one answer. */}
          <nav className="help_contents" aria-label="On this page">
            {level.sections.map((s) => <a key={s.id} href={`#${s.id}`}>{s.title}</a>)}
          </nav>

          {level.sections.map((s) => (
            <section className="help_section" id={s.id} key={s.id}>
              <h2><a href={`#${s.id}`}>{s.title}</a></h2>
              {s.parts.map((part, i) => <Part key={i} part={part} />)}
            </section>
          ))}

          <p className="help_next">
            Too shallow or too deep? Read the same site as{" "}
            {others.map((l, i) => (
              <span key={l.key}>
                <Link to={`/help?level=${l.key}`}>{l.name.toLowerCase()}</Link>
                {i < others.length - 1 ? " or " : ""}
              </span>
            ))}.
          </p>
        </div>
      </div>
    </div>
  );
}

function Part({ part }) {
  if (part.p) return <p>{rich(part.p)}</p>;
  if (part.list) return <ul>{part.list.map((item, i) => <li key={i}>{rich(item)}</li>)}</ul>;
  if (part.steps) return <ol>{part.steps.map((item, i) => <li key={i}>{rich(item)}</li>)}</ol>;
  if (part.table) {
    return (
      <div className="help_table_scroll">
        <table className="help_table">
          <thead><tr>{part.table.head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
          <tbody>
            {part.table.rows.map((row, i) => (
              <tr key={i}>{row.map((cell, j) => <td key={j}>{rich(cell)}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  // A drawing, with the words under it. The figures are components, not image
  // files, so they are drawn in the page's own colours and change with the
  // theme like everything else.
  if (part.figure) {
    return (
      <figure className="help_figure">
        <HelpFigure name={part.figure.name} />
        <figcaption>{rich(part.figure.caption)}</figcaption>
      </figure>
    );
  }
  // A picture kept as a file, drawn on its own paper: it is artwork, so it
  // keeps its own background in both themes rather than being tinted.
  if (part.image) {
    return (
      <figure className="help_figure help_image">
        <img src={part.image.src} alt={part.image.alt} loading="lazy" />
        <figcaption>{rich(part.image.caption)}</figcaption>
      </figure>
    );
  }
  // Room kept for a picture that is not drawn yet. It floats to one side and
  // the text runs past it, so the column is not one long ladder of paragraphs.
  // aria-hidden: there is nothing here to read out yet.
  if (part.slot) {
    return (
      <figure className={`help_slot help_slot_${part.slot.side}`} aria-hidden="true">
        <span className="help_slot_mark">Picture</span>
        <figcaption>{part.slot.caption}</figcaption>
      </figure>
    );
  }
  if (part.code) return <pre className="help_code"><code>{part.code}</code></pre>;
  return null;
}

export default HelpPage;
