import { solveRaw, cancelSolve } from "../solver.js";
import { boardSVG } from "../../board.js";
import { supportedKind, query, cspuzKinds, KIT_KINDS } from "../kinds.js";
import { shownRating, starsOf } from "../rating.js";
export { supportedKind };

export const VERSION = "1.15.0";

export function renderAnswer(result, options) {
  if (result?.status !== "ok" || !result.raw) return null;
  return boardSVG(result.raw, options);
}

function normalize(kind, result, elapsedMs) {
  const { raw, status } = result;
  const engine = result.engine ?? (kind === "numlin" ? "numlin" : cspuzKinds.has(kind) && !KIT_KINDS.has(kind) ? "cspuz" : "kit");
  const cspuz = engine === "cspuz" || engine === "cspuz-fallback";
  const name = cspuzKinds.get(kind);
  const solutions = status !== "ok" ? null : cspuz ? result.solutions : kind === "numlin"
    ? raw.answers >= 2 ? "2+" : String(raw.answers)
    : ["0", "1", "2+", "?"].includes(raw.solutions) ? raw.solutions : null;
  const rating = solutions === "1" && kind !== "numlin" && !cspuz && Number.isFinite(raw.rating_hundredths)
    ? shownRating(raw.rating_hundredths) : null;
  const answerKind = status !== "ok" ? null : cspuz ? result.answerKind : kind === "numlin"
    ? raw.answer ? solutions === "1" ? "full" : "example" : null
    : solutions === "0" ? null : solutions === "1" && raw.fallback?.engine === "cspuz" ? "full"
    : solutions === "1" && !(raw.unknown > 0 || raw.unsolved > 0 || raw.status === "STOPPED") ? "full"
    : kind === "sudoku" && raw.solution?.every(Boolean) ? "example" : "common";
  return { kind, status, solutions, rating, engine, answerKind,
    displayName: name ? { ja: name.ja, en: name.en } : null,
    stars: rating === null ? null : starsOf(rating),
    // True only in onPartial results: the answer is ready and the rating is still being measured.
    ratingPending: status === "ok" && raw.rating_pending === true,
    difficultyVersion: !cspuz && Number.isFinite(raw.difficulty_version) ? raw.difficulty_version : null,
    elapsedMs, ...(result.error ? { error: result.error } : {}),
    ...(result.errorKey ? { errorKey: result.errorKey } : {}), raw };
}

export async function solve(url, options = {}) {
  cancelSolve();
  const started = performance.now();
  const kind = supportedKind(url);
  let result;
  if (options.signal?.aborted) result = { status: "aborted", raw: {} };
  else if (typeof url !== "string" || !query(url).includes("/")) {
    result = { status: "invalid", error: "Invalid puzzle URL", errorKey: "error_url", raw: {} };
  } else if (!kind) result = { status: "unsupported", raw: {} };
  else {
    const { onPartial } = options;
    result = await solveRaw(kind === "numlin" ? `p?${query(url)}` : url, { ...options,
      onPartial: typeof onPartial === "function"
        ? partial => onPartial(normalize(kind, partial, performance.now() - started)) : undefined });
  }
  return normalize(kind, result, performance.now() - started);
}
