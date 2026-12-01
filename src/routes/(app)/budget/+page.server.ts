import {
	budgetPeriodSpend,
	deleteBudget,
	getBudgets,
	getCategories,
	incomeShares,
	monthBounds,
	monthRefDate,
	resolveCategoryFromForm,
	saveBudget,
	shiftMonth,
	spendingByCategory
} from '$lib/server/finance';
import { parseAmountToCents } from '$lib/utils';
import type { Budget } from '$lib/types';

export function load({ locals, url }) {
	const userId = locals.user!.id;
	const categories = getCategories(userId);

	// The page shows one calendar month, ?month=YYYY-MM (default: this month).
	const now = new Date();
	const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
	const monthParam = url.searchParams.get('month') ?? '';
	const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam) ? monthParam : thisMonth;
	const { from, to } = monthBounds(month);

	// Budgets apply every period; checked against the period in the chosen
	// month (a weekly budget: its last week, or this week in the current month).
	const ref = monthRefDate(month, now);
	const budgets = getBudgets(userId).map((b) => {
		const period = budgetPeriodSpend(userId, b.category_id, b.period, ref);
		return { ...b, spentCents: period.spentCents, from: period.from, to: period.to };
	});

	return {
		budgets,
		categories,
		spending: {
			month,
			thisMonth,
			prevMonth: shiftMonth(month, -1),
			nextMonth: shiftMonth(month, 1),
			from,
			to,
			byCategory: spendingByCategory(userId, from, to),
			byGroup: incomeShares(userId, from, to),
			// The group pie only differs once some category sits under a parent.
			hasGroups: categories.some((c) => c.parent_id != null)
		}
	};
}

export const actions = {
	save: async ({ request, locals }) => {
		const userId = locals.user!.id;
		const form = await request.formData();
		const id = form.get('id') ? parseInt(String(form.get('id')), 10) : null;
		const type = form.get('type') === 'income' ? 'income' : 'expense';
		const period = String(form.get('period') ?? 'month');
		if (!['week', 'month', 'year'].includes(period)) return { error: 'Invalid period.' };
		const amount = parseAmountToCents(String(form.get('amount') ?? ''));
		if (amount === null || amount <= 0) return { error: 'Enter a valid, positive amount.' };

		const categoryId = resolveCategoryFromForm(userId, form, type);
		if (categoryId === null) return { error: 'Select a category.' };
		const cat = getCategories(userId).find((c) => c.id === categoryId);
		if (cat?.type === 'transfer') {
			return { error: 'Transfer categories are excluded from budgets by default.' };
		}

		saveBudget(userId, id, { categoryId, period: period as Budget['period'], limitCents: amount });
		return { ok: true };
	},

	delete: async ({ request, locals }) => {
		const form = await request.formData();
		const id = parseInt(String(form.get('id') ?? ''), 10);
		if (Number.isFinite(id)) deleteBudget(locals.user!.id, id);
		return { ok: true };
	}
};
