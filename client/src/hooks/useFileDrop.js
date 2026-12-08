import { useState } from "react";
import { readFile } from "../pasteGo.js";

// A file dropped on a paste box fills it.
export function useFileDrop(onText) {
  const [dragging, setDragging] = useState(false);
  return {
    dragging,
    on: {
      onDragOver: (e) => { e.preventDefault(); setDragging(true); },
      onDragLeave: () => setDragging(false),
      onDrop: (e) => { e.preventDefault(); setDragging(false); readFile(e.dataTransfer.files[0], onText); },
    },
  };
}
