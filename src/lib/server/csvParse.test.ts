import { describe, expect, test } from 'bun:test';
import { columnMap, detectDelimiter, parseCsv, parseImportDate } from './csvParse';

describe('detectDelimiter', () => {
	test('comma, semicolon, and tab headers', () => {
		expect(detectDelimiter('date,account,amount')).toBe(',');
		expect(detectDelimiter('date;account;amount;merchant')).toBe(';');
		expect(detectDelimiter('date\taccount\tamount')).toBe('\t');
	});

	test('a single column falls back to comma', () => {
		expect(detectDelimiter('date')).toBe(',');
		expect(detectDelimiter('')).toBe(',');
	});

	test('separators inside quotes do not count', () => {
		expect(detectDelimiter('"date, posted";"account, name";amount')).toBe(';');
	});
});

describe('parseCsv', () => {
	test('comma file (the template) reads as before', () => {
		expect(parseCsv('date,account,amount\n2026-01-15,Checking,-12.50\n')).toEqual([
			['date', 'account', 'amount'],
			['2026-01-15', 'Checking', '-12.50']
		]);
	});

	test('semicolon file from a European spreadsheet, with decimal commas and CRLF', () => {
		const text =
			'date;account;amount;merchant;notes;category;tags\r\n' +
			'2026-10-02;Current Account ;-15,90;Burger King;CARD PAYMENT;;\r\n' +
			'2026-10-03;Current Account ;1.234,56;"Employer; Oy";Salary;;\r\n';
		expect(parseCsv(text)).toEqual([
			['date', 'account', 'amount', 'merchant', 'notes', 'category', 'tags'],
			['2026-10-02', 'Current Account ', '-15,90', 'Burger King', 'CARD PAYMENT', '', ''],
			['2026-10-03', 'Current Account ', '1.234,56', 'Employer; Oy', 'Salary', '', '']
		]);
	});

	test('a quoted comma amount in a comma file stays one cell', () => {
		expect(parseCsv('date,amount\n2026-10-02,"-15,90"\n')).toEqual([
			['date', 'amount'],
			['2026-10-02', '-15,90']
		]);
	});

	test('tab-separated file', () => {
		expect(parseCsv('date\taccount\tamount\n2026-10-02\tChecking\t-1,98\n')).toEqual([
			['date', 'account', 'amount'],
			['2026-10-02', 'Checking', '-1,98']
		]);
	});

	test("Excel's sep= line names the separator and is dropped", () => {
		expect(parseCsv('sep=;\r\ndate;amount\r\n2026-10-02;-1,98\r\n')).toEqual([
			['date', 'amount'],
			['2026-10-02', '-1,98']
		]);
	});

	test('byte order mark and blank lines are ignored', () => {
		expect(parseCsv('﻿date;amount\n\n2026-10-02;5\n\n')).toEqual([
			['date', 'amount'],
			['2026-10-02', '5']
		]);
	});
});

describe('parseImportDate', () => {
	test('ISO and US formats unchanged', () => {
		expect(parseImportDate('2026-10-02')).toBe('2026-10-02');
		expect(parseImportDate('2026/10/02')).toBe('2026-10-02');
		expect(parseImportDate('10/2/2026')).toBe('2026-10-02');
		expect(parseImportDate('10-02-2026')).toBe('2026-10-02');
		expect(parseImportDate('10/2/26')).toBe('2026-10-02');
	});

	test('day-first dotted dates', () => {
		expect(parseImportDate('02.10.2026')).toBe('2026-10-02');
		expect(parseImportDate('2.10.2026')).toBe('2026-10-02');
		expect(parseImportDate('31.12.2025')).toBe('2025-12-31');
		expect(parseImportDate('02.10.26')).toBe('2026-10-02');
		expect(parseImportDate('15.03.99')).toBe('1999-03-15');
	});

	test('impossible dates are rejected', () => {
		expect(parseImportDate('31.02.2026')).toBeNull();
		expect(parseImportDate('13.13.2026')).toBeNull();
		expect(parseImportDate('2026.10.02')).toBeNull();
		expect(parseImportDate('')).toBeNull();
	});
});

describe('columnMap', () => {
	test('the Galene template', () => {
		expect(columnMap(['date', 'account', 'amount', 'merchant', 'notes', 'category', 'tags'])).toEqual({
			bank: null,
			col: { date: 0, account: 1, amount: 2, merchant: 3, notes: 4, category: 5, tags: 6 }
		});
	});

	test('an OP statement keeps date, amount, payee and description, and nothing else', () => {
		const header = [
			'EntryDate',
			'ValueDate',
			'Amount EUR',
			'Code',
			'Description',
			'Recipient/Payer',
			'Recipient account number',
			'Recipient Bank',
			'Reference',
			'Message',
			'Filing id'
		];
		expect(columnMap(header)).toEqual({ bank: 'OP', col: { date: 0, amount: 2, merchant: 5, notes: 4 } });
	});

	test('an OP statement with Finnish headers', () => {
		const header = ['Kirjauspäivä', 'Arvopäivä', 'Määrä EUROA', 'Laji', 'Selitys', 'Saaja/Maksaja', 'Viite', 'Viesti'];
		expect(columnMap(header)).toEqual({ bank: 'OP', col: { date: 0, amount: 2, merchant: 5, notes: 4 } });
	});

	test('a whole OP export reads end to end', () => {
		const text =
			'EntryDate;ValueDate;Amount EUR;Code;Description;Recipient/Payer;Recipient account number;Recipient Bank;Reference;Message;Filing id\r\n' +
			'02.10.2026;02.10.2026;-15,90;162;CARD PAYMENT;Burger King Tripla  Helsinki;;;;\'card 1234;20261002/5ABC/123456\r\n';
		const [header, row] = parseCsv(text);
		const { col } = columnMap(header);
		expect([row[col.date!], row[col.amount!], row[col.merchant!], row[col.notes!]]).toEqual([
			'02.10.2026',
			'-15,90',
			'Burger King Tripla  Helsinki',
			'CARD PAYMENT'
		]);
	});
});
