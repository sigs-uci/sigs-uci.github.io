import assert from 'node:assert/strict';
import test from 'node:test';
import { basename, dirname, join, resolve } from 'node:path';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import {
  benefits, publicBenefits, validateBenefits, benefitAtPath, benefitPath, filterBenefits,
  isSafeBenefitUrl, validBenefitDay, validBenefitInstant, benefitMetadata, benefitsDirectoryMetadata,
  type BenefitRecord,
} from '../src/lib/benefits';
import { benefitDay, optionStatus, recordStatus, benefitOptionsForView, benefitSortDate, primaryBenefitOption, matchesBenefitSearch, normalizeBenefitSearch } from '../src/lib/benefit-state';
import { serializeMetadata } from '../src/lib/metadata';

const clock = new Date('2026-12-31T20:00:00Z');
const text = (en: string, fa = 'متن آزمایشی برای بررسی شرایط.') => ({ en, fa });
function fixture(): BenefitRecord {
  return {
    id: 'example-music', publication: 'published', category: 'music', title: text('Example piano lessons', 'کلاس پیانو'),
    provider: text('Example Music', 'Example Music'), summary: text('Example lesson terms.', 'شرایط کلاس پیانو.'),
    publishedAt: '2026-12-01T20:00:00Z', checkedOn: '2026-12-30', sourceUrl: 'https://t.me/sigs_ucirvine/1',
    poster: { src: '/media/benefits/example-music-poster.jpg', thumbnail: '/media/benefits/example-music-small.webp', width: 800, height: 600,
      alt: text('Example lesson poster.', 'پوستر کلاس پیانو.'), caption: text('Original announcement.', 'اطلاعیهٔ کلاس.') },
    details: [text('Student music lessons.', 'کلاس‌های پیانو برای دانشجویان.')], terms: [],
    options: [{ id: 'piano', title: text('Piano lessons', 'کلاس پیانو'), summary: text('20 percent off lessons.', '۲۰ درصد تخفیف کلاس.'),
      venue: text('Example Studio', 'Example Studio'), city: 'irvine', audience: text('Students.', 'دانشجویان.'),
      validFrom: '2026-12-01', validThrough: '2027-02-28', code: 'Case20', discount: { kind: 'percent', value: 20 },
      price: { regular: 100, discounted: 80, fees: 'extra' }, bookingUrl: 'https://example.com/lessons',
      redemption: [text('Use the published code when booking.', 'هنگام رزرو، کد اعلام‌شده را وارد کنید.')], terms: [], availability: 'dated' }],
  };
}
const validateFixture = (record: unknown) => validateBenefits([record], { now: clock, checkAssets: false });

test('the directory uses event dates for past offers and the next listed option for current offers', () => {
  const past = { publishedAt: '2026-12-01T12:00:00Z', options: [{ availability: 'dated' as const, eventDate: '2026-12-26' }, { availability: 'ended' as const }] };
  assert.equal(benefitSortDate(past,clock),'2026-12-26');
  const mixed = { publishedAt: '2026-12-01T12:00:00Z', options: [{ availability: 'confirm' as const,eventDate:'2026-12-31' },{ availability:'dated' as const,eventDate:'2027-02-12' }] };
  assert.equal(benefitSortDate(mixed,clock),'2027-02-12');
  const koocheh = benefits.find(record=>record.id==='hamid-saeidi-koocheh-melli-2027')!;
  assert.equal(primaryBenefitOption(koocheh,new Date('2027-01-01T20:00:00Z'))?.id,'los-angeles');
  assert.equal(primaryBenefitOption(koocheh,new Date('2027-01-17T20:00:00Z'))?.id,'orange-county');
  assert.equal(primaryBenefitOption(koocheh,new Date('2027-03-01T20:00:00Z'))?.id,'orange-county');
});

