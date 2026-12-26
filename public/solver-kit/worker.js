// wasm ソルバーを実行する Web Worker。
// 重い盤面(仮置き・解数カウントの探索)でメインスレッドを塞がないための分離。
import init, { solve_url_first, solve_url_rating } from "./pkg/solver_wasm.js";

const ready = init().then(() => null, error => error);

self.onmessage = async (event) => {
  const { id, url } = event.data;
  const loadError = await ready;
  if (loadError) {
    self.postMessage({ id, ok: false, error: String(loadError?.message ?? loadError), errorKey: "solver_failed" });
    return;
  }
  try {
    const first = solve_url_first(url);
    // へやわけは難易度の測定(人間の順の解き直し)に時間がかかる。答えと解の数を先に返してから測る。
    if (JSON.parse(first).rating_pending === true) {
      self.postMessage({ id, ok: true, partial: true, json: first });
      self.postMessage({ id, ok: true, json: solve_url_rating(url) });
    } else self.postMessage({ id, ok: true, json: first });
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err?.message ?? err) });
  }
};
