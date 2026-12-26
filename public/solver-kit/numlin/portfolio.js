import {defaults, Scheduler} from './scheduler.js';
import {CoopScheduler} from './coop_scheduler.js';
import {DFSScheduler} from './dfs_scheduler.js';

export const PORTFOLIO_SAT = {engine: 'coop', sat_delay_ms: 500, sat_delay_max_cells: 400};
export const DFS_OPTIONS = {direction: 'race', cut: 25, memo_bits: 24, diag_shortcut: false};

// The page and the SDK use the same worker budget, start delay and cancellation.
// current is the scheduler whose details should be displayed.
export class PortfolioScheduler {
  constructor({url, options, name, workerFactory, now = () => performance.now(),
    onChange = () => {}, onLog = () => {}}) {
    this.url = url; this.o = {threads: defaults.threads, ...options}; this.now = now; this.onChange = onChange;
    this.logs = []; this.phase = 'idle'; this.result = null; this.timer = null;
    const common = {url, name, now, onChange: s => this.changed(s),
      onLog: line => { if (this.active()) { this.logs.push(line); onLog(line); } }};
    this.dfs = new DFSScheduler({...common, options: {...DFS_OPTIONS, threads: 1, reuse_worker: true},
      workerFactory: id => workerFactory(id, 'dfs')});
    const coop = (this.o.sat ?? PORTFOLIO_SAT.engine) === 'coop';
    this.sat = new (coop ? CoopScheduler : Scheduler)({...common,
      options: {threads: Math.max(1, this.o.threads - 1), max: 2, ...(coop ? {} : {layout: 'B'})},
      workerFactory: id => workerFactory(id, 'sat')});
    this.current = this.dfs;
  }
  active() { return this.phase === 'solving' || this.phase === 'generating'; }
  elapsed() { return this.now() - this.started; }
  workers() {
    return this.sat.phase === 'idle' ? this.dfs.slots.length
      : this.sat.slots.length + Number(!!this.sat.plainSlot) + Number(this.dfs.active());
  }
  start() {
    if (this.phase !== 'idle') throw Error('scheduler already started');
    this.started = this.now(); this.phase = 'generating';
    if (!Number.isInteger(this.o.threads) || this.o.threads < 1 || this.o.threads > 64) {
      this.finish('error', 'Workers must be 1..64'); return;
    }
    const size = /numlin\/(\d+)\/(\d+)\//.exec(this.url);
    const delay = size && Number(size[1])*Number(size[2]) <= PORTFOLIO_SAT.sat_delay_max_cells
      ? PORTFOLIO_SAT.sat_delay_ms : 0;
    try {
      if (this.o.threads > 1 || delay) this.dfs.start();
      if (!this.active()) return;
      if (delay) this.timer = setTimeout(() => this.startSAT(), delay);
      else this.startSAT();
    } catch (e) { this.finish('error', String(e.message || e)); }
  }
  startSAT() {
    if (!this.active()) return;
    this.timer = null;
    this.current = this.sat;
    if (this.o.threads === 1) this.dfs.stop();
    try { this.sat.start(); } catch (e) { this.finish('error', String(e.message || e)); }
  }
  changed(s) {
    if (!this.active()) return;
    if (s.result) {
      if (s.result.status === 'stopped' && s !== this.current) return;
      this.current = s;
      this.finish(s.result.status, s.result.error);
    } else {
      this.phase = this.current.phase;
      this.onChange(this);
    }
  }
  tick() { if (this.active()) this.current.tick(); }
  stop() { if (this.active()) this.finish('stopped'); }
  finish(status, error = '') {
    if (!this.active()) return;
    clearTimeout(this.timer); this.timer = null;
    this.phase = status;
    const threads = this.sat.phase === 'idle' ? this.dfs.slots.length : this.o.threads;
    this.dfs.stop(); this.sat.stop();
    this.result = {answers: 0, answer: null, cpu_ms: 0, ...this.current.result,
      status, error, portfolio: true, worker_count: threads,
      engine: this.current === this.dfs ? 'dfs' : 'sat', wall_ms: this.elapsed()};
    this.onChange(this);
  }
}
