export function resolveEngine(url, engine = "auto") {
  // 自動はハイブリッド: 行走査 DFS と協調 SAT を並走させ、先に結論を出した方を採る。
  // 400 マス以下では DFS を先に始め、SAT は少し待ってから加える（numlin/portfolio.js の PORTFOLIO_SAT）。
  return engine === "auto" ? "portfolio" : engine;
}

export function snapThreads(target) {
  return [1, 2, 4, 8].filter(n => n <= target).at(-1) || 1;
}

export function resolveThreads(threads = "auto") {
  return threads === "auto" ? snapThreads(Math.min(globalThis.navigator?.hardwareConcurrency || 4, 8)) : Number(threads);
}

