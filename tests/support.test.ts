import assert from 'node:assert/strict';
import test from 'node:test';
import { supportContent, currentSupporters, validateSupportContent, supportDownload } from '../src/lib/support';
import { availableLocales } from '../src/lib/publication';
import { pages } from '../src/lib/routes';
import { mediaCollections, publicMedia } from '../src/lib/media';
import { formatNumber, tr } from '../src/i18n/ui';
import { languageSwitchHref } from '../src/lib/language';

test('support has one bilingual route and preserves each section on language changes', () => {
  assert.equal(pages.filter(page => page.path === 'support').length, 1);
  assert.deepEqual(availableLocales('support'), ['en', 'fa']);
  for (const section of ['ways-to-help', 'business', 'giving', 'funding', 'our-supporters', 'contact']) {
    assert.equal(languageSwitchHref('/fa/support/', new URL(`https://sigs-uci.github.io/en/support/#${section}`)), `https://sigs-uci.github.io/fa/support/#${section}`);
  }
});

test('support uses published album media and complete Persian content', () => {
  assert.deepEqual(validateSupportContent(supportContent), []);
  const album = mediaCollections.find(item => item.id === supportContent.media.collectionId);
  assert.ok(album);
  for (const id of [supportContent.media.heroId, ...supportContent.media.supportingIds, supportContent.media.recapId]) {
    assert.ok(album.mediaIds.includes(id));
    assert.ok(publicMedia.some(item => item.id === id && item.alt.en && item.alt.fa));
  }
  const checkTranslations = (value: unknown) => {
    if (typeof value === 'string' && /[A-Z]/.test(value) && !/^(?:https?:|\/)/.test(value)) assert.doesNotThrow(() => tr('fa', value));
    else if (Array.isArray(value)) value.forEach(checkTranslations);
    else if (value && typeof value === 'object') Object.entries(value).filter(([key]) => !['media'].includes(key)).forEach(([, child]) => checkTranslations(child));
  };
  checkTranslations(supportContent);
});

test('the contact-only fallback validates without optional terms, downloads or supporter records', () => {
  assert.deepEqual(currentSupporters([]), []);
  assert.equal(supportDownload(null), undefined);
  const fallback = {
    ...supportContent,
    business: { ...supportContent.business, tiers: [], sharedRecognition: [], download: null },
    giving: { ...supportContent.giving, routeParagraph: null, foundationUrl: null, foundationLabel: null, download: null },
    funding: { ...supportContent.funding, download: null },
  };
  assert.deepEqual(validateSupportContent(fallback), []);
});

test('grouped audience numbers do not change the existing year formatter or About navigation', () => {
  assert.equal(formatNumber('en', 2027), '2027');
  assert.equal(formatNumber('fa', 2027), '۲۰۲۷');
  assert.equal(tr('fa', 'About'), 'دربارهٔ ما');
  assert.ok(formatNumber('en', supportContent.audience.estimates[0].value, { useGrouping: true }).includes(','));
  assert.ok(tr('fa', supportContent.audience.approximateLabel).includes('{number}'));
});
