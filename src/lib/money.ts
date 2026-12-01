/**
 * How amounts are shown and typed. Galene stores integer cents with no
 * currency attached; a money format only changes the symbol, the digit
 * grouping, and the decimal mark. It never converts between currencies.
 */
export interface MoneyFormat {
	/** Stored in the user's `money_format` setting. */
	id: string;
	/** Currency name shown in Settings → Appearance. */
	name: string;
	locale: string;
	currency: string;
	/** Decimal mark people type in this format; breaks ties in parseAmountToCents. */
	decimal: '.' | ',';
}

export const MONEY_FORMATS: MoneyFormat[] = [
	{ id: 'usd', name: 'US dollar', locale: 'en-US', currency: 'USD', decimal: '.' },
	{ id: 'eur', name: 'Euro', locale: 'de-DE', currency: 'EUR', decimal: ',' },
	{ id: 'eur-space', name: 'Euro', locale: 'fr-FR', currency: 'EUR', decimal: ',' },
	{ id: 'eur-en', name: 'Euro', locale: 'en-IE', currency: 'EUR', decimal: '.' }
];

export const DEFAULT_MONEY_FORMAT = MONEY_FORMATS[0];

/** The preset for a stored setting value; unknown or missing values fall back to US dollars. */
export function moneyFormatById(id: string | null | undefined): MoneyFormat {
	return MONEY_FORMATS.find((f) => f.id === id) ?? DEFAULT_MONEY_FORMAT;
}

export function isValidMoneyFormatId(id: string): boolean {
	return MONEY_FORMATS.some((f) => f.id === id);
}

// The browser keeps the signed-in user's format here (set by the root
// layout). The server must not: one process renders for every user, so
// hooks.server.ts installs a resolver that reads the format of the request
// being handled. Server code that runs outside a request (the scheduler)
// passes the user's format explicitly.
let current: MoneyFormat = DEFAULT_MONEY_FORMAT;
let resolver: (() => MoneyFormat | undefined) | null = null;

export function setMoneyFormat(format: MoneyFormat): void {
	current = format;
}

export function setMoneyFormatResolver(fn: () => MoneyFormat | undefined): void {
	resolver = fn;
}

export function currentMoneyFormat(): MoneyFormat {
	return resolver?.() ?? current;
}

const formatters = new Map<string, Intl.NumberFormat>();

function formatter(format: MoneyFormat, compact: boolean): Intl.NumberFormat {
	const key = `${format.id}:${compact}`;
	let f = formatters.get(key);
	if (!f) {
		f = new Intl.NumberFormat(format.locale, {
			style: 'currency',
			currency: format.currency,
			minimumFractionDigits: compact ? 0 : 2,
			maximumFractionDigits: compact ? 1 : 2
		});
		formatters.set(key, f);
	}
	return f;
}

/** Integer cents as money, e.g. 123456 → "$1,234.56" or "1.234,56 €". */
export function formatMoney(cents: number, format: MoneyFormat = currentMoneyFormat()): string {
	// `|| 0` turns -0 into 0 so a zero amount never shows as "-$0.00".
	return formatter(format, false).format(cents / 100 || 0);
}

/**
 * Short money for chart axes and bar labels: $500.00 below 1k, $1.5k / $10k
 * in the middle, $1.2M at the top. The suffix goes right after the digits so
 * the symbol keeps its place for the format ("1,5k €").
 */
export function formatMoneyCompact(cents: number, format: MoneyFormat = currentMoneyFormat()): string {
	let divisor: number;
	let suffix: string;
	if (cents >= 100_000_000) {
		divisor = 100_000_000;
		suffix = 'M';
	} else if (cents >= 100_000) {
		divisor = 100_000;
		suffix = 'k';
	} else {
		return formatMoney(cents, format);
	}
	const parts = formatter(format, true).formatToParts(cents / divisor);
	const last = parts.findLastIndex((p) => p.type === 'integer' || p.type === 'fraction');
	return parts.map((p, i) => (i === last ? p.value + suffix : p.value)).join('');
}

/** Integer cents as an editable amount with the format's decimal mark, e.g. 4250 → "42.50" or "42,50". */
export function centsToInput(cents: number, format: MoneyFormat = currentMoneyFormat()): string {
	return (cents / 100).toFixed(2).replace('.', format.decimal);
}

/**
 * Parse a typed or imported amount into integer cents. Returns null if invalid.
 *
 * Accepts US ("1,234.56") and European ("1.234,56", "1 234,56", "1'234.56")
 * digit grouping; a currency symbol or code ($, €, £, USD, EUR, GBP); and a
 * sign as a leading or trailing minus or accounting parentheses. A lone
 * separator followed by exactly three digits ("1.234", "1,234") could be
 * either grouping or decimals: it is read as decimals when it matches
 * `decimal`, else as grouping. Anything else is unambiguous — "12,50" is
 * always 12.50 and "1,234.56" is always 1234.56.
 */
export function parseAmountToCents(
	input: string,
	decimal: '.' | ',' = currentMoneyFormat().decimal
): number | null {
	let s = input.replace(/USD|EUR|GBP|[$€£'’\s]/gi, '');
	let negative = false;
	if (s.startsWith('(') && s.endsWith(')')) {
		negative = true;
		s = s.slice(1, -1);
	}
	if (/^[+\-−]/.test(s)) {
		if (s[0] !== '+') negative = !negative;
		s = s.slice(1);
	} else if (/[\-−]$/.test(s)) {
		negative = !negative;
		s = s.slice(0, -1);
	}
	if (!/^[\d.,]*\d[\d.,]*$/.test(s)) return null;

	const dot = s.lastIndexOf('.');
	const comma = s.lastIndexOf(',');
	let mark: '.' | ',' | null = null;
	if (dot >= 0 && comma >= 0) {
		mark = dot > comma ? '.' : ',';
	} else if (dot >= 0 || comma >= 0) {
		const sep = dot >= 0 ? '.' : ',';
		const at = s.indexOf(sep);
		// A repeated separator ("1.234.567") is grouping, so `mark` stays null.
		// A lone one is the decimal mark, unless it could be grouping (1–3
		// digits, then exactly three) and isn't this format's decimal mark.
		if (at === s.lastIndexOf(sep)) {
			const couldGroup = s.length - at - 1 === 3 && /^[1-9]\d{0,2}$/.test(s.slice(0, at));
			mark = couldGroup && sep !== decimal ? null : sep;
		}
	}

	const cut = mark ? s.lastIndexOf(mark) : s.length;
	const whole = s.slice(0, cut);
	const frac = mark ? s.slice(cut + 1) : '';
	if (/[.,]/.test(frac) || (mark && whole.includes(mark))) return null;
	if (/[.,]/.test(whole)) {
		// Groups after the first are three digits; two-digit groups are allowed
		// before the last one for Indian grouping ("1,00,000").
		const groups = whole.split(/[.,]/);
		const last = groups.length - 1;
		const ok = groups.every((g, i) =>
			i === 0 ? /^\d{1,3}$/.test(g) : i === last ? /^\d{3}$/.test(g) : /^\d{2,3}$/.test(g)
		);
		if (!ok) return null;
	}

	const digits = whole.replace(/[.,]/g, '');
	const cents =
		Number(digits || '0') * 100 + Number((frac + '00').slice(0, 2)) + (Number(frac[2] ?? '0') >= 5 ? 1 : 0);
	if (!Number.isSafeInteger(cents)) return null;
	return negative && cents !== 0 ? -cents : cents;
}
