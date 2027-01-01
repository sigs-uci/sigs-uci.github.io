export type BenefitStatus = 'listed' | 'upcoming' | 'ended' | 'confirm';

export interface BenefitOptionTiming {
  availability: 'dated' | 'ongoing' | 'confirm' | 'ended';
  eventDate?: string;
  eventThrough?: string;
  eventDates?: readonly string[];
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

function validDateList(values: unknown): string[] | undefined {
  if (!Array.isArray(values) || values.length < 2
    || values.some(value => typeof value !== 'string' || !validDay(value))
    || values.some((value,index) => index > 0 && values[index-1] >= value)) return;
  return [...values];
}

export function benefitOptionDate(option: BenefitOptionTiming, now = new Date()): string | undefined {
  const day = benefitDay(now);
  if (option.eventDates !== undefined) {
    const dates = validDateList(option.eventDates);
    if (!dates || option.eventDate !== undefined || option.eventThrough !== undefined || option.eventEnd !== undefined) return;
    return dates.find(date => date >= day) ?? dates.at(-1);
  }
  if (!option.eventDate || !validDay(option.eventDate)
    || (option.eventThrough !== undefined && (!validDay(option.eventThrough) || option.eventThrough < option.eventDate))) return;
  return option.eventDate;
}

export function optionStatus(option: BenefitOptionTiming, now = new Date()): BenefitStatus {
  const day = benefitDay(now);
  if (option.availability === 'ended') return 'ended';
  const dates = option.eventDates !== undefined ? validDateList(option.eventDates) : undefined;
  if ([option.eventDate, option.eventThrough, option.validFrom, option.validThrough].some(value => value !== undefined && !validDay(value))
    || (option.eventEnd !== undefined && (!validInstant(option.eventEnd) || !option.eventDate || benefitDay(new Date(option.eventEnd)) < option.eventDate))
    || (option.eventThrough !== undefined && (!option.eventDate || option.eventThrough < option.eventDate))
    || (option.validFrom && option.validThrough && option.validFrom > option.validThrough)
    || (option.eventDates !== undefined && (!dates || option.eventDate !== undefined || option.eventThrough !== undefined || option.eventEnd !== undefined))) return 'confirm';
  const lastEventDay = dates?.at(-1) ?? option.eventThrough ?? option.eventDate;
  if ((option.validThrough && option.validThrough < day)
    || (option.eventEnd ? Date.parse(option.eventEnd) <= now.getTime() : lastEventDay && lastEventDay < day)) return 'ended';
  if (option.availability === 'confirm') return 'confirm';
  if (option.validFrom && option.validFrom > day) return 'upcoming';
  return 'listed';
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

interface BenefitSortRecord<T extends BenefitOptionTiming = BenefitOptionTiming> {
  publishedAt?: string;
  checkedOn?: string;
  options: readonly T[];
}

function recordSortFallback(record: BenefitSortRecord): string {
  const publishedDay = record.publishedAt?.slice(0,10);
  return publishedDay && validDay(publishedDay) ? publishedDay : record.checkedOn && validDay(record.checkedOn) ? record.checkedOn : '';
}

function optionSortDate(option: BenefitOptionTiming, fallback: string, now: Date): string {
  if (optionStatus(option,now) === 'ended' && option.eventThrough && validDay(option.eventThrough)) return option.eventThrough;
  return benefitOptionDate(option,now)
    ?? (option.validFrom && validDay(option.validFrom) ? option.validFrom : undefined)
    ?? (option.validThrough && validDay(option.validThrough) ? option.validThrough : undefined)
    ?? fallback;
}

export function benefitSortDate(record: BenefitSortRecord, now = new Date()): string {
  const state = recordStatus(record,now);
  const options = state === 'ended' ? record.options : record.options.filter(option=>optionStatus(option,now) === state);
  const fallback = recordSortFallback(record);
  const dates = options.map(option=>optionSortDate(option,fallback,now)).sort();
  return (state === 'ended' ? dates.at(-1) : dates[0]) ?? fallback;
}

export function primaryBenefitOption<T extends BenefitOptionTiming>(record: BenefitSortRecord<T>, now = new Date()): T | undefined {
  const state = recordStatus(record,now);
  const date = benefitSortDate(record,now);
  return record.options.find(option=>optionStatus(option,now)===state && optionSortDate(option,recordSortFallback(record),now)===date)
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
