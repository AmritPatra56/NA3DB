import { useEffect, useState } from "react";
import { sectionBeingRead, hasScrolled, scrollToSection } from "../reading.js";
import { replaceAddress, here } from "../address.js";

/**
 * Which section is being read, for the sections list and the address.
 *
 * It used to pick the view as well -- scrolling to Conformation switched
 * Views to the 3D, scrolling to Base pairs switched it back -- and the
 * picture changing under a reader who was only scrolling past was more
 * surprising than useful. The tabs are the reader's now.
 */
export function useReading() {
  const [reading, setReading] = useState(null);

  useEffect(() => {
    let current = null;
    let frame = 0;
    function follow() {
      frame = 0;
      const here = sectionBeingRead();
      if (here === null || here === current) return;
      current = here;
      setReading(here);
      if (hasScrolled()) replaceAddress("#" + here);
    }
    const soon = () => { if (!frame) frame = requestAnimationFrame(follow); };
    document.addEventListener("scroll", soon, { capture: true, passive: true });
    addEventListener("resize", follow);
    scrollToSection(here().hash);
    soon();
    return () => {
      document.removeEventListener("scroll", soon, { capture: true });
      removeEventListener("resize", follow);
      cancelAnimationFrame(frame);
    };
  }, []);

  return { reading };
}
