import { describe, expect, test } from 'bun:test';
import {
	FALLBACK_COLORS,
	UNCATEGORIZED_COLOR,
	fallbackColors,
	foldSlices,
	formatPct,
	pieArcs,
	toSlices,
	type SpendingSlice
} from './spendingPie';

const slice = (key: string, cents: number): SpendingSlice => ({ key, name: key, color: '#000', cents, href: null });

describe('foldSlices', () => {
	test('largest first, nothing folded at six or fewer', () => {
		const out = foldSlices([slice('a', 100), slice('b', 300), slice('c', 200)]);
		expect(out.map((s) => s.key)).toEqual(['b', 'c', 'a']);
	});

	test('past six, the smallest fold into one Other slice', () => {
		const out = foldSlices([10, 20, 30, 40, 50, 60, 70, 80].map((c, i) => slice(`s${i}`, c)));
		expect(out).toHaveLength(6);
		expect(out.slice(0, 5).map((s) => s.cents)).toEqual([80, 70, 60, 50, 40]);
		expect(out[5]).toMatchObject({ key: 'other', name: 'Other (3)', cents: 60, href: null });
		expect(out[5].children?.map((s) => s.cents)).toEqual([30, 20, 10]);
	});

	test('zero slices are dropped', () => {
		expect(foldSlices([slice('a', 0), slice('b', 5)]).map((s) => s.key)).toEqual(['b']);
	});
});

describe('toSlices', () => {
	const categories = [
		{ id: 3, color: '#2a78d6' },
		{ id: 5, color: null }
	];

	test('links each slice to its transactions in the period, uncategorized via the empty filter', () => {
		const out = toSlices(
			[
				{ categoryId: 3, name: 'Needs', color: '#2a78d6', cents: 900 },
				{ categoryId: 5, name: 'Wants', color: null, cents: 400 },
				{ categoryId: null, name: 'Uncategorized', color: null, cents: 100 }
			],
			categories,
			'2026-10-01',
			'2026-10-31'
		);
		expect(out.map((s) => [s.name, s.color, s.href])).toEqual([
			['Needs', '#2a78d6', '/transactions?category=3&date_from=2026-10-01&date_to=2026-10-31'],
			['Wants', FALLBACK_COLORS[0], '/transactions?category=5&date_from=2026-10-01&date_to=2026-10-31'],
			['Uncategorized', UNCATEGORIZED_COLOR, '/transactions?empty=category&date_from=2026-10-01&date_to=2026-10-31']
		]);
	});

	test('all time has no date range in the links', () => {
		const [s] = toSlices([{ categoryId: 3, name: 'Needs', color: null, cents: 1 }], categories, null, null);
		expect(s.href).toBe('/transactions?category=3');
	});
});

describe('fallbackColors', () => {
	test('uncolored categories get palette colors by id, stable whatever order they arrive in', () => {
		const m = fallbackColors([
			{ id: 9, color: null },
			{ id: 2, color: '#ef4444' },
			{ id: 4, color: null }
		]);
		expect(m.get(4)).toBe(FALLBACK_COLORS[0]);
		expect(m.get(9)).toBe(FALLBACK_COLORS[1]);
		expect(m.has(2)).toBe(false);
	});
});

describe('pieArcs', () => {
	test('shares add up to 100 and wedges start at 12 o’clock', () => {
		const arcs = pieArcs([slice('a', 75), slice('b', 25)], 100, 100, 50);
		expect(arcs.map((a) => a.pct)).toEqual([75, 25]);
		// First wedge: center → top → three quarters round (large arc).
		expect(arcs[0].d).toBe('M 100 100 L 100 50 A 50 50 0 1 1 50 100 Z');
		expect(arcs[1].d).toBe('M 100 100 L 50 100 A 50 50 0 0 1 100 50 Z');
	});

	test('a single slice is a full circle', () => {
		const [arc] = pieArcs([slice('a', 10)], 100, 100, 50);
		expect(arc.pct).toBe(100);
		expect(arc.d).toBe('M 100 50 A 50 50 0 1 1 100 150 A 50 50 0 1 1 100 50 Z');
	});

	test('nothing spent, no wedges', () => {
		expect(pieArcs([], 100, 100, 50)).toEqual([]);
	});
});

describe('formatPct', () => {
	test('one decimal, slivers never read as zero', () => {
		expect(formatPct(46.1234)).toBe('46.1%');
		expect(formatPct(0.04)).toBe('<0.1%');
		expect(formatPct(0)).toBe('0.0%');
	});
});
