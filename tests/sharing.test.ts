import test from 'node:test';
import assert from 'node:assert/strict';
import { events, media } from '../src/data';
import { eventShareImage } from '../src/lib/metadata';

test('the tournament website link uses its approved localized photograph for sharing', () => {
  const event = events.find(record => record.id === 'gol-ya-pooch-2026')!;
  const photograph = media.find(record => record.id === event.heroImage)!;
  for (const locale of ['en', 'fa'] as const) {
    assert.deepEqual(eventShareImage(event, locale, media), {
      src: photograph.src, alt: photograph.alt[locale], width: photograph.width, height: photograph.height,
    });
  }
});

test('sharing never exposes unpublished events or an unapproved image', () => {
  const event = events.find(record => record.id === 'gol-ya-pooch-2026')!;
  assert.equal(eventShareImage({ ...event, publication: 'draft' }, 'en', media), undefined);
  const withdrawn = structuredClone(media);
  withdrawn.find(record => record.id === event.heroImage)!.rights = 'pending';
  assert.equal(eventShareImage(event, 'en', withdrawn), undefined);
  assert.equal(eventShareImage({ ...event, heroImage: null }, 'en', media), undefined);
  assert.equal(eventShareImage(undefined, 'en', media), undefined);
});
