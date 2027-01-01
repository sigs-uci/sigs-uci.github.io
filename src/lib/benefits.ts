import { readFileSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import { z } from 'zod';
import benefitData from '../data/benefits.json';
import { href, site, type Locale } from '../config/site';
import { organizationMetadata } from './metadata';
import { benefitDay, benefitOptionsForView, matchesBenefitSearch, recordStatus, type BenefitStatus } from './benefit-state';

export { benefitDay, optionStatus, recordStatus, benefitOptionsForView, normalizeBenefitSearch, matchesBenefitSearch } from './benefit-state';
export type { BenefitStatus, BenefitOptionTiming, BenefitViewFilters } from './benefit-state';

export interface BenefitText { en: string; fa: string }
export interface BenefitOption {
  id: string;
  title: BenefitText;
  summary: BenefitText;
  venue: BenefitText;
  address?: string;
  city: 'irvine' | 'orange-county' | 'los-angeles' | 'san-diego';
  audience: BenefitText;
  eventDate?: string;
  eventThrough?: string;
  eventDates?: string[];
  time?: BenefitText;
  eventEnd?: string;
  validFrom?: string;
  validThrough?: string;
  weekdays?: number[];
  code?: string;
  discount?: { kind: 'percent' | 'amount'; value: number };
  price?: { regular?: number; discounted: number; maximum?: number; minimumTotal?: number; unit?: BenefitText; fees: 'included' | 'extra' | 'not-specified' };
  bookingUrl?: string;
  bookingLabel?: BenefitText;
  redemption: BenefitText[];
  terms: BenefitText[];
  availability: 'dated' | 'ongoing' | 'confirm' | 'ended';
}
export interface BenefitRecord {
  id: string;
  publication: 'published' | 'draft';
  category: 'experiences' | 'music' | 'arts-film' | 'networking';
  title: BenefitText;
  provider: BenefitText;
  summary: BenefitText;
  publishedAt?: string;
  checkedOn: string;
  sourceKind?: 'telegram' | 'sigs' | 'provider';
  sourceUrl?: string;
  poster?: { src: string; thumbnail: string; width: number; height: number; alt: BenefitText; caption: BenefitText };
  details: BenefitText[];
  terms: BenefitText[];
  options: BenefitOption[];
  links?: { label: BenefitText; url: string }[];
}

const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const plainText = z.string().refine(value => Boolean(value.trim()), 'Text must not be blank');
const nameTextSchema = z.object({ en: plainText, fa: plainText }).strict();
const textSchema = z.object({ en: plainText, fa: plainText.refine(value => /[\u0621-\u063a\u0641-\u064a\u067e\u0686\u0698\u06a9\u06af\u06cc]/u.test(value), 'Persian text is required') }).strict();
const daySchema = z.string().refine(validBenefitDay, 'Use a real date in YYYY-MM-DD form');
const instantSchema = z.string().refine(validBenefitInstant, 'Use a real date and time with an explicit time zone');
const httpsSchema = z.string().refine(value => isSafeBenefitUrl(value), 'Use a public HTTPS URL without credentials');
const textsSchema = z.array(textSchema);
const optionSchema = z.object({
  id: z.string().regex(slug), title: textSchema, summary: textSchema, venue: nameTextSchema,
  address: plainText.optional(), city: z.enum(['irvine', 'orange-county', 'los-angeles', 'san-diego']), audience: textSchema,
  eventDate: daySchema.optional(), eventThrough: daySchema.optional(), eventDates: z.array(daySchema).min(2).refine(days=>new Set(days).size===days.length && days.every((day,index)=>index===0 || days[index-1]<day),'Event dates must be distinct and in date order').optional(), time: textSchema.optional(), eventEnd: instantSchema.optional(),
  validFrom: daySchema.optional(), validThrough: daySchema.optional(),
  weekdays: z.array(z.number().int().min(1).max(7)).min(1).refine(days => new Set(days).size === days.length, 'Weekdays must be distinct').optional(),
  code: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/, 'Use the public code with its original case').optional(),
  discount: z.object({ kind: z.enum(['percent', 'amount']), value: z.number().positive() }).strict()
    .refine(discount => discount.kind !== 'percent' || discount.value <= 100, 'A percentage cannot exceed 100').optional(),
  price: z.object({ regular: z.number().nonnegative().optional(), discounted: z.number().nonnegative(), maximum: z.number().nonnegative().optional(), minimumTotal: z.number().nonnegative().optional(), unit: textSchema.optional(), fees: z.enum(['included', 'extra', 'not-specified']) }).strict()
    .refine(price => price.regular === undefined || price.discounted <= price.regular, 'The discounted price cannot exceed the regular price')
    .refine(price => price.maximum === undefined || price.maximum >= price.discounted, 'The price range cannot end below its starting price').optional(),
  bookingUrl: httpsSchema.optional(), bookingLabel: textSchema.optional(), redemption: textsSchema.min(1), terms: textsSchema,
  availability: z.enum(['dated', 'ongoing', 'confirm', 'ended']),
}).strict().superRefine((option, context) => {
  if (option.validFrom && option.validThrough && option.validFrom > option.validThrough) context.addIssue({ code: 'custom', path: ['validThrough'], message: 'The end date cannot precede the start date' });
  if (option.eventEnd && !option.eventDate) context.addIssue({ code: 'custom', path: ['eventEnd'], message: 'An exact end time needs an event date' });
  if (option.eventEnd && validBenefitInstant(option.eventEnd) && option.eventDate && benefitDay(new Date(option.eventEnd)) < option.eventDate) context.addIssue({ code: 'custom', path: ['eventEnd'], message: 'The end time cannot precede the event date' });
  if (option.eventThrough && (!option.eventDate || option.eventThrough < option.eventDate)) context.addIssue({ code: 'custom', path: ['eventThrough'], message: 'A performance range needs a start date and cannot end before it' });
  if (option.eventDates && (option.eventDate || option.eventThrough || option.eventEnd)) context.addIssue({ code: 'custom', path: ['eventDates'], message: 'Use separate performance dates or a single date/range' });
  if (option.availability === 'dated' && !option.eventDate && !option.eventDates?.length && !option.validFrom && !option.validThrough && !option.weekdays?.length) context.addIssue({ code: 'custom', path: ['availability'], message: 'A dated offer needs a published date or recurring weekdays' });
});
const recordSchema = z.object({
  id: z.string().regex(slug), publication: z.enum(['published', 'draft']), category: z.enum(['experiences', 'music', 'arts-film', 'networking']),
  title: textSchema, provider: nameTextSchema, summary: textSchema, publishedAt: instantSchema.optional(), checkedOn: daySchema,
  sourceKind: z.enum(['telegram','sigs','provider']).optional(), sourceUrl: httpsSchema.optional(),
  poster: z.object({
    src: z.string().regex(/^\/media\/benefits\/[a-z0-9]+(?:-[a-z0-9]+)*-poster\.jpg$/),
    thumbnail: z.string().regex(/^\/media\/benefits\/[a-z0-9]+(?:-[a-z0-9]+)*-small\.webp$/),
    width: z.number().int().positive().max(30000), height: z.number().int().positive().max(30000), alt: textSchema, caption: textSchema,
  }).strict().optional(),
  details: textsSchema.min(1), terms: textsSchema, options: z.array(optionSchema).min(1),
  links: z.array(z.object({ label: nameTextSchema, url: z.string().refine(value => isSafeBenefitUrl(value, true), 'Use a public HTTPS or contact link') }).strict()).optional(),
}).strict().superRefine((record,context)=>{
  if(!record.sourceKind || record.sourceKind==='telegram'){
    if(!record.sourceUrl || !/^https:\/\/t\.me\/sigs_ucirvine\/[1-9]\d*$/.test(record.sourceUrl))context.addIssue({code:'custom',path:['sourceUrl'],message:'A Telegram announcement needs its public post URL'});
    if(!record.publishedAt)context.addIssue({code:'custom',path:['publishedAt'],message:'A Telegram announcement needs its actual publication time'});
  }
  if(record.sourceKind==='provider' && !record.sourceUrl)context.addIssue({code:'custom',path:['sourceUrl'],message:'Provider details need a public provider URL'});
});

