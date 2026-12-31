export type BenefitStatus = 'listed' | 'upcoming' | 'ended' | 'confirm';

export interface BenefitOptionTiming {
  availability: 'dated' | 'confirm' | 'ended';
  eventDate?: string;
  eventEnd?: string;
  validFrom?: string;
  validThrough?: string;
}

export function benefitDay(now = new Date()): string {
  if (!Number.isFinite(now.getTime())) throw new RangeError('A valid benefit display date is required');
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const part = (name: string) => parts.find(value => value.type === name)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function validDay(day: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(`${day}T12:00:00Z`))
    && new Date(`${day}T12:00:00Z`).toISOString().slice(0, 10) === day;
}

function validInstant(value: string): boolean {
  const match = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(value);
  return Boolean(match && validDay(match[1]) && Number.isFinite(Date.parse(value)));
}

export function optionStatus(option: BenefitOptionTiming, now = new Date()): BenefitStatus {
  const day = benefitDay(now);
  if (option.availability === 'ended') return 'ended';
  if ([option.eventDate, option.validFrom, option.validThrough].some(value => value !== undefined && !validDay(value))
    || (option.eventEnd !== undefined && !validInstant(option.eventEnd))) return 'confirm';
  if ((option.validThrough && option.validThrough < day)
    || (option.eventEnd ? Date.parse(option.eventEnd) <= now.getTime() : option.eventDate && option.eventDate < day)) return 'ended';
  if (option.validFrom && option.validFrom > day) return 'upcoming';
  return option.availability === 'confirm' ? 'confirm' : 'listed';
}

export function recordStatus(record: { options: readonly BenefitOptionTiming[] }, now = new Date()): BenefitStatus {
  benefitDay(now);
  const statuses = record.options.map(option => optionStatus(option, now));
  for (const state of ['listed', 'upcoming', 'confirm'] as const) if (statuses.includes(state)) return state;
  return statuses.length ? 'ended' : 'confirm';
}

export interface BenefitViewFilters { area?: string; period?: 'all' | 'current' | 'past' }

export function benefitOptionsForView<T extends BenefitOptionTiming & { city?: string }>(options: readonly T[], filters: BenefitViewFilters = {}, now = new Date()): T[] {
  benefitDay(now);
  return options.filter(option => {
    if (filters.area && filters.area !== 'all' && option.city !== filters.area) return false;
    if (!filters.period || filters.period === 'all') return true;
    const ended = optionStatus(option,now) === 'ended';
    return filters.period === 'past' ? ended : !ended;
  });
}

export function benefitSortDate(record: { publishedAt: string; options: readonly BenefitOptionTiming[] }, now = new Date()): string {
  const state = recordStatus(record,now);
  const options = state === 'ended' ? record.options : record.options.filter(option=>optionStatus(option,now) === state);
  const dates = options.map(option=>option.eventDate ?? option.validFrom ?? option.validThrough ?? record.publishedAt.slice(0,10)).sort();
  return (state === 'ended' ? dates.at(-1) : dates[0]) ?? record.publishedAt.slice(0,10);
}

export function primaryBenefitOption<T extends BenefitOptionTiming>(record: { publishedAt: string; options: readonly T[] }, now = new Date()): T | undefined {
  const state = recordStatus(record,now);
  const date = benefitSortDate(record,now);
  return record.options.find(option=>optionStatus(option,now)===state && (option.eventDate??option.validFrom??option.validThrough??record.publishedAt.slice(0,10))===date)
    ?? record.options.find(option=>optionStatus(option,now)===state) ?? record.options[0];
}

export function normalizeBenefitSearch(value: string): string {
  return value.normalize('NFKC').replace(/ي/g, 'ی').replace(/ك/g, 'ک')
    .replace(/[\u200c\u200d]/g, ' ').toLocaleLowerCase().replace(/\s+/g, ' ').trim()
    .replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) - (digit >= '۰' && digit <= '۹' ? 0x6f0 : 0x660)));
}

export function matchesBenefitSearch(text: string, query: string): boolean {
  const value = normalizeBenefitSearch(text);
  return normalizeBenefitSearch(query).split(' ').filter(Boolean).every(word => value.includes(word));
}
