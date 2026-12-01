import { db } from './db';
import { normalizeMerchant } from '../merchantNormalize';

/**
 * Merchant logos: one image per brand, matched to merchants the way rules
 * are ("merchant contains" a pattern, both sides normalized). Images live in
 * the database and are served from /logos/[id], so a page never asks a third
 * party for a logo (which would tell it where you shop).
 */

export interface LogoIndexEntry {
	id: number;
	brand: string;
	patterns: string[];
}

/** Every logo's id and patterns, without the image bytes. */
export function getLogoIndex(userId: number): LogoIndexEntry[] {
	const rows = db()
		.query('SELECT id, brand, patterns FROM merchant_logos WHERE user_id = ? ORDER BY id')
		.all(userId) as { id: number; brand: string; patterns: string }[];
	return rows.map((r) => ({
		id: r.id,
		brand: r.brand,
		patterns: (JSON.parse(r.patterns) as string[]).map(normalizeMerchant).filter(Boolean)
	}));
}

/** The first logo whose pattern the merchant contains, or null. */
export function logoIdFor(index: LogoIndexEntry[], merchant: string | null | undefined): number | null {
	const m = normalizeMerchant(merchant);
	if (!m) return null;
	for (const logo of index) {
		if (logo.patterns.some((p) => m.includes(p))) return logo.id;
	}
	return null;
}

/** Adds `logo_id` to rows that have a merchant (transactions, widget items). */
export function withLogos<T extends { merchant?: string | null }>(
	userId: number,
	rows: T[]
): (T & { logo_id: number | null })[] {
	const index = getLogoIndex(userId);
	return rows.map((r) => ({ ...r, logo_id: logoIdFor(index, r.merchant) }));
}

export function getLogo(userId: number, id: number): { mime: string; data: Uint8Array; updated_at: string } | null {
	const row = db()
		.query('SELECT mime, data, updated_at FROM merchant_logos WHERE id = ? AND user_id = ?')
		.get(id, userId) as { mime: string; data: Uint8Array; updated_at: string } | undefined;
	return row ?? null;
}

/** Settings → Merchant logos: every logo, by brand name. */
export function listLogos(userId: number): { id: number; brand: string; patterns: string[]; updated_at: string }[] {
	const rows = db()
		.query('SELECT id, brand, patterns, updated_at FROM merchant_logos WHERE user_id = ? ORDER BY lower(brand)')
		.all(userId) as { id: number; brand: string; patterns: string; updated_at: string }[];
	return rows.map((r) => ({ ...r, patterns: JSON.parse(r.patterns) as string[] }));
}

/** Each distinct merchant (same normalization as rules), its most used spelling, and how many transactions. */
export function distinctMerchants(userId: number): { name: string; key: string; count: number }[] {
	const rows = db()
		.query("SELECT merchant FROM transactions WHERE user_id = ? AND TRIM(COALESCE(merchant, '')) <> ''")
		.all(userId) as { merchant: string }[];
	const groups = new Map<string, { count: number; spellings: Map<string, number> }>();
	for (const r of rows) {
		const key = normalizeMerchant(r.merchant);
		let g = groups.get(key);
		if (!g) groups.set(key, (g = { count: 0, spellings: new Map() }));
		g.count++;
		const s = r.merchant.trim().replace(/\s+/g, ' ');
		g.spellings.set(s, (g.spellings.get(s) ?? 0) + 1);
	}
	return [...groups]
		.map(([key, g]) => ({
			key,
			name: [...g.spellings].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0],
			count: g.count
		}))
		.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** Uploaded logos are PNGs the browser already scaled down; anything else is refused. */
export const MAX_LOGO_BYTES = 200_000;

/**
 * Patterns from a form field: one per line or comma-separated, normalized
 * like merchants. Each must be at least two characters so a stray letter
 * can't match half the list.
 */
export function parsePatterns(raw: string): string[] {
	const out = new Set<string>();
	for (const part of raw.split(/[\n,]/)) {
		const p = normalizeMerchant(part);
		if (p.length >= 2) out.add(p);
	}
	return [...out].slice(0, 20);
}

export function isPng(bytes: Uint8Array): boolean {
	return bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
}

/**
 * Add or update a logo. Without `png` on an update, the image stays and only
 * the brand and patterns change. Throws on a duplicate brand or a bad image.
 */
export function saveLogo(
	userId: number,
	id: number | null,
	data: { brand: string; patterns: string[]; png: Uint8Array | null }
): number {
	if (data.png && (!isPng(data.png) || data.png.length > MAX_LOGO_BYTES)) throw new Error('The image must be a PNG under 200 KB.');
	const patterns = JSON.stringify(data.patterns);
	if (id != null) {
		const owned = db().query('SELECT id FROM merchant_logos WHERE id = ? AND user_id = ?').get(id, userId);
		if (!owned) throw new Error('Logo not found.');
		if (data.png) {
			db()
				.query(
					"UPDATE merchant_logos SET brand = ?, patterns = ?, mime = 'image/png', data = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?"
				)
				.run(data.brand, patterns, data.png, id, userId);
		} else {
			db()
				.query("UPDATE merchant_logos SET brand = ?, patterns = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?")
				.run(data.brand, patterns, id, userId);
		}
		return id;
	}
	if (!data.png) throw new Error('Choose an image for the new logo.');
	const result = db()
		.query("INSERT INTO merchant_logos (user_id, brand, patterns, mime, data) VALUES (?, ?, ?, 'image/png', ?)")
		.run(userId, data.brand, patterns, data.png);
	return Number(result.lastInsertRowid);
}

export function deleteLogo(userId: number, id: number): void {
	db().query('DELETE FROM merchant_logos WHERE id = ? AND user_id = ?').run(id, userId);
}
