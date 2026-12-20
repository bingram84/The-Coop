import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Capacitor } from '@capacitor/core';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { getPreviewData } from '../lib/previewData';
import { TeamAndPlansView } from './TeamAndPlansView';

function renderTeamScreen(onRequestAccountDeletion?: () => Promise<void>) {
  const data = getPreviewData();
  return renderToStaticMarkup(createElement(TeamAndPlansView, {
    ...data,
    hutches: [],
    rabbits: [],
    litters: [],
    role: 'owner',
    members: [],
    joinRequests: [],
    canExport: false,
    onRenameFarm: async () => {},
    onRotateInvite: async () => {},
    onJoinByCode: async () => '',
    onApproveRequest: async () => {},
    onRejectRequest: async () => {},
    onToggleMemberStatus: async () => {},
    onRemoveMember: async () => {},
    onSelectPlan: async () => {},
    onVerifyItem: () => {},
    onDeleteItem: () => {},
    onRequestAccountDeletion,
  }));
}

test('team screen provides a support-based account deletion request', () => {
  const markup = renderTeamScreen();
  assert.match(markup, /href="https:\/\/qklabs\.us\/#contact"/);
  assert.match(markup, /href="https:\/\/qklabs\.us\/#contact" target="_blank"/);
  assert.match(markup, /Request account or data deletion/);
  assert.match(markup, /does not automatically delete your data/);
  assert.doesNotMatch(markup, /Delete my account/);
});

test('native deletion request navigates through Capacitor external URL handling', (t) => {
  t.mock.method(Capacitor, 'isNativePlatform', () => true);
  assert.match(renderTeamScreen(), /href="https:\/\/qklabs\.us\/#contact" target="_self"/);
});

test('enabled deletion explains the effect on shared farms and local data', () => {
  const markup = renderTeamScreen(async () => {});
  assert.match(markup, /Delete my account/);
  assert.match(markup, /deletes farms you own and their records for all members/);
  assert.match(markup, /Cached and unsynced data may remain on your devices/);
});
