import {defaults} from './scheduler.js';

export const coopDefaults = {
  threads: defaults.threads, max: 2, interval: 512, coordinator_interval: 128, cubes: 0,
};

// Worker zero runs a solver too. Shorter slices there reduce the time other
// workers wait for a pool update. All SAT state belongs to the workers.
export class CoopScheduler {
  constructor({url, options, name = 'numlin', workerFactory, now = () => performance.now(),
    onChange = () => {}, onLog = () => {}}) {
    this.url = url; this.name = name; this.o = {...coopDefaults, ...options};
    this.engine = 'coop'; this.workerFactory = workerFactory; this.now = now;
    this.onChange = onChange; this.onLog = onLog;
    this.phase = 'idle'; this.slots = []; this.logs = []; this.recent = [];
    this.serial = 0; this.done = 0; this.total = 0; this.steals = 0; this.cpu = 0;
    this.shared = 0; this.conflicts = 0; this.found = 0; this.genMs = 0;
    this.answer = null; this.result = null;
  }
  log(line) { this.logs.push(line); this.onLog(line); }
  elapsed() { return this.now() - this.started; }
  active() { return this.phase === 'generating' || this.phase === 'solving'; }
  liveTotal() { return this.total; }
  workDone() { return this.done; }
  tick() { if (this.active()) this.onChange(this); }
  stop() { if (this.active()) this.finish('stopped'); }
  start() {
    if (this.phase !== 'idle') throw Error('scheduler already started');
    this.started = this.now(); this.phase = 'generating';
    const {threads, max, interval, coordinator_interval} = this.o;
    try {
      if (!Number.isInteger(threads) || threads < 1 || threads > 64) throw Error('Workers must be 1..64');
      if (![1, 2].includes(max)) throw Error('max must be 1 or 2');
      if (![interval, coordinator_interval].every(n => Number.isSafeInteger(n) && n > 0 && n <= 1000000)) throw Error('invalid interval');
      this.log(`start ${this.name} cooperative SAT -j ${threads} --max ${max} --mode adaptive --interval ${interval} --coordinator-interval ${this.interval(0)} ${this.url}`);
      for (let id = 0; id < threads && this.active(); id++) {
        const worker = this.workerFactory(id);
        const slot = {id, worker, ready: false, job: null, peak: 0, imports: 0, requests: new Map()};
        this.slots.push(slot);
        worker.onmessage = ({data}) => {
          if (!this.active()) return;
          try { this.message(slot, data); } catch (e) { this.finish('error', String(e.message || e)); }
        };
        worker.onerror = worker.onmessageerror = event => {
          event.preventDefault?.();
          if (this.active()) this.finish('error', event.message || 'cooperative worker failed');
        };
      }
      this.tick();
    } catch (e) { this.finish('error', String(e.message || e)); }
  }
  interval(id) {
    return id === 0 && this.o.threads > 1
      ? Math.min(this.o.interval, this.o.coordinator_interval) : this.o.interval;
  }
  send(slot, payload) {
    const token = ++this.serial;
    // Worker zero can have several sync requests in flight alongside its own step.
    slot.requests.set(token, payload.op);
    slot.worker.postMessage({type: 'coop', token, payload, url: payload.op === 'init' ? this.url : ''});
  }
  message(slot, data) {
    slot.peak = Math.max(slot.peak, data.memory_bytes || 0);
    if (data.error || data.type === 'error') throw Error(data.error || 'cooperative worker failed');
    if (data.type === 'log') { this.log(data.line); return; }
    if (data.type === 'ready') {
      if (slot.ready) return;
      slot.ready = true;
      this.send(slot, {...this.o, op: 'init', id: slot.id, interval: this.interval(slot.id)});
      return;
    }
    const op = slot.requests.get(data.token);
    if (!op) return;
    slot.requests.delete(data.token);
    const p = data.packet;
    if (data.type !== 'coop' || !p) throw Error('invalid cooperative reply');
    if (op === 'init') {
      if (typeof p.hash !== 'string' || !p.hash) throw Error('missing SAT fingerprint');
      slot.hash = p.hash;
      if (this.slots.every(s => s.hash)) {
        this.send(this.slots[0], {op: 'start', hashes: this.slots.map(s => s.hash)});
      }
    } else if (op === 'step') {
      if (!slot.job || !Number.isSafeInteger(p.imports)) throw Error('invalid SAT step');
      slot.imports = p.imports;
      if (p.outcome === 'model') slot.job.answers++;
      if (p.outcome === 'closed') {
        const {id, started, answers} = slot.job;
        const elapsed_ms = this.now() - started;
        this.cpu += elapsed_ms;
        this.recent.unshift({id, answers, elapsed_ms});
        this.recent.length = Math.min(20, this.recent.length);
        slot.job = null;
      }
      this.send(this.slots[0], {...p, op: 'sync', id: slot.id});
    } else {
      this.dispatch(p);
    }
  }
  dispatch(p) {
    if (!Array.isArray(p.jobs) || typeof p.finished !== 'boolean' ||
        ![p.total, p.done, p.initial, p.shared, p.conflicts, p.answers].every(n => Number.isSafeInteger(n) && n >= 0) ||
        p.done > p.total || p.answers > this.o.max || p.initial < 1 || p.initial > p.total) throw Error('invalid coordinator reply');
    const changed = p.done !== this.done || p.total !== this.total || this.found !== p.answers;
    if (this.phase === 'generating') {
      this.genMs = this.elapsed(); this.phase = 'solving';
      this.log(`[coop] ${p.initial} initial cubes in ${(this.genMs/1000).toFixed(3)} s`);
      if (!this.active()) return;
    }
    this.done = p.done; this.total = p.total; this.steals = p.total - p.initial;
    this.conflicts = p.conflicts; this.shared = p.shared; this.found = p.answers;
    if (p.answer) this.answer = p.answer;
    if (p.finished) {
      if (!!p.answers !== !!this.answer || (p.answers < this.o.max && p.done !== p.total)) throw Error('incomplete partition');
      this.finish('complete'); return;
    }
    for (const task of p.jobs) {
      const slot = this.slots[task.id];
      if (!slot || task.op !== 'step' || !Array.isArray(task.path) || !Number.isSafeInteger(task.cube)) throw Error('invalid assignment');
      slot.job ??= {id: task.cube, started: this.now(), type: 'solve', answers: 0};
      slot.job.depth = task.path.length;
      this.send(slot, task);
    }
    if (!this.slots.some(slot => slot.requests.size)) throw Error('no active cooperative search');
    if (changed) this.tick();
  }
  finish(status, error = '') {
    if (!this.active()) return;
    this.phase = status;
    const wall = this.elapsed();
    for (const slot of this.slots) {
      if (slot.job) this.cpu += this.now() - slot.job.started;
      slot.job = null; slot.requests.clear(); slot.worker.terminate();
    }
    const complete = status === 'complete';
    this.result = {status, error, engine: 'coop', winner: complete ? 'coop' : null, answers: this.found,
      answer: this.answer, max_answers: this.o.max, wall_ms: wall, cpu_ms: this.cpu, gen_ms: this.genMs,
      plain_ms: null, cube_ms: complete ? wall : null, worker_count: this.slots.length,
      cubes: this.total, total_nodes: this.total, solved: this.done, steals: this.steals,
      conflicts: this.conflicts, shared: this.shared, imports: this.slots.reduce((n,s) => n+s.imports, 0),
      worker_memory_bytes: this.slots.map(s => s.peak), options: this.o, url: this.url};
    this.log(`[${status}] ${error || `${this.found} answers, ${this.done}/${this.total} cubes, ${this.conflicts} conflicts, ${this.shared} shared`} in ${(wall/1000).toFixed(3)} s`);
    this.onChange(this);
  }
}
