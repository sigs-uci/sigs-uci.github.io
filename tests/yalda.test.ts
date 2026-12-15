import test from 'node:test';
import assert from 'node:assert/strict';
import { events } from '../src/data';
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
  assert.match(translation.summary, /یکشنبه ۲۰ دسامبر/);
  assert.equal(event.registration, 'open');
  assert.ok(event.registrationUrl);
  assert.equal(registrationAction(event).href, event.registrationUrl);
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
