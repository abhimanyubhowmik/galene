/**
 * Transfers into an account (mirror transactions) and the reporting month
 * (period_date). Temp database only.
 */
import { Database } from 'bun:sqlite';
import { beforeEach, describe, expect, test } from 'bun:test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'galene-mirrors-'));
process.env.GALENE_DATA_DIR = dir;
process.env.GALENE_DB_PATH = join(dir, 'galene.db');
process.env.GALENE_ALLOW_EPHEMERAL_DATA = '1';

const { db } = await import('./db');
const finance = await import('./finance');
const { bulkSetCategory, categoryPartsInPeriod, deleteTransaction, getAccountBalances, saveCategory, saveTransaction } =
	finance;

const database: Database = db();

let userId = 0;
let current = 0;
let savings = 0;
let toSavings = 0;
let rent = 0;

function mirrors() {
	return database
		.query('SELECT account_id, amount_cents, merchant, category_id, date, transfer_source_id FROM transactions WHERE transfer_source_id IS NOT NULL')
		.all() as { account_id: number; amount_cents: number; merchant: string; category_id: number; date: string; transfer_source_id: number }[];
}

function add(amountCents: number, category: number, date = '2026-07-24', periodDate?: string | null): number {
	const input = {
		type: amountCents < 0 ? ('expense' as const) : ('income' as const),
		amountCents: Math.abs(amountCents),
		date,
		account: current,
		category,
		merchant: 'Jane Doe',
		notes: null,
		color: null,
		tags: [],
		periodDate
	};
	saveTransaction(userId, input);
	return (input as { id?: number }).id!;
}

beforeEach(() => {
	database.exec('DELETE FROM transactions; DELETE FROM categories; DELETE FROM accounts; DELETE FROM users;');
	database.query(`INSERT INTO users (name, email, password_hash, is_admin) VALUES ('T', 't@test', 'x', 1)`).run();
	userId = (database.query('SELECT id FROM users').get() as { id: number }).id;
	const acct = (name: string) =>
		Number(database.query("INSERT INTO accounts (user_id, name, type) VALUES (?, ?, 'bank')").run(userId, name).lastInsertRowid);
	current = acct('Current Account');
	savings = acct('Fixed-term savings');
	saveCategory(userId, null, { name: 'Fixed-term savings', type: 'transfer', parent_id: null, color: null, transfer_account_id: savings });
	saveCategory(userId, null, { name: 'Rent', type: 'expense', parent_id: null, color: null });
	const cat = (name: string) => (database.query('SELECT id FROM categories WHERE name = ?').get(name) as { id: number }).id;
	toSavings = cat('Fixed-term savings');
	rent = cat('Rent');
});

describe('transfer mirrors', () => {
	test('a transfer into savings adds the deposit there, and it follows edits', () => {
		const id = add(-1500000, toSavings);
		expect(mirrors()).toEqual([
			{
				account_id: savings,
				amount_cents: 1500000,
				merchant: 'Transfer from Current Account',
				category_id: toSavings,
				date: '2026-07-24',
				transfer_source_id: id
			}
		]);
		expect(getAccountBalances(userId).get(savings)).toBe(1500000);
		expect(getAccountBalances(userId).get(current)).toBe(-1500000);

		saveTransaction(userId, {
			id,
			type: 'expense',
			amountCents: 220000,
			date: '2026-08-14',
			account: current,
			category: toSavings,
			merchant: 'Jane Doe',
			notes: null,
			color: null,
			tags: []
		});
		expect(mirrors().map((m) => [m.amount_cents, m.date])).toEqual([[220000, '2026-08-14']]);
	});

	test('recategorizing or deleting the source removes the deposit', () => {
		const id = add(-1500000, toSavings);
		bulkSetCategory(userId, [id], rent);
		expect(mirrors()).toEqual([]);
		bulkSetCategory(userId, [id], toSavings);
		expect(mirrors()).toHaveLength(1);
		deleteTransaction(userId, id);
		expect(mirrors()).toEqual([]);
		expect(getAccountBalances(userId).get(savings)).toBe(0);
	});

	test('money back from savings is a withdrawal there', () => {
		add(50000, toSavings);
		expect(mirrors().map((m) => [m.amount_cents, m.merchant])).toEqual([[-50000, 'Transfer to Current Account']]);
	});

	test('transfers count as neither spending nor income', () => {
		add(-1500000, toSavings);
		const parts = categoryPartsInPeriod(userId, '2026-07-01', '2026-08-01');
		const transfer = parts.find((p) => p.categoryId === toSavings)!;
		// Both legs sit in the transfer category, which reports leave out.
		expect(transfer.expenseCents + transfer.incomeCents).toBe(0);
	});
});

describe('counts in month (period_date)', () => {
	test('rent paid on 26 Oct for November counts in November', () => {
		add(-54734, rent, '2026-10-07');
		add(-54734, rent, '2026-10-26', '2026-11-01');
		const oct = categoryPartsInPeriod(userId, '2026-10-01', '2026-11-01').find((p) => p.categoryId === rent);
		const nov = categoryPartsInPeriod(userId, '2026-11-01', '2026-12-01').find((p) => p.categoryId === rent);
		expect(oct?.expenseCents).toBe(-54734);
		expect(nov?.expenseCents).toBe(-54734);
	});

	test('an edit without a month keeps the one already set', () => {
		const id = add(-54734, rent, '2026-10-26', '2026-11-01');
		saveTransaction(userId, {
			id,
			type: 'expense',
			amountCents: 54734,
			date: '2026-10-26',
			account: current,
			category: rent,
			merchant: 'POAS',
			notes: null,
			color: null,
			tags: []
		});
		expect((database.query('SELECT period_date FROM transactions WHERE id = ?').get(id) as { period_date: string }).period_date).toBe(
			'2026-11-01'
		);
	});
});
