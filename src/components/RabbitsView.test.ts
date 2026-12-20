import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { getPreviewData } from '../lib/previewData';
import { RabbitsView } from './RabbitsView';

test('guest preview shows example rabbit records without edit controls', () => {
  const { hutches, rabbits, litters } = getPreviewData();
  const noop = async () => {};
  const html = renderToStaticMarkup(createElement(RabbitsView, {
    hutches, rabbits, litters, role: 'owner', uid: 'preview_owner', isGuest: true,
    onSaveHutch: noop, onSaveRabbit: noop, onSaveLitter: noop,
    onDeleteHutch: noop, onDeleteRecord: noop, onVerify: noop,
  }));
  assert.match(html, /Garden Hutch/);
  assert.match(html, /Hazel/);
  assert.match(html, /5 babies/);
  assert.match(html, /Target slaughter date:/);
  assert.doesNotMatch(html, />Add (?:hutch|rabbit|litter)</);
});
