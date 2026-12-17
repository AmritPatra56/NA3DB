import { useEffect, useState } from "react";
import { PAGE_GROUPS } from "../structure.js";

// In full screen the other sections are hidden, so a link first steps back out of it.
function SectionNav({ sections, current, inert, onLeave }) {
  useEffect(() => {
    const nav = document.getElementById("section_nav");
    const item = nav?.querySelector('[aria-current="true"]');
    if (item && nav.scrollWidth > nav.clientWidth) {
      nav.scrollLeft = item.offsetLeft - nav.clientWidth / 2 + item.offsetWidth / 2;
    }
  }, [current]);

  const [ends, setEnds] = useState({ left: false, right: false });
  useEffect(() => {
    const nav = document.getElementById("section_nav");
    if (!nav) return;
    const measure = () => setEnds(hiddenEnds(nav));
    measure();
    nav.addEventListener("scroll", measure, { passive: true });
    const seen = new ResizeObserver(measure);
    seen.observe(nav);
    return () => { nav.removeEventListener("scroll", measure); seen.disconnect(); };
  }, [sections.length]);

  const slide = (way) => {
    const nav = document.getElementById("section_nav");
    nav.scrollBy({ left: way * nav.clientWidth * 0.7, behavior: "smooth" });
  };

  return (
    <nav className="section_nav" id="section_nav" aria-label="Sections of this page" inert={inert}>
      <button type="button" className="nav_slide nav_slide_left" hidden={!ends.left} tabIndex={-1}
              aria-label="Earlier sections" onClick={() => slide(-1)}>
        <i className="arrow" aria-hidden="true"></i>
      </button>
      {PAGE_GROUPS.map((group) => {
        const inGroup = sections.filter((s) => s.group === group.key);
        if (inGroup.length === 0) return null;
        return (
          <div className={`nav_group group_${group.key}`} key={group.key}>
            {inGroup[0].title !== group.label && <div className="nav_group_label">{group.label}</div>}
            {inGroup.map((s) => (
              <a href={`#${s.id}`} key={s.id} onClick={onLeave ? (ev) => { ev.preventDefault(); onLeave(s.id); } : undefined}
                 aria-current={s.id === current ? "true" : undefined}
                 className={`nav_item${s.title === group.label ? " nav_solo" : ""}${s.empty ? " empty" : ""}`}>{s.title}</a>
            ))}
          </div>
        );
      })}
      <button type="button" className="nav_slide nav_slide_right" hidden={!ends.right} tabIndex={-1}
              aria-label="More sections" onClick={() => slide(1)}>
        <i className="arrow" aria-hidden="true"></i>
      </button>
    </nav>
  );
}

// Which sides of the sideways tab row (below 1024 px) have sections out of sight (25.7).
export function hiddenEnds(nav) {
  const more = nav.scrollWidth - nav.clientWidth;
  return { left: more > 1 && nav.scrollLeft > 1, right: more > 1 && nav.scrollLeft < more - 1 };
}

export default SectionNav;
