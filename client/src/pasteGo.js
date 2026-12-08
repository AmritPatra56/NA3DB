import { listHref } from "./pasteIds.js";
import { go } from "./address.js";

// Where the paste box sends you, and reading a file into one (13.10).
export const FILE_MAX = 2_000_000;

export function readFile(file, onText) {
  if (file && file.size <= FILE_MAX) file.text().then(onText);
}

// Every ticked ID goes to the results; the results page names the ones NA3DB does not hold.
export const goList = (list) => go(listHref(list.items.filter((x) => x.on).map((x) => x.id)));
