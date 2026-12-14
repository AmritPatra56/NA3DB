import { Link } from "react-router";

// The help's small markup, as elements.
//
// help_guide.js and help_texts.js are written as plain text, with `code` for
// a code span and [words](/address) for a link. The EJS site turned that into
// a string of HTML; React makes nodes instead, so nothing is ever handed to
// dangerouslySetInnerHTML and a stray angle bracket in the wording is just an
// angle bracket.
//
// A link inside the site is a <Link>, so it moves without a page load like
// every other link here; one to another site opens in its own tab.
const MARKUP = /`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;

export function rich(text) {
  const out = [];
  let at = 0;
  for (const m of String(text).matchAll(MARKUP)) {
    if (m.index > at) out.push(text.slice(at, m.index));
    const [whole, code, words, href] = m;
    if (code !== undefined) {
      out.push(<code key={m.index}>{code}</code>);
    } else if (/^https?:/.test(href)) {
      out.push(<a key={m.index} href={href} target="_blank" rel="noopener">{words}</a>);
    } else {
      out.push(<Link key={m.index} to={href}>{words}</Link>);
    }
    at = m.index + whole.length;
  }
  if (at < text.length) out.push(text.slice(at));
  // One string stays a string: a plain paragraph needs no wrapping.
  return out.length === 1 && typeof out[0] === "string" ? out[0] : out;
}
