export const COUNT_SETTLE_MS = 250;
export const SUGGEST_MS = 150;
// The server turns longer search text away (search.js TEXT_LIMIT).
export const TEXT_LIMIT = 500;
// Entry ID takes a pasted list of up to 1,000 IDs, counted in IDs on the server (19.3).
export const ID_TEXT_LIMIT = 6000;
export const BOX_PLACEHOLDER = "Search an id, molecule, author, organism or sequence";
export const POLYMER_TYPE_ALIASES = {
  "Nucleic acid": ["DNA", "RNA", "DNA/RNA"],
  "Protein/NA": ["Protein/DNA", "Protein/RNA", "Protein/DNA/RNA"],
};
export const DISPLAY_PARAMS = ["page", "sort", "view", "per_page", "match", "fields", "panel", "table", "proteins", "water"];
export const UNWRITTEN = { cite: "How to cite", contact: "Contact" };
export const UNWRITTEN_MESSAGE = "This page is being written.";
export const NONE_RECORDED = "None recorded for this entry.";
export const NO_BASE_PAIRS = "No base pairs were found in this entry.";
export const NO_SAME_SEQUENCE = "No other entry has a chain with exactly this sequence.";

export const PHONE = "(max-width: 640px)";

// localStorage: the pair groups switched off in the 2D diagram, comma-separated.
export const TWO_D_HIDDEN = "two_d_hidden";

// localStorage: "on" when the Views section shows the 1D and 2D linked.
export const LINKED_VIEW = "linked_view";
// How much of the two-column room Views take on wide screens ("auto" or a share like 0.55).
export const VIEWS_SHARE_KEY = "views_share";
// Before 10.3 Views were only normal or wide; "on" here still means wide.
export const VIEWS_WIDE_KEY = "views_wide";

// The 1D shows every strand up to this many; more start from the linked ones (detail.js MAP_STRANDS).
export const MAP_STRANDS = 8;

// Landing lists that grow with the archive (modified nucleotides) show this many at a time (search.js BROWSE_TOP).
export const BROWSE_STEP = 10;
