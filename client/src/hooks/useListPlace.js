import { useLayoutEffect, useRef } from "react";
import { entryKey } from "../address.js";
import { keepPlace, placeOf } from "../place.js";

// Keeps the list's scroll when the page is left, and puts it back once the results of that same entry are drawn again.
export function useListPlace(listRef, ready) {
  const key = useRef(entryKey());
  const restored = useRef(false);

  useLayoutEffect(() => {
    key.current = entryKey();
  });

  useLayoutEffect(() => {
    const list = listRef.current;
    return () => keepPlace(key.current, { list: list.scrollTop, page: window.scrollY });
  }, [listRef]);

  useLayoutEffect(() => {
    if (!ready || restored.current) return;
    restored.current = true;
    const place = placeOf(key.current);
    if (!place) return;
    listRef.current.scrollTop = place.list;
    window.scrollTo(0, place.page);
  }, [ready, listRef]);
}
