import { Scheduler, defaults } from "./scheduler.js";
import { CoopScheduler } from "./coop_scheduler.js";
import { PortfolioScheduler, DFS_OPTIONS } from "./portfolio.js";
export { PORTFOLIO_SAT } from "./portfolio.js";
import { DFSScheduler } from "./dfs_scheduler.js";
import { decodePuzzle } from "./answer.js";
import { createWorker } from "../sdk/worker.js";

function inputError(key) {
  return Object.assign(new Error(key), { i18nKey: key });
}

function errorKey(error) {
  if (error.i18nKey) return error.i18nKey;
  const message = String(error.message || error);
  if (/expected.*(numlin|width|height)/i.test(message)) return "error_url";
  if (/254 pairs/.test(message)) return "error_pairs";
  if (/dimensions|cell array/.test(message)) return "error_dimensions";
  if (/hint|clue|board|encoding/.test(message)) return "error_hints";
  if (/alloc|memory/i.test(message)) return "error_memory";
  if (/load|fetch|worker failed/i.test(message)) return "error_load";
}

export function isNumlinUrl(text) {
  return text.includes("p?numlin/");
}

/** onProgress receives {status, engine, done, total, percent, threads, wall_ms}; DFS adds stage and direction.
 * engine "portfolio" runs both and reports progress as "sat" with the DFS stage attached. */
export function solveNumlin(text, { engine = "sat", threads = defaults.threads, onProgress, signal } = {}) {
  const empty = { kind: "numlin", engine, width: 0, height: 0, clues: [], answers: 0,
    answer: null, winner: null, plain_ms: null, cube_ms: null, direction: null, steps: 0,
    wall_ms: 0, cpu_ms: 0, threads: 0, cubes: 0, status: "error", error: "" };
  let puzzle, url;
  try {
    if (!["sat", "dfs", "coop", "portfolio", "portfolio-old", "portfolio-coop"].includes(engine)) throw inputError("error_engine");
    if (!Number.isInteger(threads) || threads < 1 || threads > 64) throw inputError("error_workers");
    if (!isNumlinUrl(text)) throw inputError("error_url");
    url = text.slice(text.indexOf("p?numlin/")).trim();
    puzzle = decodePuzzle(url);
  } catch (error) {
    return Promise.resolve({ ...empty, error: String(error.message || error), error_key: errorKey(error) });
  }
  if (signal?.aborted) return Promise.resolve({ ...empty, ...puzzle, status: "stopped" });
  const hybrid = engine.startsWith("portfolio");
  const Driver = hybrid ? PortfolioScheduler : engine === "dfs" ? DFSScheduler : engine === "coop" ? CoopScheduler : Scheduler;
  const options = engine === "dfs" ? { ...DFS_OPTIONS, threads: Math.min(threads, 8) } : { threads, max: 2 };
  if (engine === "portfolio-old") options.sat = "sat";
  if (engine === "portfolio-coop") options.sat = "coop";

  return new Promise(resolve => {
    let timer, settled = false, created = 0;   // created: workers actually constructed (a failed start is not counted)
    const stop = () => scheduler.stop();
    const finish = result => {
      if (settled) return;
      settled = true;
      clearInterval(timer);
      signal?.removeEventListener("abort", stop);
      const { answers, answer, wall_ms, cpu_ms, cubes, status, error, winner, plain_ms, cube_ms, worker_count, direction, steps } = result;
      const side = hybrid ? status === "stopped" ? "portfolio" : result.engine : engine;
      resolve({ ...empty, ...puzzle, engine: side, answers: answers ?? 0, answer: answer ?? null,
        wall_ms, cpu_ms: cpu_ms ?? 0, status, error, error_key: error ? errorKey(error) : undefined,
        threads: engine === "dfs" ? created : worker_count ?? scheduler.slots?.length ?? 0, ...(hybrid ? { portfolio: true } : {}),
        ...(side === "dfs" ? { direction: direction ?? null, steps: steps ?? 0 }
          : { cubes: cubes ?? 0, winner: winner ?? null, plain_ms: plain_ms ?? null, cube_ms: cube_ms ?? null }) });
    };
    const changed = run => {
      if (settled) return;
      if (run.result) { finish(run.result); return; }
      if (!onProgress || signal?.aborted) return;
      const s = hybrid ? run.current : run;
      const dfs = hybrid ? run.dfs : s;
      const count = hybrid ? run.workers() : s.slots.length + Number(!!s.plainSlot);
      const base = { status: s.phase, done: s.done, threads: count, wall_ms: run.elapsed() };
      const dfsPercent = () => dfs.progress() === null ? null : 100 * dfs.progress();
      if (s.engine === "dfs") {
        onProgress({ ...base, engine: "dfs", total: 8, percent: dfsPercent(),
          stage: s.raceStage, direction: s.continuation?.direction ?? null });
      } else {
        const live = s.liveTotal();
        onProgress({ ...base, engine: "sat", total: s.total ?? s.nodes.filter(n => !n.synthetic).length,
          percent: live > 0 ? 100 * s.workDone() / live : null,
          ...(hybrid && dfs.active() ? { portfolio: true, dfs_stage: dfs.raceStage, dfs_percent: dfsPercent() } : {}) });
      }
    };
    const scheduler = new Driver({ url, options, onChange: changed,
      workerFactory: (_, kind = engine) => {
        const worker = createWorker(new URL(kind === "dfs" ? "./dfs_worker.js" : "./worker.js", import.meta.url));
        created++;
        return worker;
      } });
    const fail = e => scheduler.finish("error", String(e.message || e));
    signal?.addEventListener("abort", stop, { once: true });
    timer = setInterval(() => {
      try { scheduler.tick(); } catch (e) { fail(e); }
    }, 250);
    try { scheduler.start(); } catch (e) { fail(e); }
  });
}
