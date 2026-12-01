import { afterEach, describe, expect, test } from 'bun:test';
import {
	DEFAULT_MONEY_FORMAT,
	MONEY_FORMATS,
	centsToInput,
	formatMoney,
	formatMoneyCompact,
	moneyFormatById,
	parseAmountToCents,
	setMoneyFormat
} from './money';

const usd = moneyFormatById('usd');
const eur = moneyFormatById('eur');
const eurSpace = moneyFormatById('eur-space');
const eurEn = moneyFormatById('eur-en');

// Intl puts no-break spaces (U+00A0, U+202F) inside European amounts.
const plain = (s: string) => s.replace(/[  ]/g, ' ');

afterEach(() => setMoneyFormat(DEFAULT_MONEY_FORMAT));

describe('parseAmountToCents', () => {
	test('US input still parses as before', () => {
		expect(parseAmountToCents('1,234.56', '.')).toBe(123456);
		expect(parseAmountToCents('$42.50', '.')).toBe(4250);
		expect(parseAmountToCents('-12', '.')).toBe(-1200);
		expect(parseAmountToCents('1,234', '.')).toBe(123400);
		expect(parseAmountToCents('1,234,567', '.')).toBe(123456700);
		expect(parseAmountToCents('  7 ', '.')).toBe(700);
		expect(parseAmountToCents('', '.')).toBeNull();
		expect(parseAmountToCents('abc', '.')).toBeNull();
	});

	test('European input parses whatever the preferred decimal mark', () => {
		for (const decimal of ['.', ','] as const) {
			expect(parseAmountToCents('1.234,56', decimal)).toBe(123456);
			expect(parseAmountToCents('12,50', decimal)).toBe(1250);
			expect(parseAmountToCents('12,5', decimal)).toBe(1250);
			expect(parseAmountToCents('1 234,56', decimal)).toBe(123456);
			expect(parseAmountToCents('1 234,56 €', decimal)).toBe(123456);
			expect(parseAmountToCents('€ 1.234,56', decimal)).toBe(123456);
			expect(parseAmountToCents("1'234.56", decimal)).toBe(123456);
			expect(parseAmountToCents('1.234.567,89', decimal)).toBe(123456789);
			expect(parseAmountToCents('EUR 9,99', decimal)).toBe(999);
		}
	});

	test('a lone separator before three digits follows the preferred decimal mark', () => {
		expect(parseAmountToCents('1.234', ',')).toBe(123400);
		expect(parseAmountToCents('1,234', ',')).toBe(123);
		expect(parseAmountToCents('1.234', '.')).toBe(123);
		// Not a valid group, so it can only be decimals.
		expect(parseAmountToCents('0,500', '.')).toBe(50);
		expect(parseAmountToCents('1234.567', ',')).toBe(123457);
	});

	test('defaults to the current money format', () => {
		setMoneyFormat(eur);
		expect(parseAmountToCents('1.500')).toBe(150000);
		setMoneyFormat(usd);
		expect(parseAmountToCents('1.500')).toBe(150);
	});

	test('signs: leading or trailing minus, Unicode minus, parentheses', () => {
		expect(parseAmountToCents('-12,50 €', ',')).toBe(-1250);
		expect(parseAmountToCents('12,50-', ',')).toBe(-1250);
		expect(parseAmountToCents('−12,50', ',')).toBe(-1250);
		expect(parseAmountToCents('(12.50)', '.')).toBe(-1250);
		expect(parseAmountToCents('-$12.50', '.')).toBe(-1250);
		expect(parseAmountToCents('+12', '.')).toBe(1200);
		expect(Object.is(parseAmountToCents('-0', '.'), 0)).toBe(true);
	});

	test('rejects malformed numbers instead of guessing', () => {
		expect(parseAmountToCents('1.234.56', ',')).toBeNull();
		expect(parseAmountToCents('1,234.567,89', '.')).toBeNull();
		expect(parseAmountToCents('1,2,3', '.')).toBeNull();
		expect(parseAmountToCents('1e3', '.')).toBeNull();
		expect(parseAmountToCents('--12', '.')).toBeNull();
		expect(parseAmountToCents('.', '.')).toBeNull();
	});

	test('Indian grouping', () => {
		expect(parseAmountToCents('1,00,000', '.')).toBe(10000000);
		expect(parseAmountToCents('12,34,567.89', '.')).toBe(123456789);
	});

	test('rounds past two decimals half away from zero, without float drift', () => {
		expect(parseAmountToCents('12.345', '.')).toBe(1235);
		expect(parseAmountToCents('12.344', '.')).toBe(1234);
		expect(parseAmountToCents('-12,345', ',')).toBe(-1235);
		expect(parseAmountToCents('1.005', '.')).toBe(101);
	});

	test('every format reads back what it prints', () => {
		for (const f of MONEY_FORMATS) {
			for (const cents of [0, 5, 4250, -4250, 123456, -123456789]) {
				expect(parseAmountToCents(formatMoney(cents, f), f.decimal)).toBe(cents);
				expect(parseAmountToCents(centsToInput(cents, f), f.decimal)).toBe(cents);
			}
		}
	});
});

describe('formatMoney', () => {
	test('US dollars look the same as before', () => {
		expect(formatMoney(123456, usd)).toBe('$1,234.56');
		expect(formatMoney(-4250, usd)).toBe('-$42.50');
		expect(formatMoney(0, usd)).toBe('$0.00');
		expect(formatMoney(-0, usd)).toBe('$0.00');
	});

	test('euro formats', () => {
		expect(plain(formatMoney(123456, eur))).toBe('1.234,56 €');
		expect(plain(formatMoney(-4250, eur))).toBe('-42,50 €');
		expect(plain(formatMoney(123456, eurSpace))).toBe('1 234,56 €');
		expect(formatMoney(123456, eurEn)).toBe('€1,234.56');
	});

	test('defaults to the current money format', () => {
		expect(formatMoney(4250)).toBe('$42.50');
		setMoneyFormat(eur);
		expect(plain(formatMoney(4250))).toBe('42,50 €');
	});
});

describe('formatMoneyCompact', () => {
	test('k and M suffixes sit next to the digits', () => {
		expect(formatMoneyCompact(50000, usd)).toBe('$500.00');
		expect(formatMoneyCompact(150000, usd)).toBe('$1.5k');
		expect(formatMoneyCompact(1000000, usd)).toBe('$10k');
		expect(formatMoneyCompact(120000000, usd)).toBe('$1.2M');
		expect(plain(formatMoneyCompact(150000, eur))).toBe('1,5k €');
		expect(plain(formatMoneyCompact(120000000, eur))).toBe('1,2M €');
		expect(formatMoneyCompact(150000, eurEn)).toBe('€1.5k');
	});
});

describe('centsToInput', () => {
	test('uses the decimal mark and no grouping', () => {
		expect(centsToInput(123456, usd)).toBe('1234.56');
		expect(centsToInput(123456, eur)).toBe('1234,56');
		expect(centsToInput(-4250, eurSpace)).toBe('-42,50');
	});
});

describe('moneyFormatById', () => {
	test('unknown or missing values fall back to US dollars', () => {
		expect(moneyFormatById(null).id).toBe('usd');
		expect(moneyFormatById('xyz').id).toBe('usd');
		expect(moneyFormatById('eur').currency).toBe('EUR');
	});
});
