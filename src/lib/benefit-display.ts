import type { Locale } from '../config/site';
import type { BenefitRecord } from './benefits';
import { formatNumber } from '../i18n/ui';

export const benefitCategoryLabels: Record<BenefitRecord['category'], string> = {
  experiences: 'Experiences', music: 'Music and celebrations', 'arts-film': 'Film, theatre and workshops', networking: 'Community and networking',
};
export const benefitCityLabels = { irvine: 'Irvine', 'orange-county': 'Rest of Orange County', 'los-angeles': 'Los Angeles area', 'san-diego': 'San Diego area' };
export const benefitStatusLabels = { listed: '', upcoming: 'Not started yet', ended: 'Offer ended', confirm: 'Check availability' };

export function benefitMoney(amount: number, locale: Locale): string {
  const value = formatNumber(locale, amount, { minimumFractionDigits: amount % 1 ? 2 : 0, maximumFractionDigits: 2, useGrouping: true });
  return locale === 'fa' ? `${value} دلار` : `$${value}`;
}
