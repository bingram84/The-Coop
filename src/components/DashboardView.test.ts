import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { getPreviewData } from '../lib/previewData';
import { DashboardView } from './DashboardView';

test('pending worker entries do not change dashboard production and flock totals', () => {
  const data = getPreviewData();
  const props = {
    ...data,
    role: 'owner' as const,
    selectedCoopId: 'all',
    notifStatus: 'default' as const,
    onEnablePush: () => {},
    onSeedSample: () => {},
    seeding: false,
    onNavigate: () => {},
    onVerifyItem: () => {},
    onDeleteItem: () => {},
    onQuickLogEggs: () => {},
  };
  const baseline = renderToStaticMarkup(createElement(DashboardView, props));
  const withPending = renderToStaticMarkup(createElement(DashboardView, {
    ...props,
    birds: [...data.birds, { ...data.birds[0], id: 'pending-bird', verificationStatus: 'pending' as const }],
    eggLogs: [...data.eggLogs, { ...data.eggLogs[0], id: 'pending-eggs', count: 999, verificationStatus: 'pending' as const }],
    meatLogs: [...data.meatLogs, { ...data.meatLogs[0], id: 'pending-meat', dressedWeightLbs: 999, verificationStatus: 'pending' as const }],
  }));
  for (const label of ['Eggs \\(7d\\)', 'Active Flock', 'Dressed Meat Logged']) {
    const pattern = new RegExp(`${label}<\\/p>\\s*<p[^>]*>([\\s\\S]*?)<\\/p>`);
    const baselineValue = baseline.match(pattern)?.[1];
    assert.ok(baselineValue, `Missing dashboard value for ${label}`);
    assert.equal(withPending.match(pattern)?.[1], baselineValue);
  }
  assert.match(withPending, /3 pending/);
});
