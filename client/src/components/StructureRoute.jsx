import { useLocation, useOutletContext, useParams } from "react-router";
import StructurePage from "./StructurePage.jsx";
import { pairSourceOf } from "../pairSource.js";

function StructureRoute() {
  const { id } = useParams();
  const { onFailed } = useOutletContext();
  const location = useLocation();
  const assembly = new URLSearchParams(location.search).get("assembly") ?? "";
  const source = pairSourceOf(location.search);
  const expanded = location.state ?? null;
  return <StructurePage key={id} id={id} assembly={assembly} source={source} expanded={expanded} onFailed={onFailed} />;
}

export default StructureRoute;
