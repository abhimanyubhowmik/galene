import { describe, expect, test } from 'bun:test';
import { isPng, logoIdFor, parsePatterns } from './merchantLogos';

describe('parsePatterns', () => {
	test('one per line or comma-separated, normalized like merchants', () => {
		expect(parsePatterns('Sale  Hervanta\nLIDL, k-market\n')).toEqual(['sale hervanta', 'lidl', 'k-market']);
	});

	test('drops blanks, single letters and duplicates', () => {
		expect(parsePatterns('a\n\n  \nLidl\nlidl')).toEqual(['lidl']);
	});
});

describe('logoIdFor', () => {
	const index = [
		{ id: 1, brand: 'Sodexo', patterns: ['sodexo'] },
		{ id: 2, brand: 'Lidl', patterns: ['lidl'] }
	];

	test('the first logo whose pattern the merchant contains', () => {
		expect(logoIdFor(index, 'SODEXO TTY TIET     TAMPERE')).toBe(1);
		expect(logoIdFor(index, 'LIDLTAMPEREHERVANTA TAMPERE')).toBe(2);
	});

	test('no merchant or no match, no logo', () => {
		expect(logoIdFor(index, 'Saro Parturi Oy')).toBeNull();
		expect(logoIdFor(index, null)).toBeNull();
	});
});

describe('isPng', () => {
	test('checks the PNG signature', () => {
		expect(isPng(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe(true);
		expect(isPng(new TextEncoder().encode('<svg onload="alert(1)">'))).toBe(false);
	});
});
