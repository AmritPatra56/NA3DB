import { useEffect } from "react";
import { useLocation, useRouteError } from "react-router";
import ErrorPage from "./ErrorPage.jsx";
import { reportCrash } from "../api.js";

// Shown when a page throws while drawing, in place of the browser's stack trace.
function CrashPage() {
  const error = useRouteError();
  const { pathname, search, hash } = useLocation();
  const where = pathname + search + hash;

  useEffect(() => { reportCrash(error, where); }, [error, where]);

  return <ErrorPage heading="Something went wrong" message="This page broke while it was being drawn. Reload it, or go back to Full search." />;
}

export default CrashPage;
