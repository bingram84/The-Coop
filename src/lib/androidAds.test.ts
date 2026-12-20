import assert from 'node:assert/strict';
import test from 'node:test';
import { androidAdIds, interstitialDue, validLiveAppId } from './androidAds';

test('only enables Android ads with test IDs or complete live IDs', () => {
  const ids = { banner: 'ca-app-pub-123/1', interstitial: 'ca-app-pub-123/2', appOpen: 'ca-app-pub-123/3' };
  assert.equal(androidAdIds('web', 'test', ids), null);
  assert.equal(androidAdIds('android', 'off', ids), null);
  assert.equal(androidAdIds('android', 'live', { ...ids, appOpen: '' }), null);
  assert.deepEqual(androidAdIds('android', 'live', ids), ids);
  assert.match(androidAdIds('android', 'test', {})!.appOpen, /^ca-app-pub-3940256099942544\//);
});

test('live units must belong to the configured non-test Android AdMob app', () => {
  const ids = { banner: 'ca-app-pub-123/1', interstitial: 'ca-app-pub-123/2', appOpen: 'ca-app-pub-123/3' };
  assert.equal(validLiveAppId('ca-app-pub-123~456', ids), true);
  assert.equal(validLiveAppId('ca-app-pub-3940256099942544~3347511713', ids), false);
  assert.equal(validLiveAppId('ca-app-pub-456~789', ids), false);
  assert.equal(validLiveAppId('invalid', ids), false);
});

test('requires a ready ad, three screen changes, and a full three-minute gap', () => {
  assert.equal(interstitialDue(3, true, 0, 1000), true);
  assert.equal(interstitialDue(2, true, 0, 1000), false);
  assert.equal(interstitialDue(3, false, 0, 1000), false);
  assert.equal(interstitialDue(3, true, 1000, 180_999), false);
  assert.equal(interstitialDue(3, true, 1000, 181_000), true);
});
