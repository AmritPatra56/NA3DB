/**
 * Where the viewer's own files are served from.
 *
 * Moorhen's monomer library and shaders, the NAPAIR wasm and its worker, and
 * the curated reference pairs: 114 MB that Express serves out of public/, not
 * part of the client bundle. One constant so a move is one edit.
 */
export const MOORHEN_ASSETS = "/moorhen";
