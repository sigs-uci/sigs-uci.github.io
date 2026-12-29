import test from 'node:test';
import assert from 'node:assert/strict';
import { events } from '../src/data';
import { archiveYears, archiveDescription } from '../src/lib/archive';
import { eventFixture } from './fixtures/events';

test('year archives retain each canonical historical record exactly once', () => {
  const years = archiveYears();
  const listed = years.flatMap(year => year.records.map(record => record.id));
  assert.deepEqual([...listed].sort(), events.filter(event => event.archiveLabel).map(event => event.id).sort());
  assert.equal(new Set(listed).size, listed.length);
  assert.ok(years.find(year => year.year === '2019')?.records.some(record=>record.id==='career-panel-2019'));
  assert.deepEqual(years.find(year => year.year === '2026')?.records.map(record => record.id).sort(),
    ['candlelight-vigil-2026-01-21', 'community-discussion-2026-02-03', 'gol-ya-pooch-2026', 'isc-trails-of-lights-2026',
      'solidarity-2026-02-02', 'solidarity-2026-02-10', 'spring-gathering-2026', 'world-cup-iran-egypt-2026', 'yalda-2026'].sort());
  assert.equal(years.find(year=>year.year==='2020')?.records.find(record=>record.id==='nowruz-2020')?.eventState,'cancelled');
  assert.equal(years.flatMap(year => year.records).filter(event => event.archiveLabel === 'Archived announcement').length, events.filter(event=>event.archiveLabel==='Archived announcement').length);
});

test('archive descriptions localize changing counts without a new dictionary entry', () => {
  assert.match(archiveDescription('2022', 1), /1 SIGS event listing from 2022/);
  assert.match(archiveDescription('2022', 101), /101 SIGS event listings from 2022/);
  const description = archiveDescription('2022', 101, 'fa');
  assert.match(description, /۱۰۱/);
  assert.match(description, /۲۰۲۲/);
  assert.doesNotMatch(description, /Browse|historical|101|2022/);
});

test('archive grouping preserves partial years while omitting unpublished or future fixtures', () => {
  const partial = eventFixture({ id: 'test-partial-date', slug: 'test-partial-date',
    date: { value: null, precision: 'year_context', contextYear: 2012 }, startInstant: null, endInstant: null });
  const draft = eventFixture({ id: 'test-draft', publication: 'draft' });
  const future = eventFixture({ id: 'test-future', archiveLabel: null });
  const synthetic = { ...eventFixture({ id: 'test-synthetic' }), synthetic: true };
  const records = archiveYears([partial, draft, future, synthetic]);
  assert.deepEqual(records.map(year => year.year), ['2012']);
  assert.deepEqual(records[0].records.map(event => event.id), ['test-partial-date']);
});