export const benefits = benefitData as BenefitRecord[];
export const isPublicBenefit = (record: Pick<BenefitRecord, 'publication'>): boolean => record.publication === 'published';
export const publicBenefits = benefits.filter(isPublicBenefit);

export function validBenefitDay(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T12:00:00Z`))
    && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;
}

export function validBenefitInstant(value: string): boolean {
  const match = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(value);
  return Boolean(match && validBenefitDay(match[1]) && Number.isFinite(Date.parse(value)));
}

export function isSafeBenefitUrl(value: string, allowContact = false): boolean {
  if (value.trim() !== value || /[\u0000-\u0020\u007f\\]/u.test(value) || /%(?:0[0-9a-f]|1[0-9a-f]|7f)/i.test(value)) return false;
  try {
    const url = new URL(value);
    if (allowContact && url.protocol === 'mailto:') return !url.search && !url.hash && /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,}$/.test(url.pathname);
    if (allowContact && url.protocol === 'tel:') return !url.search && !url.hash && /^\+[1-9]\d{7,14}$/.test(url.pathname);
    if (url.protocol !== 'https:' || url.username || url.password || !url.hostname.includes('.')) return false;
    const host = url.hostname.toLowerCase();
    if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') || /^\d+(?:\.\d+){3}$/.test(host) || host.includes(':')) return false;
    if ([...url.searchParams.keys()].some(key => /^(?:token|access_?token|api_?key|authorization|password|secret|signature|x-amz-.+|awsaccesskeyid)$/i.test(key))) return false;
    if (host === 't.me' && (/^\/(?:\+|joinchat(?:\/|$)|c(?:\/|$))/.test(url.pathname))) return false;
    return true;
  } catch { return false; }
}

function imageSize(bytes: Buffer): [number, number] | undefined {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    const frames = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
    for (let offset = 2; offset + 3 < bytes.length;) {
      if (bytes[offset++] !== 0xff) return;
      while (bytes[offset] === 0xff) offset++;
      const marker = bytes[offset++];
      if (marker === 0xd9 || marker === 0xda || offset + 2 > bytes.length) return;
      const size = bytes.readUInt16BE(offset);
      if (size < 2 || offset + size > bytes.length) return;
      if (frames.has(marker) && size >= 7) return [bytes.readUInt16BE(offset + 5), bytes.readUInt16BE(offset + 3)];
      offset += size;
    }
  }
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') {
    for (let offset = 12; offset + 8 <= bytes.length;) {
      const kind = bytes.toString('ascii', offset, offset + 4);
      const size = bytes.readUInt32LE(offset + 4);
      const data = offset + 8;
      if (data + size > bytes.length) return;
      if (kind === 'VP8X' && size >= 10) return [bytes.readUIntLE(data + 4, 3) + 1, bytes.readUIntLE(data + 7, 3) + 1];
      if (kind === 'VP8 ' && size >= 10 && bytes.toString('hex', data + 3, data + 6) === '9d012a') return [bytes.readUInt16LE(data + 6) & 0x3fff, bytes.readUInt16LE(data + 8) & 0x3fff];
      if (kind === 'VP8L' && size >= 5 && bytes[data] === 0x2f) {
        const bits = bytes.readUInt32LE(data + 1);
        return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
      }
      offset = data + size + (size % 2);
    }
  }
}

function assetSize(src: string, root: string): [number, number] | undefined {
  try {
    const directory = realpathSync(root);
    const expected = resolve(directory, `.${src}`);
    const actual = realpathSync(expected);
    const child = relative(directory, actual);
    if (child.startsWith('..') || isAbsolute(child) || (process.platform === 'win32' ? expected.toLowerCase() !== actual.toLowerCase() : expected !== actual)) return;
    const info = statSync(actual);
    if (!info.isFile() || info.size <= 0 || info.size > 8 * 1024 * 1024) return;
    const bytes = readFileSync(actual);
    if (src.endsWith('.jpg') && !(bytes[0] === 0xff && bytes[1] === 0xd8)) return;
    if (src.endsWith('.webp') && !(bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP')) return;
    return imageSize(bytes);
  } catch { return; }
}

export interface BenefitValidationOptions { now?: Date; checkAssets?: boolean; publicDirectory?: string }
export function validateBenefits(records: unknown = benefits, options: BenefitValidationOptions = {}): string[] {
  const parsed = z.array(recordSchema).safeParse(records);
  if (!parsed.success) return parsed.error.issues.map(issue => `benefits.${issue.path.join('.')}: ${issue.message}`);
  const now = options.now ?? new Date();
  if (!Number.isFinite(now.getTime())) throw new RangeError('A valid benefit review date is required');
  const day = now.toISOString().slice(0, 10);
  const errors: string[] = [];
  const ids = new Set<string>();
  const sources = new Set<string>();
  const posters = new Set<string>();
  const directory = options.publicDirectory ?? resolve(process.cwd(), 'public');
  for (const record of parsed.data) {
    const issue = (message: string) => errors.push(`benefits.${record.id}: ${message}`);
    if (ids.has(record.id)) issue('The benefit ID must be unique');
    ids.add(record.id);
    if ((!record.sourceKind || record.sourceKind==='telegram') && record.sourceUrl) {
      if (sources.has(record.sourceUrl)) issue('Each announcement belongs to one benefit');
      sources.add(record.sourceUrl);
    }
    if (record.publishedAt && Date.parse(record.publishedAt) > now.getTime()) issue('The announcement cannot be in the future');
    if (record.checkedOn > day || (record.publishedAt && record.checkedOn < new Date(record.publishedAt).toISOString().slice(0, 10))) issue('The checked date must fall between the announcement and today');
    const optionIds = new Set<string>();
    for (const option of record.options) {
      if (optionIds.has(option.id)) issue('Option IDs must be distinct within a benefit');
      optionIds.add(option.id);
    }
    for (const src of record.poster ? [record.poster.src, record.poster.thumbnail] : []) {
      if (posters.has(src)) issue('Poster paths must be distinct');
      posters.add(src);
    }
    if (options.checkAssets !== false && record.poster) {
      const full = assetSize(record.poster.src, directory);
      const small = assetSize(record.poster.thumbnail, directory);
      if (!full || full[0] !== record.poster.width || full[1] !== record.poster.height) issue('The poster file must match its recorded dimensions');
      if (!small || small.some(value => !Number.isFinite(value) || value <= 0) || small[0] > record.poster.width || small[1] > record.poster.height) issue('The thumbnail must be a valid local image no larger than its poster');
    }
  }
  return errors;
}

export function benefitPath(record: Pick<BenefitRecord, 'id'> | string): string {
  const id = typeof record === 'string' ? record : record.id;
  if (!slug.test(id)) throw new RangeError('A safe benefit ID is required');
  return `community/benefits/${id}`;
}

export function benefitAtPath(path: string, records: readonly BenefitRecord[] = publicBenefits): BenefitRecord | undefined {
  return records.find(record => isPublicBenefit(record) && benefitPath(record) === path);
}

export interface BenefitFilters { query?: string; category?: string; city?: string; status?: BenefitStatus | 'all' }
export function benefitSearchText(record: BenefitRecord): string {
  const pairs = [record.title, record.provider, record.summary, ...record.details, ...record.terms,
    ...(record.links?.map(link => link.label) ?? []), ...record.options.flatMap(option => [option.title, option.summary, option.venue, option.audience, ...(option.time ? [option.time] : []), ...(option.bookingLabel ? [option.bookingLabel] : []), ...option.redemption, ...option.terms])];
  return [record.category, ...pairs.flatMap(pair => [pair.en, pair.fa]), ...record.options.flatMap(option => [option.city, option.address, option.eventDate, option.eventThrough, ...(option.eventDates??[]), option.validFrom, option.validThrough, option.code, option.discount?.value, option.price?.regular, option.price?.discounted, option.price?.maximum, option.price?.minimumTotal, option.price?.unit?.["en"], option.price?.unit?.["fa"]])].filter(value => value !== undefined).join(' ');
}

export function filterBenefits(records: readonly BenefitRecord[], filters: BenefitFilters = {}, now = new Date()): BenefitRecord[] {
  return records.filter(record => {
    if (!isPublicBenefit(record) || (filters.category && filters.category !== 'all' && record.category !== filters.category)) return false;
    const options = benefitOptionsForView(record.options, { area: filters.city }, now);
    return options.length > 0
      && (!filters.status || filters.status === 'all' || recordStatus({ options }, now) === filters.status)
      && matchesBenefitSearch(benefitSearchText(record), filters.query ?? '');
  });
}

export function benefitsDirectoryMetadata(locale: Locale, records: readonly BenefitRecord[] = publicBenefits, title = locale === 'fa' ? 'مزایای جامعهٔ SIGS' : 'SIGS Community Benefits'): Record<string, unknown> {
  const entries = records.filter(isPublicBenefit);
  return {
    '@context': 'https://schema.org', '@type': 'CollectionPage', '@id': `${site.origin}${href(locale, 'community/benefits')}#page`,
    url: `${site.origin}${href(locale, 'community/benefits')}`, name: title, inLanguage: locale,
    publisher: { '@id': organizationMetadata['@id'] },
    mainEntity: { '@type': 'ItemList', numberOfItems: entries.length, itemListElement: entries.map((record, index) => ({
      '@type': 'ListItem', position: index + 1, name: record.title[locale], url: `${site.origin}${href(locale, benefitPath(record))}`,
    })) },
  };
}

