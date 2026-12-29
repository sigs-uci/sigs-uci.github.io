import test from 'node:test';
import assert from 'node:assert/strict';
import { events, media } from '../src/data';
import { mediaCollections, collectionItems } from '../src/lib/media';
import { formatDate, registrationAction } from '../src/lib/events';
import { calendarDownload } from '../src/lib/calendar';
import { eventMetadata } from '../src/lib/metadata';
import { reviewedTranslation } from '../src/lib/publication';

test('Yalda 2026 keeps its Sunday Pacific schedule across metadata, translations and calendar', () => {
  const event = events.find(record => record.id === 'yalda-2026')!;
  assert.equal(event.date.value, '2026-12-20');
  assert.equal(event.timeZone, 'America/Los_Angeles');
  assert.equal(event.startInstant, '2026-12-20T19:00:00-08:00');
  assert.equal(event.endInstant, '2026-12-20T23:00:00-08:00');
  assert.equal(new Intl.DateTimeFormat('en-US', { timeZone: event.timeZone!, weekday: 'long' })
    .format(new Date(event.startInstant!)), 'Sunday');
  assert.equal(formatDate(event, 'en'), 'December 20, 2026');
  assert.match(formatDate(event, 'fa'), /۲۰/);
  const translation = reviewedTranslation(event.id)!;
  assert.ok(translation);
  assert.match(translation.summary, /۲۰ دسامبر ۲۰۲۶/);
  assert.equal(event.eventState, 'completed');
  assert.equal(event.registration, 'closed');
  assert.ok(event.registrationUrl);
  assert.equal(registrationAction(event).href, null);
  assert.equal(event.calendarSequence, 2);
  assert.equal(event.heroImage, 'yalda-2026-group-01');
  assert.ok(event.gallery.includes('yalda-2026-recap'));
  assert.ok(event.gallery.includes('yalda-night-2026-poster'));
  for (const locale of ['en', 'fa'] as const) {
    const metadata = eventMetadata(locale === 'fa' ? { ...event, title: translation.title, summary: translation.summary } : event, locale)!;
    assert.equal(metadata.startDate, event.startInstant);
    assert.equal(metadata.endDate, event.endInstant);
    assert.deepEqual(metadata.location, { '@type': 'Place', name: event.venue });
  }
  const calendar = calendarDownload(event)!;
  assert.match(calendar, /DTSTART:20261221T030000Z/);
  assert.match(calendar, /DTEND:20261221T070000Z/);
});

test('Yalda 2026 retains the poster and includes the complete photo and video album', () => {
  const album = mediaCollections.find(record => record.id === 'yalda-2026')!;
  assert.ok(album);
  const items = collectionItems(album);
  assert.equal(items.length, 19);
  assert.equal(items.filter(item => item.kind === 'photo').length, 7);
  const videos = items.filter(item => item.kind === 'video');
  assert.equal(videos.length, 12);
  assert.equal(items[0].id, 'yalda-2026-recap');
  assert.equal(album.coverId, 'yalda-2026-group-01');
  assert.ok(items.every(item => item.eventId === 'yalda-2026' && item.rights === 'approved'));
  assert.ok(videos.every(item => item.audioContent !== 'silent' && item.captions?.en && item.captions?.fa));
  assert.ok(media.some(item => item.id === 'yalda-night-2026-poster'));
});
