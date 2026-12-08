import { useState } from "react";

// Over the results of a pasted list: the IDs NA3DB does not hold (13.10).
function NotFound({ ids }) {
  const [copied, setCopied] = useState(false);
  const copy = () => navigator.clipboard?.writeText(ids.join(", ")).then(() => setCopied(true), () => {});
  return (
    <p className="not_found" role="status">
      Not in NA3DB yet: {ids.slice(0, 20).join(", ")}{ids.length > 20 && ` and ${ids.length - 20} more`}.{" "}
      <button type="button" className="link_button" onClick={copy}>{copied ? "Copied" : "Copy them"}</button>
    </p>
  );
}

export default NotFound;
