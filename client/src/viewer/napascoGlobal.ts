/**
 * The global NAPASCO, for a calibration the C++ does not summarise.
 *
 * `napasco_global` in the JSON is the frame score's, and it is the only global
 * the C++ forms: the HOR calibration arrives as a per-pair score, so its
 * global has to be computed here. The arithmetic is a hand port of
 * napair::trimmed_geometric_mean and napair::summarize (NAPAIR_C
 * src/annotation.cpp), which is the kind of duplication that drifts, so it is
 * checked rather than trusted — wasm/verify-global.mjs runs this same code
 * over the *frame* scores and compares what it gets with the global the C++
 * put in the summary, for every model of every test structure. If the port
 * were wrong, that comparison would fail.
 */

import type { BasePair } from './types'

/**
 * Geometric mean after discarding the lowest and highest `trimFraction` of the
 * values.
 *
 * Non-positive values, and NaN, are dropped rather than clamped: they have no
 * logarithm, and a -Infinity would swallow the whole mean. Trimming everything
 * away falls back to the untrimmed set, which only happens for very short
 * lists.
 */
export function trimmedGeometricMean(values: number[], trimFraction = 0.05): number | null {
  // `> 0` rejects NaN as well, which is the C++ predicate exactly.
  const kept = values.filter((v) => v > 0)
  if (kept.length === 0) return null

  kept.sort((a, b) => a - b)
  const n = kept.length
  // Truncated, not rounded, as in the Python this descends from.
  const trim = Math.trunc(n * trimFraction)

  let begin = 0
  let end = n
  if (trim > 0 && 2 * trim < n) {
    begin = trim
    end = n - trim
  }
  if (begin >= end) {
    begin = 0
    end = n
  }

  let logSum = 0
  for (let i = begin; i < end; i++) logSum += Math.log(kept[i])
  return Math.exp(logSum / (end - begin))
}

/**
 * The global over one calibration's per-pair scores.
 *
 * `pairs` is one entry per annotation, which is what the C++ summarises too —
 * a pair carrying two annotations contributes both, since each was scored
 * separately. Pass the rows of one model for that model's global, or every row
 * for the entry's.
 */
export function globalScore(
  pairs: BasePair[],
  score: (pair: BasePair) => number | null | undefined
): number | null {
  const values: number[] = []
  for (const pair of pairs) {
    const value = score(pair)
    if (value !== null && value !== undefined) values.push(value)
  }
  return trimmedGeometricMean(values)
}

export const frameScore = (pair: BasePair) => pair.validation?.napasco
export const horScore = (pair: BasePair) => pair.validation?.hor?.napasco
