import type { KitResult } from './sdkResult';

interface SolverKit {
  VERSION: string;
  supportedKind(url: string): string | null;
  solve(url: string, options: { signal: AbortSignal; threads: number }): Promise<KitResult>;
}

// The public SDK creates its own module Workers. Load it on the first solve
// only, from this application origin, so editing and SSR require no Worker.
let pending: Promise<SolverKit> | undefined;
let retries = 0;
export function loadSolverKit(): Promise<SolverKit> {
  if (pending) return pending;
  const url = new URL('/solver-kit/sdk/v1/index.js', location.href);
  if (retries) url.searchParams.set('retry', String(retries));
  pending = import(/* @vite-ignore */ url.href).then((sdk: SolverKit) => {
    if (sdk.VERSION !== '1.15.0') throw new Error('Unexpected solver-kit version');
    return sdk;
  }).catch(error => {
    pending = undefined;
    retries++;
    throw error;
  });
  return pending;
}
