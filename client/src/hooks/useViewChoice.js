import { useState } from "react";
import { askedView, keepView } from "../views.js";
import { remember, remembered } from "../remember.js";
import { LINKED_VIEW } from "../constants.js";

export function useViewChoice(viewer) {
  const [start] = useState(askedView);
  const [chosen, setChosen] = useState(null);
  const [mounted, setMounted] = useState(() => viewer && start === "3d");
  const [linked, setLinked] = useState(() => remembered(LINKED_VIEW, "on"));

  const link = (on) => {
    remember(LINKED_VIEW, on ? "on" : "off");
    setLinked(on);
  };

  return {
    // What the reader picked, else what the address asked for: nothing
    // else changes the view, and scrolling past a section no longer does.
    open: chosen ?? start,
    linked,
    mounted,
    onShow: (view) => {
      setChosen(view);
      if (view === "3d" && viewer) setMounted(true);
      keepView(view);
    },
    onLink: () => link(!linked),
    onStart3d: () => {
      setChosen("3d");
      setMounted(true);
    },
  };
}
