import { useEffect, useState } from "react";
import { getJSON } from "../api.js";

// When nothing matches, the count each way out would give (25.8): one request per way, after
// the same settle as the main count, all dropped when the picks change. Null until all answer.
export function useZeroHints(ways, delay) {
  const key = ways.map((w) => w.query).join("\n");
  const [reply, setReply] = useState({ key: null, totals: {} });

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      Promise.all(key.split("\n").map((q) => getJSON("/api/count?" + q, controller.signal)
        .then((r) => [q, r.total], () => [q, undefined])))
        .then((pairs) => { if (!controller.signal.aborted) setReply({ key, totals: Object.fromEntries(pairs) }); });
    }, delay);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [key, delay]);

  if (reply.key !== key) return null;
  return ways.map((w, i) => ({ ...w, id: i, total: reply.totals[w.query] }));
}
