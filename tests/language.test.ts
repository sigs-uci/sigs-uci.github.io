import test from 'node:test';
import assert from 'node:assert/strict';
import { languageSwitchHref } from '../src/lib/language';

test('switching the event archive language retains filters and calendar state', () => {
  const current = new URL('https://sigs-uci.github.io/en/events/archive/?period=all&year=2019&category=culture&q=Yalda&view=calendar&month=2019-12&extra=unused#event-results');
  const target = new URL(languageSwitchHref('/fa/events/archive/', current));
  assert.equal(target.pathname, '/fa/events/archive/');
  assert.equal(target.hash, '#event-results');
  for (const key of ['period', 'year', 'category', 'q', 'view', 'month']) assert.equal(target.searchParams.get(key), current.searchParams.get(key));
  assert.equal(target.searchParams.has('extra'), false);
});

test('search terms and shared deep links survive a language change', () => {
  assert.equal(new URL(languageSwitchHref('/en/search/', new URL('https://sigs-uci.github.io/fa/search/?q=یلدا'))).searchParams.get('q'), 'یلدا');
  assert.equal(languageSwitchHref('/fa/resources/new-students/', new URL('https://sigs-uci.github.io/en/resources/new-students/#arriving')), 'https://sigs-uci.github.io/fa/resources/new-students/#arriving');
});

test('a fallback page does not inherit an unrelated query or anchor', () => {
  assert.equal(languageSwitchHref('/fa/', new URL('https://sigs-uci.github.io/en/community/stories/example/?q=example#memory')), 'https://sigs-uci.github.io/fa/');
  assert.equal(languageSwitchHref('/fa/contact/', new URL('https://sigs-uci.github.io/en/contact/?extra=unused')), 'https://sigs-uci.github.io/fa/contact/');
});

test('album search keeps its query and album jump when switching language', () => {
  const url = new URL(languageSwitchHref('/fa/community/memories/', new URL('https://sigs-uci.github.io/en/community/memories/?q=yalda&extra=unused#photo-collections')));
  assert.equal(url.searchParams.get('q'), 'yalda');
  assert.equal(url.searchParams.has('extra'), false);
  assert.equal(url.hash, '#photo-collections');
});

test('benefit searches keep their category, area, period and section in both languages', () => {
  const current = new URL('https://sigs-uci.github.io/en/community/benefits/?q=KM20&category=music&area=los-angeles&period=current&extra=unused#current-offers');
  const target = new URL(languageSwitchHref('/fa/community/benefits/',current));
  assert.equal(target.pathname,'/fa/community/benefits/');
  assert.equal(target.hash,'#current-offers');
  for (const key of ['q','category','area','period']) assert.equal(target.searchParams.get(key),current.searchParams.get(key));
  assert.equal(target.searchParams.has('extra'),false);
});
