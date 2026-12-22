import App from "./App.jsx";
import CrashPage from "./components/CrashPage.jsx";
import Landing from "./components/Landing.jsx";
import SearchPage from "./components/SearchPage.jsx";
import StructureRoute from "./components/StructureRoute.jsx";
import UnwrittenPage from "./components/UnwrittenPage.jsx";
import ReportPage from "./components/ReportPage.jsx";
import HelpPage from "./components/HelpPage.jsx";
import NotFoundPage from "./components/NotFoundPage.jsx";
import { PAGES, UNWRITTEN } from "../../public/pages.js";

export const routes = [
  { path: PAGES.landing, element: <Landing /> },
  { path: PAGES.search, element: <SearchPage /> },
  { path: PAGES.structure, element: <StructureRoute /> },
  { path: PAGES.report, element: <ReportPage /> },
  { path: PAGES.help, element: <HelpPage /> },
  ...Object.entries(UNWRITTEN).map(([path, heading]) => ({ path: "/" + path, element: <UnwrittenPage heading={heading} /> })),
  { path: "*", element: <NotFoundPage /> },
];

// The inner catch keeps the sidebar and footer; the outer one is for App itself breaking.
export const site = [
  { element: <App />, errorElement: <CrashPage />, children: [{ errorElement: <CrashPage />, children: routes }] },
];
