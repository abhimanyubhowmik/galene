/**
 * Pure helpers for the spending pies (Budget page, Home "Needs & wants"):
 * turning per-category totals into slices, folding small ones into "Other",
 * fallback colors, and slice geometry.
 */

export interface SpendingSlice {
	/** Category id as a string, "none" for uncategorized, "other" for the fold. */
	key: string;
	name: string;
	/** CSS color; categories without their own color get a fallback. */
	color: string;
	cents: number;
	/** That slice's transactions for the same period; null for "Other". */
	href: string | null;
	/** "Other" only: the slices folded into it, listed under it in the table. */
	children?: SpendingSlice[];
}

/** A pie reads at a glance with up to six slices; the rest fold into "Other". */
export const MAX_SLICES = 6;

/**
 * Validated categorical palette (data-viz reference order) for categories the
 * user hasn't given a color. Assigned by category id, so a category keeps its
 * color from month to month.
 */
export const FALLBACK_COLORS = [
	'#2a78d6',
	'#eb6834',
	'#1baf7a',
	'#eda100',
	'#e87ba4',
	'#008300',
	'#6250d6',
	'#e34948'
];

export const UNCATEGORIZED_COLOR = 'var(--color-muted-foreground)';
/** Unspent income when there's no Savings category: the palette's aqua. */
export const SAVED_COLOR = '#1baf7a';
export const OTHER_COLOR = 'color-mix(in oklab, var(--color-muted-foreground) 45%, var(--color-surface))';

/** Fallback color per uncolored category id, stable across months. */
export function fallbackColors(categories: { id: number; color: string | null }[]): Map<number, string> {
	const ids = categories
		.filter((c) => !c.color)
		.map((c) => c.id)
		.sort((a, b) => a - b);
	return new Map(ids.map((id, i) => [id, FALLBACK_COLORS[i % FALLBACK_COLORS.length]]));
}

/** Largest first; past MAX_SLICES, the smallest fold into one "Other" slice. */
export function foldSlices(slices: SpendingSlice[], max = MAX_SLICES): SpendingSlice[] {
	const sorted = slices.filter((s) => s.cents > 0).sort((a, b) => b.cents - a.cents);
	if (sorted.length <= max) return sorted;
	const kept = sorted.slice(0, max - 1);
	const rest = sorted.slice(max - 1);
	return [
		...kept,
		{
			key: 'other',
			name: `Other (${rest.length})`,
			color: OTHER_COLOR,
			cents: rest.reduce((s, x) => s + x.cents, 0),
			href: null,
			children: rest
		}
	];
}

/** One row of spendingByCategory / incomeShares (server). */
export interface SpendingRow {
	categoryId: number | null;
	name: string;
	color: string | null;
	cents: number;
	/** incomeShares only: unspent income with no Savings category to add it to. */
	saved?: boolean;
}

/**
 * Slices for a pie, folded to MAX_SLICES. Each links to its transactions in
 * [from, to] (both inclusive; null = all time). Uncolored categories get a
 * fallback color from `categories` (all of the user's, for stable colors).
 */
export function toSlices(
	rows: SpendingRow[],
	categories: { id: number; color: string | null }[],
	from: string | null,
	to: string | null
): SpendingSlice[] {
	const fallback = fallbackColors(categories);
	const range = [from ? `date_from=${from}` : '', to ? `date_to=${to}` : ''].filter(Boolean).join('&');
	const link = (filter: string) => `/transactions?${[filter, range].filter(Boolean).join('&')}`;
	return foldSlices(
		rows.map((r) =>
			r.saved
				? { key: 'saved', name: r.name, color: SAVED_COLOR, cents: r.cents, href: null }
				: {
						key: r.categoryId == null ? 'none' : String(r.categoryId),
						name: r.name,
						color:
							r.categoryId == null
								? UNCATEGORIZED_COLOR
								: (r.color ?? fallback.get(r.categoryId) ?? UNCATEGORIZED_COLOR),
						cents: r.cents,
						href: r.categoryId == null ? link('empty=category') : link(`category=${r.categoryId}`)
					}
		)
	);
}

export interface PieArc {
	slice: SpendingSlice;
	/** SVG path for the wedge. */
	d: string;
	/** Share of the total, 0–100. */
	pct: number;
}

/**
 * Wedges clockwise from 12 o'clock. A single slice is a full circle (an arc
 * whose ends meet draws nothing, so it is drawn as two half arcs).
 */
export function pieArcs(slices: SpendingSlice[], cx: number, cy: number, r: number): PieArc[] {
	const total = slices.reduce((s, x) => s + x.cents, 0);
	if (total <= 0) return [];
	const point = (a: number) => `${round(cx + r * Math.sin(a))} ${round(cy - r * Math.cos(a))}`;
	let angle = 0;
	return slices.map((slice) => {
		const share = slice.cents / total;
		const start = angle;
		angle += share * 2 * Math.PI;
		const d =
			share >= 1
				? `M ${point(0)} A ${r} ${r} 0 1 1 ${point(Math.PI)} A ${r} ${r} 0 1 1 ${point(0)} Z`
				: `M ${cx} ${cy} L ${point(start)} A ${r} ${r} 0 ${share > 0.5 ? 1 : 0} 1 ${point(angle)} Z`;
		return { slice, d, pct: share * 100 };
	});
}

/** "46.1%"; below 0.1% shows "<0.1%" so a sliver never reads as zero. */
export function formatPct(pct: number): string {
	if (pct > 0 && pct < 0.1) return '<0.1%';
	return `${pct.toFixed(1)}%`;
}

function round(n: number): number {
	return Math.round(n * 100) / 100;
}