test('separate benefit deadlines and unknown discount amounts cannot be replaced by a shared event date', () => {
  const koocheh = benefits.find(record=>record.id==='hamid-saeidi-koocheh-melli-2027')!;
  const la = koocheh.options.find(option=>option.id==='los-angeles')!;
  const oc = koocheh.options.find(option=>option.id==='orange-county')!;
  assert.equal(la.validThrough,'2027-01-16');
  assert.equal(oc.validThrough,'2027-02-06');
  assert.equal(optionStatus(la,new Date('2027-01-17T20:00:00Z')),'ended');
  assert.equal(optionStatus(oc,new Date('2027-01-17T20:00:00Z')),'listed');
  const eastalgia = benefits.find(record=>record.id==='eastalgia-new-year-and-orange-county-2027')!;
  assert.equal(optionStatus(eastalgia.options.find(option=>option.id==='new-year-general')!,new Date('2027-01-02T20:00:00Z')),'ended');
  assert.equal(optionStatus(eastalgia.options.find(option=>option.id==='orange-county-early-bird')!,new Date('2027-01-02T20:00:00Z')),'listed');
  const sijal = benefits.find(record=>record.id==='sijal-heliyom-yalda-2026')!.options[0];
  assert.equal(sijal.code,'sigs20');
  assert.equal(sijal.discount,undefined);
});

test('area and period filters match the same option and preserve its other fields', () => {
  const options = [
    { id: 'past-la', city: 'los-angeles', availability: 'dated' as const, validThrough: '2026-12-30' },
    { id: 'current-oc', city: 'orange-county', availability: 'dated' as const, validThrough: '2027-02-28' },
    { id: 'confirm-la', city: 'los-angeles', availability: 'confirm' as const },
  ];
  const original = structuredClone(options);
  assert.deepEqual(benefitOptionsForView(options, { area: 'los-angeles', period: 'current' }, clock).map(option=>option.id), ['confirm-la']);
  assert.deepEqual(benefitOptionsForView(options, { area: 'los-angeles', period: 'past' }, clock).map(option=>option.id), ['past-la']);
  assert.deepEqual(benefitOptionsForView(options, { area: 'orange-county', period: 'current' }, clock).map(option=>option.id), ['current-oc']);
  assert.deepEqual(benefitOptionsForView(options, { area: 'orange-county', period: 'past' }, clock), []);
  assert.deepEqual(benefitOptionsForView(options, { area: 'irvine' }, clock), []);
  assert.deepEqual(benefitOptionsForView(options, { area: 'all', period: 'all' }, clock), options);
  assert.deepEqual(options, original);
});

test('a current offer in Orange County cannot revive an expired Los Angeles discount', () => {
  const cases = [
    { id: 'hamid-saeidi-koocheh-melli-2027', now: new Date('2027-01-17T20:00:00Z'), currentDate: '2027-02-20' },
    { id: 'eastalgia-new-year-and-orange-county-2027', now: new Date('2027-01-02T20:00:00Z'), currentDate: '2027-02-12' },
  ];
  for (const entry of cases) {
    const record = benefits.find(item=>item.id===entry.id)!;
    const la = benefitOptionsForView(record.options, { area: 'los-angeles', period: 'current' }, entry.now);
    const oc = benefitOptionsForView(record.options, { area: 'orange-county', period: 'current' }, entry.now);
    assert.deepEqual(la, []);
    assert.ok(oc.length > 0);
    assert.ok(oc.every(option=>option.city==='orange-county' && optionStatus(option,entry.now)==='listed'));
    assert.equal(benefitSortDate({publishedAt:record.publishedAt,options:oc},entry.now), entry.currentDate);
    assert.deepEqual(filterBenefits([record], { city: 'los-angeles', status: 'listed' }, entry.now), []);
    assert.deepEqual(filterBenefits([record], { city: 'orange-county', status: 'listed' }, entry.now), [record]);
    assert.deepEqual(filterBenefits([record], { city: 'los-angeles', status: 'ended' }, entry.now), [record]);
    assert.deepEqual(filterBenefits([record], { city: 'orange-county', status: 'ended' }, entry.now), []);
  }
});

test('published benefits use complete public records and valid local posters', () => {
  assert.ok(benefits.length > 0);
  assert.deepEqual(validateBenefits(), []);
  assert.deepEqual(publicBenefits, benefits.filter(record => record.publication === 'published'));
  for (const record of publicBenefits) {
    assert.equal(benefitAtPath(benefitPath(record))?.id, record.id);
    assert.ok(record.options.length > 0);
  }
});

