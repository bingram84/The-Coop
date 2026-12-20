import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adSenseMode, showAdPrivacyChoices, startAdSense } from './webAdSense';

function setup() {
  const callbacks: Array<(() => void) | { CONSENT_API_READY?: () => void; CONSENT_DATA_READY?: () => void }> = [];
  const listeners = new Map<string, () => void>();
  const script = {
    dataset: {} as Record<string, string>,
    addEventListener: (name: string, callback: () => void) => listeners.set(name, callback),
    removeEventListener: (name: string) => listeners.delete(name),
    async: false,
    crossOrigin: '',
    src: '',
  };
  let inserted = false;
  const ads: object[] = [];
  const fakeWindow = { googlefc: { callbackQueue: callbacks }, adsbygoogle: ads };
  Object.defineProperty(globalThis, 'window', { value: fakeWindow, configurable: true });
  Object.defineProperty(globalThis, 'document', {
    value: {
      querySelector: () => inserted ? script : null,
      createElement: () => script,
      head: { appendChild: () => { inserted = true; } },
    },
    configurable: true,
  });
  return { callbacks, listeners, ads, fakeWindow, slot: { dataset: {} } as HTMLElement };
}

test('ads stay off without an explicit mode, exact HTTPS host, and valid live slot', () => {
  const location = { hostname: 'qklabs.us', protocol: 'https:' };
  assert.equal(adSenseMode('live', 'qklabs.us', location, '123'), 'live');
  assert.equal(adSenseMode('privacy-test', 'qklabs.us', location, ''), 'privacy-test');
  assert.equal(adSenseMode(undefined, 'qklabs.us', location, '123'), 'off');
  assert.equal(adSenseMode('live', 'other.example', location, '123'), 'off');
  assert.equal(adSenseMode('live', 'qklabs.us', { ...location, protocol: 'http:' }, '123'), 'off');
  assert.equal(adSenseMode('live', 'qklabs.us', location, ''), 'off');
});

test('ad request waits for consent and script and is sent only once', () => {
  const { callbacks, listeners, ads, slot } = setup();
  const errors: unknown[] = [];
  const stop = startAdSense(slot, true, () => {}, (error) => errors.push(error));
  const consent = callbacks[1];
  if (typeof consent !== 'object') throw new Error('Missing consent callback.');
  consent.CONSENT_DATA_READY?.();
  assert.equal(ads.length, 0);
  listeners.get('load')?.();
  listeners.get('load')?.();
  consent.CONSENT_DATA_READY?.();
  assert.equal(ads.length, 1);
  assert.deepEqual(errors, []);
  stop();
});

test('privacy-only mode makes no manual ad request and exposes privacy choices', () => {
  const { callbacks, listeners, ads, fakeWindow, slot } = setup();
  let ready = false;
  startAdSense(slot, false, () => { ready = true; }, () => {});
  const api = callbacks[0];
  const consent = callbacks[1];
  if (typeof api !== 'object' || typeof consent !== 'object') throw new Error('Missing privacy callbacks.');
  listeners.get('load')?.();
  api.CONSENT_API_READY?.();
  consent.CONSENT_DATA_READY?.();
  assert.equal(ready, true);
  assert.equal(ads.length, 0);
  assert.throws(() => showAdPrivacyChoices());
  Object.assign(fakeWindow.googlefc, { showRevocationMessage: () => {} });
  showAdPrivacyChoices();
  assert.equal(typeof callbacks[2], 'function');
});
