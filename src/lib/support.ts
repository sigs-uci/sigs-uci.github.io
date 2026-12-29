import { readFileSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import { organization, support } from '../data';
import { formatNumber, tr } from '../i18n/ui';
import { supporterLogoPath, supporterNameKey, validateSupporters } from '../data/schema';
import type { Locale, SupportDownload, SupporterRecord } from '../data/schema';

export type { SponsorshipTier, SupportContent, SupportDownload, SupporterRecord } from '../data/schema';
export { validateSupportContent, validateSupporters } from '../data/schema';
export const supportContent = support;
const publicDirectory = resolve(process.cwd(), 'public');

export function currentSupporters(records: readonly SupporterRecord[] = organization.currentSponsors, now = new Date()): SupporterRecord[] {
  if (!Number.isFinite(now.getTime())) throw new RangeError('A valid display date is required');
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const part = (type: string) => parts.find(value => value.type === type)?.value;
  const day = `${part('year')}-${part('month')}-${part('day')}`;
  const names = new Set<string>();
  return records.filter(record => {
    if (validateSupporters([record]).length || (record.displayFrom && record.displayFrom > day) || (record.displayUntil && record.displayUntil < day)) return false;
    const name = supporterNameKey(record.name);
    if (names.has(name)) return false;
    names.add(name);
    return true;
  });
}

export function formatContribution(amount: number, locale: Locale, minimum = false): string {
  const value = formatNumber(locale, amount, { useGrouping: true });
  return locale === 'fa' ? `${minimum ? `${tr(locale, 'From')} ` : ''}${value} ${tr(locale, 'dollars')}` : `$${value}${minimum ? '+' : ''}`;
}

function assetBytes(src: string, root: string, maximumBytes: number): Buffer | undefined {
  try {
    const directory = realpathSync(root);
    const path = resolve(directory, `.${src}`);
    const actual = realpathSync(path);
    const child = relative(directory, actual);
    const samePath = process.platform === 'win32' ? path.toLowerCase() === actual.toLowerCase() : path === actual;
    if (!samePath || child.startsWith('..') || isAbsolute(child)) return;
    const info = statSync(actual);
    if (!info.isFile() || info.size <= 0 || info.size > maximumBytes) return;
    return readFileSync(actual);
  } catch { return; }
}

function imageDimensions(bytes: Buffer): [number, number] | undefined {
  if (bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  if (bytes.length >= 20 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') {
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
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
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
  const svg = bytes.toString('utf8').match(/<svg\b([^>]+)>/i)?.[1];
  if (svg) {
    const viewBox = svg.match(/\bviewBox\s*=\s*["']([^"']+)["']/i)?.[1].trim().split(/[\s,]+/).map(Number);
    if (viewBox?.length === 4 && viewBox.every(Number.isFinite)) return [viewBox[2], viewBox[3]];
    const dimension = (name: string) => Number(svg.match(new RegExp(`\\b${name}\\s*=\\s*["']([\\d.]+)(?:px)?["']`, 'i'))?.[1]);
    const width = dimension('width'); const height = dimension('height');
    if (Number.isFinite(width) && Number.isFinite(height)) return [width, height];
  }
}

export function supporterLogo(record: SupporterRecord, root = publicDirectory): { src: string; width: number; height: number } | undefined {
  if (!record.logo || !supporterLogoPath(record.logo)) return;
  const bytes = assetBytes(record.logo, root, 8 * 1024 * 1024);
  if (!bytes) return;
  const dimensions = imageDimensions(bytes);
  if (!dimensions || dimensions.some(value => !Number.isFinite(value) || value <= 0 || value > 100000)) return;
  return { src: record.logo, width: Math.ceil(dimensions[0]), height: Math.ceil(dimensions[1]) };
}

export function supportDownload(document: SupportDownload | null, root = publicDirectory): SupportDownload | undefined {
  if (!document || !/^\/documents\/support\/[A-Za-z0-9_.-]+\.pdf$/.test(document.href)) return;
  const bytes = assetBytes(document.href, root, 25 * 1024 * 1024);
  if (!bytes || bytes.toString('ascii', 0, 5) !== '%PDF-') return;
  return { ...document, bytes: bytes.byteLength };
}