test('draft benefits cannot enter routes, filters or metadata', () => {
  const record = { ...fixture(), publication: 'draft' as const };
  assert.equal(benefitAtPath(benefitPath(record), [record]), undefined);
  assert.deepEqual(filterBenefits([record]), []);
  assert.equal(benefitMetadata(record, 'en'), null);
  const metadata = benefitsDirectoryMetadata('en', [record]);
  assert.equal((metadata.mainEntity as { numberOfItems: number }).numberOfItems, 0);
  assert.throws(() => benefitPath('../private'), RangeError);
});

test('validation rejects private fields at every nested publication boundary without printing values', () => {
  const cases = [
    { ...fixture(), reviewNotes: 'PRIVATE_FIXTURE' },
    { ...fixture(), poster: { ...fixture().poster, sourceFile: 'PRIVATE_FIXTURE' } },
    { ...fixture(), options: [{ ...fixture().options[0], attendee: 'PRIVATE_FIXTURE' }] },
    { ...fixture(), details: [{ ...fixture().details[0], sourceText: 'PRIVATE_FIXTURE' }] },
  ];
  for (const record of cases) {
    const errors = validateFixture(record);
    assert.ok(errors.length > 0);
    assert.ok(errors.every(error => !error.includes('PRIVATE_FIXTURE')));
  }
  const record = fixture();
  record.title.fa = '';
  assert.ok(validateFixture(record).length > 0);
  record.title.fa = 'English copy';
  assert.ok(validateFixture(record).length > 0);
  assert.deepEqual(validateFixture(fixture()), []);
});

test('dates preserve real calendar days and time zones without rolling invalid values forward', () => {
  assert.equal(validBenefitDay('2028-02-29'), true);
  for (const day of ['2027-02-29', '2026-02-30', '2026-13-01', '2026-2-01']) assert.equal(validBenefitDay(day), false);
  assert.equal(validBenefitInstant('2026-12-31T23:30:00-08:00'), true);
  for (const value of ['2026-12-31T23:30:00', '2026-02-30T23:30:00Z', '2026-12-31T24:30:00Z']) assert.equal(validBenefitInstant(value), false);
  const record = fixture();
  record.options[0].validThrough = '2026-11-30';
  assert.ok(validateFixture(record).some(error => error.includes('end date')));
  record.options[0].validThrough = '2027-02-28';
  record.options[0].eventEnd = 'not-a-date';
  assert.doesNotThrow(() => validateFixture(record));
  assert.ok(validateFixture(record).length > 0);
  record.options[0].eventEnd = '2027-01-01T10:00:00Z';
  assert.ok(validateFixture(record).some(error => error.includes('event date')));
  delete record.options[0].eventEnd;
  record.checkedOn = '2027-01-01';
  assert.ok(validateFixture(record).some(error => error.includes('checked date')));
  record.checkedOn = '2026-11-30';
  assert.ok(validateFixture(record).some(error => error.includes('checked date')));
});

test('IDs, public announcement links, poster paths and discount terms remain distinct and valid', () => {
  const record = fixture();
  assert.ok(validateBenefits([record, record], { now: clock, checkAssets: false }).some(error => error.includes('unique')));
  record.options.push(structuredClone(record.options[0]));
  assert.ok(validateFixture(record).some(error => error.includes('Option IDs')));
  record.options.pop();
  record.poster.src = '/media/benefits/../example-poster.jpg';
  assert.ok(validateFixture(record).length > 0);
  record.poster.src = fixture().poster.src;
  record.sourceUrl = 'https://t.me/c/123/45';
  assert.ok(validateFixture(record).length > 0);
  record.sourceUrl = fixture().sourceUrl;
  record.options[0].discount!.value = 101;
  assert.ok(validateFixture(record).some(error => error.includes('percentage')));
  record.options[0].discount!.value = 20;
  record.options[0].price!.discounted = 110;
  assert.ok(validateFixture(record).some(error => error.includes('discounted price')));
  record.options[0].price!.discounted = 80;
  assert.equal(record.options[0].code, 'Case20');
  assert.deepEqual(validateFixture(record), []);
  for (const value of [Infinity, -Infinity, NaN]) {
    for (const field of ['regular', 'discounted'] as const) {
      const invalid = fixture();
      invalid.options[0].price![field] = value;
      assert.ok(validateFixture(invalid).length > 0);
    }
    const invalid = fixture();
    invalid.options[0].discount!.value = value;
    assert.ok(validateFixture(invalid).length > 0);
  }
});

