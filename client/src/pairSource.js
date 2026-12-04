// Which tool's base pairs the structure page shows: NApair by default, FR3D on ?pairs=fr3d.
// The default leaves every address as it was, so cached answers and old links still match.
export const PAIR_SOURCES = [
  { key: "napair", label: "NApair" },
  { key: "fr3d", label: "FR3D" },
];

export const pairLabel = (source) => PAIR_SOURCES.find((s) => s.key === source)?.label ?? PAIR_SOURCES[0].label;

export const pairSourceOf = (search) => (new URLSearchParams(search).get("pairs") === "fr3d" ? "fr3d" : "napair");

// An API address asking for this source's pairs.
export const withSource = (url, source) =>
  source === "fr3d" ? `${url}${url.includes("?") ? "&" : "?"}source=fr3d` : url;

// An assembly link that keeps the page on the same source.
export const assemblyLink = (key, source) => `?assembly=${key}${source === "fr3d" ? "&pairs=fr3d" : ""}#base-pairs`;

// The page's query with the source set, keeping the rest (an assembly, say).
export function searchWith(search, changes) {
  const params = new URLSearchParams(search);
  for (const [key, value] of Object.entries(changes)) {
    if (value === "" || value === null || (key === "pairs" && value === "napair")) params.delete(key);
    else params.set(key, value);
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}
