import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const firebase = vi.hoisted(() => ({
  initializeApp: vi.fn(() => ({ name: 'fixture' })),
  getAnalytics: vi.fn(() => ({ name: 'analytics' })),
}));
vi.mock('firebase/app', () => ({ initializeApp: firebase.initializeApp }));
vi.mock('firebase/analytics', () => ({ getAnalytics: firebase.getAnalytics }));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'local-fixture');
  vi.stubEnv('VITE_FIREBASE_API_KEY', 'not-a-key');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it.each([
  'http://localhost:4173', 'http://kit.localhost:5173', 'http://localhost.:4173',
  'http://127.0.0.1', 'http://127.1.2.3:5120', 'http://0.0.0.0:5173', 'http://[::1]:4173', 'http://[::]:4173',
])('keeps Firebase available to adapters without measuring a preview at %s', async url => {
  vi.stubGlobal('window', { location: new URL(url) });
  const { app, analytics } = await import('../firebase');
  expect(app).toEqual({ name: 'fixture' });
  expect(firebase.initializeApp).toHaveBeenCalledOnce();
  expect(firebase.getAnalytics).not.toHaveBeenCalled();
  expect(analytics).toBeNull();
});

it.each(['https://puzzle-kit.logicpuzzle.app', 'https://puzzle-kit-24d99.web.app',
  'https://localhost.example.com', 'https://127.0.0.1.example.com'])('preserves the existing browser behavior at %s', async url => {
  vi.stubGlobal('window', { location: new URL(url) });
  const { app, analytics } = await import('../firebase');
  expect(firebase.getAnalytics).toHaveBeenCalledExactlyOnceWith(app);
  expect(analytics).toEqual({ name: 'analytics' });
});

it('does not require a window to initialize the app', async () => {
  vi.stubGlobal('window', undefined);
  const { app, analytics } = await import('../firebase');
  expect(app).toEqual({ name: 'fixture' });
  expect(firebase.getAnalytics).not.toHaveBeenCalled();
  expect(analytics).toBeNull();
});

it('leaves both features off when a local QA build has no Firebase settings', async () => {
  vi.stubEnv('VITE_FIREBASE_API_KEY', '');
  const { app, analytics } = await import('../firebase');
  expect(app).toBeNull();
  expect(analytics).toBeNull();
  expect(firebase.initializeApp).not.toHaveBeenCalled();
  expect(firebase.getAnalytics).not.toHaveBeenCalled();
});

function simulateNetwork(url: string, onLine: boolean) {
  const browser = Object.assign(new EventTarget(), { location: new URL(url), navigator: { onLine } });
  vi.stubGlobal('window', browser);
  return () => {
    browser.navigator.onLine = true;
    browser.dispatchEvent(new Event('online'));
  };
}

it('keeps the app available offline and starts measurement once on reconnect', async () => {
  const reconnect = simulateNetwork('https://kit.example.invalid', false);
  const kit = await import('../firebase');
  expect(kit.app).toEqual({ name: 'fixture' });
  expect(kit.analytics).toBeNull();
  window.dispatchEvent(new Event('online'));
  expect(firebase.getAnalytics).not.toHaveBeenCalled();
  reconnect();
  reconnect();
  expect(kit.analytics).toEqual({ name: 'analytics' });
  expect(firebase.getAnalytics).toHaveBeenCalledExactlyOnceWith(kit.app);
  expect(firebase.initializeApp).toHaveBeenCalledOnce();
});

it('does not restart analytics if the page was online at startup', async () => {
  const reconnect = simulateNetwork('https://kit.example.invalid', true);
  const kit = await import('../firebase');
  expect(firebase.getAnalytics).toHaveBeenCalledOnce();
  reconnect();
  expect(firebase.getAnalytics).toHaveBeenCalledExactlyOnceWith(kit.app);
});

it.each(['http://kit.localhost', 'http://127.0.0.1:5173'])('ignores reconnects for %s', async url => {
  const reconnect = simulateNetwork(url, false);
  const kit = await import('../firebase');
  reconnect();
  expect(kit.app).toEqual({ name: 'fixture' });
  expect(kit.analytics).toBeNull();
  expect(firebase.getAnalytics).not.toHaveBeenCalled();
});

it('does not enable Firebase on reconnect without a project', async () => {
  const reconnect = simulateNetwork('https://kit.example.invalid', false);
  vi.stubEnv('VITE_FIREBASE_PROJECT_ID', '');
  const kit = await import('../firebase');
  reconnect();
  expect(kit.app).toBeNull();
  expect(kit.analytics).toBeNull();
  expect(firebase.initializeApp).not.toHaveBeenCalled();
  expect(firebase.getAnalytics).not.toHaveBeenCalled();
});
