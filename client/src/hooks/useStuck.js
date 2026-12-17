import { useEffect, useRef, useState } from "react";

// True while a sticky block is stuck at the top (25.10): the marker placed just above it then
// scrolls away from it. Any scroll, the page's or the filter panel's own, is checked.
export function useStuck() {
  const marker = useRef(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const check = () => {
      const m = marker.current;
      if (m) setStuck(m.nextElementSibling.getBoundingClientRect().top - m.getBoundingClientRect().top > 1);
    };
    document.addEventListener("scroll", check, { capture: true, passive: true });
    window.addEventListener("resize", check);
    return () => {
      document.removeEventListener("scroll", check, { capture: true });
      window.removeEventListener("resize", check);
    };
  }, []);
  return [marker, stuck];
}
