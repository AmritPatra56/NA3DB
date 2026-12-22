import { useMedia } from "./useMedia.js";
import { isSearch, isSearchAddress, panelChoiceOf } from "../searchQuery.js";
import { here } from "../address.js";
import { PHONE } from "../constants.js";

// The filter panel is open unless the reader folds it. On a phone it starts folded once
// something is searched, or it would push every result off the screen (26.2).
export function usePanelFold(query) {
  const phone = useMedia(PHONE);
  const { search } = here();
  const choice = query ? query.panelChoice : panelChoiceOf(search);
  const searched = query ? isSearch(query.filters) : isSearchAddress(search);

  return {
    open: choice ?? !(phone && searched),
    // Open is what a wide screen does anyway, so only a phone writes it in the address.
    choiceOf: (open) => (open && !phone ? null : open),
  };
}