test('public actions reject credentials, private invites, local hosts and unsafe schemes', () => {
  for (const value of ['javascript:alert(1)', 'http://example.com/', 'https://example:example@example.com/', 'https://localhost/',
    'https://127.0.0.1/', 'https://example.local/', 'https://t.me/+PRIVATE_FIXTURE', 'https://t.me/joinchat/PRIVATE_FIXTURE',
    'https://t.me/c/123/45', 'https://example.com/?token', 'mailto:example@example.com', ' https://example.com/']) {
    assert.equal(isSafeBenefitUrl(value), false);
  }
  assert.equal(isSafeBenefitUrl('https://example.com/tickets?ref=public'), true);
  assert.equal(isSafeBenefitUrl('mailto:example@example.com', true), true);
  assert.equal(isSafeBenefitUrl('mailto:example@example.com?bcc=example@example.com', true), false);
  assert.equal(isSafeBenefitUrl('mailto:example@example.com%0a', true), false);
});

test('poster validation checks actual file signatures and dimensions within the public directory', () => {
  const record = structuredClone(publicBenefits[0]);
  const directory = mkdtempSync(join(tmpdir(), 'sigs-benefits-'));
  try {
    for (const src of [record.poster.src, record.poster.thumbnail]) {
      const destination = join(directory, src.slice(1));
      mkdirSync(dirname(destination), { recursive: true });
      writeFileSync(destination, readFileSync(join('public', src.slice(1))));
    }
    const options = { publicDirectory: directory };
    assert.deepEqual(validateBenefits([record], options), []);
    record.poster.width++;
    assert.ok(validateBenefits([record], options).some(error => error.includes('recorded dimensions')));
    record.poster.width--;
    writeFileSync(join(directory, record.poster.thumbnail.slice(1)), Buffer.from('invalid image'));
    assert.ok(validateBenefits([record], options).some(error => error.includes('thumbnail')));
  } finally {
    const target = resolve(directory);
    assert.equal(dirname(target), resolve(tmpdir()));
    assert.match(basename(target), /^sigs-benefits-/);
    rmSync(target, { recursive: true, force: true });
  }
});

test('expiry uses the complete Pacific day in winter and summer', () => {
  const winter = { availability: 'dated' as const, validThrough: '2026-12-31' };
  assert.equal(benefitDay(new Date('2027-01-01T07:59:59Z')), '2026-12-31');
  assert.equal(optionStatus(winter, new Date('2027-01-01T07:59:59Z')), 'listed');
  assert.equal(optionStatus(winter, new Date('2027-01-01T08:00:00Z')), 'ended');
  const summer = { availability: 'dated' as const, validThrough: '2027-06-30' };
  assert.equal(optionStatus(summer, new Date('2027-07-01T06:59:59Z')), 'listed');
  assert.equal(optionStatus(summer, new Date('2027-07-01T07:00:00Z')), 'ended');
});

test('an exact cross-midnight end takes precedence over the event date', () => {
  const option = { availability: 'dated' as const, eventDate: '2026-12-31', eventEnd: '2027-01-01T10:00:00Z' };
  assert.equal(optionStatus(option, new Date('2027-01-01T09:59:59Z')), 'listed');
  assert.equal(optionStatus(option, new Date('2027-01-01T10:00:00Z')), 'ended');
  const dated = { availability: 'dated' as const, eventDate: '2026-12-31' };
  assert.equal(optionStatus(dated, new Date('2027-01-01T07:59:59Z')), 'listed');
  assert.equal(optionStatus(dated, new Date('2027-01-01T08:00:00Z')), 'ended');
});

