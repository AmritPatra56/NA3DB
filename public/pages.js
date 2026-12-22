// Every page address, once: the server answers them and the React app draws them (26.5).
// client/src/routes.jsx says which component each one is.
export const PAGES = {
    landing: "/", search: "/search", structure: "/structure/:id", report: "/report", help: "/help"
};
// Linked in the footer but not written yet: address and heading.
export const UNWRITTEN = { cite: "How to cite", contact: "Contact" };