export function benefitMetadata(record: BenefitRecord, locale: Locale, directoryTitle = locale === 'fa' ? 'مزایای جامعهٔ SIGS' : 'SIGS Community Benefits'): Record<string, unknown> | null {
  if (!isPublicBenefit(record)) return null;
  const url = `${site.origin}${href(locale, benefitPath(record))}`;
  const directory = `${site.origin}${href(locale, 'community/benefits')}`;
  return { '@context': 'https://schema.org', '@graph': [{
    '@type': 'WebPage', '@id': `${url}#page`, url, name: record.title[locale], description: record.summary[locale], inLanguage: locale,
    ...(record.publishedAt?{datePublished:record.publishedAt}:{}), lastReviewed: record.checkedOn, publisher: { '@id': organizationMetadata['@id'] },
    ...(record.sourceUrl?{citation:record.sourceUrl}:{}), isPartOf: { '@type': 'CollectionPage', url: directory },
    ...(record.poster?{primaryImageOfPage: { '@type': 'ImageObject', url: `${site.origin}${record.poster.src}`, width: record.poster.width, height: record.poster.height, caption: record.poster.caption[locale] }}:{}),
    breadcrumb: { '@id': `${url}#breadcrumb` },
  }, {
    '@type': 'BreadcrumbList', '@id': `${url}#breadcrumb`, itemListElement: [
      { '@type': 'ListItem', position: 1, name: locale === 'fa' ? 'جمع ما' : 'Community', item: `${site.origin}${href(locale, 'community')}` },
      { '@type': 'ListItem', position: 2, name: directoryTitle, item: directory },
      { '@type': 'ListItem', position: 3, name: record.title[locale], item: url },
    ],
  }] };
}