test('withdrawn and uncertain options retain their meaning and aggregate without reviving past offers', () => {
  assert.equal(optionStatus({ availability: 'ended', validFrom: '2027-02-01' }, clock), 'ended');
  assert.equal(optionStatus({ availability: 'confirm' }, clock), 'confirm');
  assert.equal(optionStatus({ availability: 'confirm', validThrough: '2026-12-01' }, clock), 'ended');
  assert.equal(optionStatus({ availability: 'dated', validFrom: '2027-02-01' }, clock), 'upcoming');
  assert.equal(optionStatus({ availability: 'dated', eventDate: '2026-02-30' }, clock), 'confirm');
  assert.equal(optionStatus({ availability: 'dated', eventEnd: '2026-12-31T20:00:00' }, clock), 'confirm');
  assert.equal(recordStatus({ options: [{ availability: 'ended' }, { availability: 'confirm' }] }, clock), 'confirm');
  assert.equal(recordStatus({ options: [{ availability: 'confirm' }, { availability: 'dated', validFrom: '2027-02-01' }] }, clock), 'upcoming');
  assert.equal(recordStatus({ options: [{ availability: 'confirm' }, { availability: 'dated' }] }, clock), 'listed');
  assert.equal(recordStatus({ options: [{ availability: 'ended' }] }, clock), 'ended');
  assert.equal(recordStatus({ options: [] }, clock), 'confirm');
  assert.throws(() => optionStatus({ availability: 'confirm' }, new Date('invalid')), RangeError);
  assert.throws(() => recordStatus({ options: [] }, new Date('invalid')), RangeError);
});

test('benefit search normalizes Persian letters, spacing and digits across visible terms', () => {
  const record = fixture();
  assert.equal(normalizeBenefitSearch(' كلاس‌هاي ٢٠ ۲۰ '), 'کلاس های 20 20');
  assert.equal(matchesBenefitSearch('کلاس‌های پیانو ۲۰ درصد', 'كلاس‌هاي ٢٠'), true);
  assert.equal(matchesBenefitSearch('Piano in Irvine', 'IRVINE piano'), true);
  assert.equal(matchesBenefitSearch('Piano in Irvine', 'Irvine guitar'), false);
  assert.deepEqual(filterBenefits([record], { query: 'IRVINE piano' }, clock), [record]);
  assert.deepEqual(filterBenefits([record], { query: 'كلاس‌هاي ٢٠' }, clock), [record]);
  assert.deepEqual(filterBenefits([record], { query: 'case20' }, clock), [record]);
  assert.deepEqual(filterBenefits([record], { category: 'music', city: 'irvine', status: 'listed' }, clock), [record]);
  assert.deepEqual(filterBenefits([record], { city: 'los-angeles' }, clock), []);
  assert.deepEqual(filterBenefits([record], { category: 'networking' }, clock), []);
  assert.deepEqual(filterBenefits([record], { status: 'ended' }, clock), []);
  assert.equal(record.options[0].code, 'Case20');
});

test('metadata matches visible bilingual copy and omits invented commercial claims', () => {
  const record = Object.assign(fixture(), { privateNotes: 'PRIVATE_FIXTURE' });
  for (const locale of ['en', 'fa'] as const) {
    const metadata = benefitMetadata(record, locale, 'Directory title')!;
    const graph = metadata['@graph'] as Record<string, unknown>[];
    assert.equal(graph[0]['@type'], 'WebPage');
    assert.equal(graph[0].name, record.title[locale]);
    assert.equal(graph[0].description, record.summary[locale]);
    assert.equal(graph[0].citation, record.sourceUrl);
    assert.equal(graph[0].inLanguage, locale);
    assert.equal(graph[0].url, `https://sigs-uci.github.io/${locale}/${benefitPath(record)}/`);
    assert.equal(graph[1]['@type'], 'BreadcrumbList');
    const serialized = JSON.stringify(metadata);
    for (const field of ['PRIVATE_FIXTURE', 'price', 'availability', 'organizer', 'rating', 'Offer']) assert.equal(serialized.includes(field), false);
    const directory = benefitsDirectoryMetadata(locale, [record, { ...record, id: 'draft', publication: 'draft' }], 'Directory title');
    assert.equal(directory.name, 'Directory title');
    assert.equal((directory.mainEntity as { numberOfItems: number }).numberOfItems, 1);
  }
  record.title.en = '</script><p>Example</p>';
  const serialized = serializeMetadata(benefitMetadata(record, 'en'));
  assert.equal(serialized.includes('</script>'), false);
  assert.equal((JSON.parse(serialized)['@graph'][0] as { name: string }).name, record.title.en);
});
