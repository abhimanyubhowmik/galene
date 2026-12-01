/**
 * Reading CSV text for transaction import: rows and cells, which column is
 * which (the Galene template or a known bank statement), and the date
 * formats the importer accepts. No database here (see csvImport.ts).
 */

export type CsvDelimiter = ',' | ';' | '\t';

const DELIMITERS: CsvDelimiter[] = [',', ';', '\t'];

/**
 * The column separator, picked from the header line. A comma unless the
 * header has more semicolons or tabs: spreadsheet apps set to a region with
 * a decimal comma (most of Europe) save "CSV" with semicolons, and some
 * banks export tab-separated text. Separators inside quotes don't count.
 */
export function detectDelimiter(headerLine: string): CsvDelimiter {
	const counts: Record<CsvDelimiter, number> = { ',': 0, ';': 0, '\t': 0 };
	let inQuotes = false;
	for (const c of headerLine) {
		if (c === '"') inQuotes = !inQuotes;
		else if (!inQuotes && (DELIMITERS as string[]).includes(c)) counts[c as CsvDelimiter]++;
	}
	const best = DELIMITERS.reduce((a, b) => (counts[b] > counts[a] ? b : a));
	return counts[best] > 0 ? best : ',';
}

/**
 * Rows of cells. The separator is detected (see detectDelimiter), or named
 * by Excel's optional first line `sep=;`. Quoted cells may contain the
 * separator, newlines, and doubled quotes. Blank lines are skipped.
 */
export function parseCsv(text: string): string[][] {
	let s = text.replace(/^﻿/, '');
	let delimiter: CsvDelimiter;
	const sepLine = /^sep=(.)\r?\n/i.exec(s);
	if (sepLine && (DELIMITERS as string[]).includes(sepLine[1])) {
		delimiter = sepLine[1] as CsvDelimiter;
		s = s.slice(sepLine[0].length);
	} else {
		delimiter = detectDelimiter(s.split(/\r\n|\n|\r/, 1)[0] ?? '');
	}

	const rows: string[][] = [];
	let row: string[] = [];
	let cell = '';
	let i = 0;
	let inQuotes = false;
	while (i < s.length) {
		const c = s[i];
		if (inQuotes) {
			if (c === '"') {
				if (s[i + 1] === '"') {
					cell += '"';
					i += 2;
					continue;
				}
				inQuotes = false;
				i++;
				continue;
			}
			cell += c;
			i++;
			continue;
		}
		if (c === '"') {
			inQuotes = true;
			i++;
			continue;
		}
		if (c === delimiter) {
			row.push(cell);
			cell = '';
			i++;
			continue;
		}
		if (c === '\n' || c === '\r') {
			if (c === '\r' && s[i + 1] === '\n') i++;
			row.push(cell);
			cell = '';
			if (row.some((x) => x.trim() !== '')) rows.push(row);
			row = [];
			i++;
			continue;
		}
		cell += c;
		i++;
	}
	row.push(cell);
	if (row.some((x) => x.trim() !== '')) rows.push(row);
	return rows;
}

function normHeader(h: string): string {
	return h.trim().toLowerCase().replace(/\s+/g, '_');
}

const ALIASES: Record<string, string> = {
	date: 'date',
	txn_date: 'date',
	transaction_date: 'date',
	account: 'account',
	account_name: 'account',
	amount: 'amount',
	merchant: 'merchant',
	payee: 'merchant',
	description: 'merchant',
	notes: 'notes',
	memo: 'notes',
	category: 'category',
	tags: 'tags',
	tag: 'tags'
};

/**
 * Bank statement exports with their own headers. Each maps its columns onto
 * the template's; every other column (value date, transaction codes, account
 * numbers, bank BICs, references, messages, archive ids) is ignored and never
 * stored. `notes` doubles as the merchant when the payee is blank (bank fees).
 */
const BANK_FORMATS: { name: string; columns: Record<string, string[]> }[] = [
	{
		// OP (Osuuspankki) account statement CSV, English or Finnish headers:
		// EntryDate;ValueDate;Amount EUR;Code;Description;Recipient/Payer;
		// Recipient account number;Recipient Bank;Reference;Message;Filing id
		name: 'OP',
		columns: {
			date: ['entrydate', 'kirjauspäivä'],
			amount: ['amount_eur', 'määrä_euroa'],
			merchant: ['recipient/payer', 'saaja/maksaja'],
			notes: ['description', 'selitys']
		}
	}
];

/** Column index per template field, from a known bank layout or the template's names. */
export function columnMap(rawHeader: string[]): { bank: string | null; col: Partial<Record<string, number>> } {
	const header = rawHeader.map(normHeader);
	for (const f of BANK_FORMATS) {
		const col: Partial<Record<string, number>> = {};
		for (const [key, names] of Object.entries(f.columns)) {
			const i = header.findIndex((h) => names.includes(h));
			if (i >= 0) col[key] = i;
		}
		if (col.date != null && col.amount != null && col.merchant != null) return { bank: f.name, col };
	}
	const col: Partial<Record<string, number>> = {};
	for (let i = 0; i < header.length; i++) {
		const key = ALIASES[header[i]];
		if (key && col[key] == null) col[key] = i;
	}
	return { bank: null, col };
}

/**
 * Accepted date formats (normalized to YYYY-MM-DD):
 * - YYYY-MM-DD
 * - YYYY/MM/DD
 * - M/D/YYYY or MM/DD/YYYY (US)
 * - M-D-YYYY or MM-DD-YYYY (US)
 * - M/D/YY or MM/DD/YY (US, 00–69 → 2000–2069, 70–99 → 1970–1999)
 * - D.M.YYYY or DD.MM.YYYY, and D.M.YY (day first, as written in most of
 *   Europe; dots are never month-first, so this can't clash with US dates)
 */
export function parseImportDate(raw: string): string | null {
	const s = raw.trim();
	if (!s) return null;

	let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
	if (m) return ymd(Number(m[1]), Number(m[2]), Number(m[3]));

	m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(s);
	if (m) return ymd(Number(m[1]), Number(m[2]), Number(m[3]));

	m = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(s);
	if (m) return ymd(Number(m[3]), Number(m[1]), Number(m[2]));

	m = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2})$/.exec(s);
	if (m) return ymd(twoDigitYear(m[3]), Number(m[1]), Number(m[2]));

	m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s);
	if (m) return ymd(Number(m[3]), Number(m[2]), Number(m[1]));

	m = /^(\d{1,2})\.(\d{1,2})\.(\d{2})$/.exec(s);
	if (m) return ymd(twoDigitYear(m[3]), Number(m[2]), Number(m[1]));

	return null;
}

function twoDigitYear(yy: string): number {
	const n = Number(yy);
	return n <= 69 ? 2000 + n : 1900 + n;
}

function ymd(year: number, month: number, day: number): string | null {
	if (month < 1 || month > 12 || day < 1 || day > 31) return null;
	const dt = new Date(Date.UTC(year, month - 1, day));
	if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
		return null;
	}
	return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
