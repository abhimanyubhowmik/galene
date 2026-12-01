<script lang="ts">
	import { enhance } from '$app/forms';
	import Title from '$lib/components/Title.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import Combobox from '$lib/components/ui/Combobox.svelte';
	import Dialog from '$lib/components/ui/Dialog.svelte';
	import Field from '$lib/components/ui/Field.svelte';
	import Input from '$lib/components/ui/Input.svelte';
	import Select from '$lib/components/ui/Select.svelte';
	import IncomeShareNote from '$lib/components/IncomeShareNote.svelte';
	import SpendingPie from '$lib/components/SpendingPie.svelte';
	import { watchFormToast } from '$lib/formToast.svelte';
	import { inclusiveEnd } from '$lib/trendsChart';
	import { centsToInput, formatMoney, monthLabel, periodLabel } from '$lib/utils';
	import { toSlices, type SpendingRow } from '$lib/spendingPie';
	import type { Budget, Category } from '$lib/types';
	import type { SubmitFunction } from '@sveltejs/kit';

	type BudgetRow = Budget & {
		category_name: string;
		category_color: string | null;
		spentCents: number;
		from: string;
		to: string;
	};

	let { form, data }: {
		form: { error?: string | null } | undefined;
		data: {
			budgets: BudgetRow[];
			categories: Category[];
			spending: {
				month: string;
				thisMonth: string;
				prevMonth: string;
				nextMonth: string;
				from: string;
				to: string;
				byCategory: SpendingRow[];
				byGroup: { rows: SpendingRow[]; incomeCents: number; savedCents: number; overspentCents: number };
				hasGroups: boolean;
			};
		};
	} = $props();

	const overCount = $derived(data.budgets.filter((b) => b.spentCents > b.limit_cents).length);

	// --- Spending pies: by category, and by group (top-level parents) ---
	const categorySlices = $derived(
		toSlices(data.spending.byCategory, data.categories, data.spending.from, inclusiveEnd(data.spending.to))
	);
	const groupSlices = $derived(
		toSlices(data.spending.byGroup.rows, data.categories, data.spending.from, inclusiveEnd(data.spending.to))
	);

	// --- Add / edit dialog ---
	let dialogOpen = $state(false);
	let editing = $state<BudgetRow | null>(null);
	let type = $state<'expense' | 'income'>('expense');
	let amount = $state('');
	let categoryId = $state('');
	let categorySearch = $state('');
	let categoryCreate = $state(false);
	let categoryNewName = $state('');
	let period = $state<'week' | 'month' | 'year'>('month');

	const categoryItems = $derived(
		data.categories
			.filter((c) => c.type === type && c.system_kind !== 'balance_adjustment') // transfers and balance adjustments are excluded from budgets
			.map((c) => ({ value: String(c.id), label: c.name }))
	);

	function openAdd() {
		editing = null;
		type = 'expense';
		amount = '';
		categoryId = '';
		categorySearch = '';
		categoryCreate = false;
		categoryNewName = '';
		period = 'month';
		dialogOpen = true;
	}

	function openEdit(b: BudgetRow) {
		editing = b;
		const cat = data.categories.find((c) => c.id === b.category_id);
		type = cat?.type === 'income' ? 'income' : 'expense';
		amount = centsToInput(b.limit_cents);
		categoryId = String(b.category_id);
		categorySearch = '';
		categoryCreate = false;
		categoryNewName = '';
		period = b.period;
		dialogOpen = true;
	}

	function onTypeChange(newType: 'expense' | 'income') {
		if (newType === type) return;
		type = newType;
		const cat = data.categories.find((c) => String(c.id) === categoryId);
		if (cat && cat.type !== newType) {
			categoryId = '';
			categoryCreate = false;
		}
	}

	const handleSubmit: SubmitFunction = ({ formData }) => {
		formData.set('id', editing ? String(editing.id) : '');
		formData.set('type', type);
		formData.set('amount', amount);
		formData.set('period', period);
		if (categoryCreate) {
			formData.set('category_id', '');
			formData.set('category_new', categoryNewName);
		} else {
			formData.set('category_id', categoryId);
			formData.set('category_new', '');
		}
		return async ({ result, update }) => {
			await update();
			// 'success' also covers actions that return an error object — only close when there is none.
			if (result.type === 'redirect' || (result.type === 'success' && !result.data?.error)) {
				dialogOpen = false;
			}
		};
	};

	function deleteBudget(b: BudgetRow) {
		(document.getElementById(`budget-delete-${b.id}`) as HTMLFormElement | null)?.requestSubmit();
	}

	/** Transactions list for the same category and half-open period as Spent. date_to is inclusive. */
	function spentTransactionsHref(b: BudgetRow): string {
		const params = new URLSearchParams();
		params.set('category', String(b.category_id));
		params.set('date_from', b.from);
		params.set('date_to', inclusiveEnd(b.to));
		return `/transactions?${params.toString()}`;
	}

	/** Progress tone for narrow cards: amber near limit (≥90%), red over. */
	function progressTone(spentCents: number, limitCents: number): 'ok' | 'near' | 'over' {
		if (spentCents > limitCents) return 'over';
		if (limitCents > 0 && spentCents / limitCents >= 0.9) return 'near';
		return 'ok';
	}

	function progressPct(spentCents: number, limitCents: number): number {
		return Math.min(100, Math.round((spentCents / Math.max(1, limitCents)) * 100));
	}

	function displayPct(spentCents: number, limitCents: number): number {
		return Math.round((spentCents / Math.max(1, limitCents)) * 100);
	}

	// Toast the latest action result (replaces the old top-of-page status block).
	watchFormToast(() => form);
</script>

<Title title="Budget" />

<div class="mx-auto flex max-w-5xl flex-col gap-4 2xl:max-w-7xl">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<div>
			<h1 class="text-2xl font-semibold tracking-tight">Budgets · {monthLabel(data.spending.from)}</h1>
			<p class="text-sm text-muted-foreground">
				Each budget repeats every period; here it is checked against {monthLabel(data.spending.from)}.
				{#if data.budgets.length > 0}
					{#if overCount > 0}
						<span class="font-medium text-destructive">{overCount} over budget</span>,
					{/if}
					{data.budgets.length - overCount} within.
				{/if}
			</p>
		</div>
		<div class="flex flex-wrap items-center gap-3">
			<div class="flex items-center gap-1.5">
				<a
					href="/budget?month={data.spending.prevMonth}"
					class="rounded-md border border-border px-2 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
					aria-label="Previous month">←</a
				>
				{#if data.spending.month !== data.spending.thisMonth}
					<a
						href="/budget"
						class="rounded-md border border-border px-2.5 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
						>This month</a
					>
				{/if}
				<a
					href="/budget?month={data.spending.nextMonth}"
					class="rounded-md border border-border px-2 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
					aria-label="Next month">→</a
				>
			</div>
			<Button type="button" onclick={openAdd}>+ Add budget</Button>
		</div>
	</div>

	<section class="rounded-lg border border-border bg-surface">
		<div class="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
			<div>
				<h2 class="font-medium">Spending</h2>
				<p class="text-sm text-muted-foreground">
					Where your money went in {monthLabel(data.spending.from)}. Transfers are left out.
				</p>
			</div>
		</div>
		{#if categorySlices.length === 0}
			<p class="p-4 text-sm text-muted-foreground">No spending in {monthLabel(data.spending.from)}.</p>
		{:else}
			<div class="grid gap-px bg-border lg:grid-cols-2">
				<div class="bg-surface p-4">
					<h3 class="mb-3 text-sm font-medium">By category</h3>
					<SpendingPie slices={categorySlices} label="by category, {monthLabel(data.spending.from)}" />
				</div>
				<div class="bg-surface p-4">
					<h3 class="mb-1 text-sm font-medium">Share of income</h3>
					{#if data.spending.hasGroups}
						<IncomeShareNote
							incomeCents={data.spending.byGroup.incomeCents}
							savedCents={data.spending.byGroup.savedCents}
							overspentCents={data.spending.byGroup.overspentCents}
						/>
						<SpendingPie slices={groupSlices} label="share of income by group, {monthLabel(data.spending.from)}" />
					{:else}
						<p class="text-sm text-muted-foreground">
							Put categories under a parent such as Needs or Wants in
							<a href="/settings/categories" class="text-primary underline underline-offset-2">Settings → Categories</a>,
							and this chart adds them up by parent.
						</p>
					{/if}
				</div>
			</div>
		{/if}
	</section>

	{#if data.budgets.length === 0}
		<div class="rounded-lg border border-dashed border-border bg-surface p-10 text-center">
			<p class="text-sm text-muted-foreground">
				No budgets yet. Add one to set a weekly, monthly, or yearly limit for a category.
			</p>
		</div>
	{:else}
		<!-- Narrow: stacked cards (Brand lock Budgets A / #148). Desktop keeps the table. -->
		<ul class="flex flex-col gap-3 md:hidden">
			{#each data.budgets as b (b.id)}
				{@const tone = progressTone(b.spentCents, b.limit_cents)}
				{@const barPct = progressPct(b.spentCents, b.limit_cents)}
				{@const labelPct = displayPct(b.spentCents, b.limit_cents)}
				<li
					class="rounded-xl border bg-surface p-4 {tone === 'near'
						? 'border-warning/40 bg-gradient-to-b from-warning/15 to-surface'
						: tone === 'over'
							? 'border-destructive/40 bg-gradient-to-b from-destructive/10 to-surface'
							: 'border-border'}"
				>
					<div class="mb-2.5 flex items-center justify-between gap-2">
						<span class="flex min-w-0 items-center gap-2">
							<span
								class="size-2.5 shrink-0 rounded-full"
								style="background: {b.category_color ?? 'transparent'}"
							></span>
							<span class="truncate text-[0.95rem] font-semibold tracking-tight">{b.category_name}</span>
						</span>
						<span
							class="inline-flex shrink-0 items-center rounded-full border border-primary/30 bg-primary/15 px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide text-primary"
						>
							{b.period}
						</span>
					</div>
					<div class="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
						<div
							class="h-full rounded-full {tone === 'over'
								? 'bg-destructive'
								: tone === 'near'
									? 'bg-warning'
									: 'bg-primary'}"
							style="width: {barPct}%"
						></div>
					</div>
					<div class="flex items-baseline justify-between gap-2">
						<div class="min-w-0">
							<div class="text-sm font-medium">
								<a
									href={spentTransactionsHref(b)}
									class="underline decoration-current/40 underline-offset-2 hover:decoration-current {tone === 'over'
										? 'text-destructive'
										: 'text-foreground hover:text-primary'}"
									aria-label="Spent {formatMoney(b.spentCents)} transactions"
								>
									{formatMoney(b.spentCents)}
								</a>
								<span class="font-normal text-muted-foreground"> of {formatMoney(b.limit_cents)}</span>
							</div>
							<div class="mt-0.5 text-xs text-muted-foreground">{periodLabel(b.period, b.from, b.to)}</div>
						</div>
						<span
							class="shrink-0 text-xs font-semibold {tone === 'near'
								? 'text-warning'
								: tone === 'over'
									? 'text-destructive'
									: 'text-muted-foreground'}"
						>
							{labelPct}%
						</span>
					</div>
					<div class="mt-3 flex justify-end gap-3">
						<button type="button" class="text-sm text-primary hover:underline" onclick={() => openEdit(b)}>
							Edit
						</button>
						<form method="POST" action="?/delete" class="inline">
							<input type="hidden" name="id" value={b.id} />
							<button type="submit" class="text-sm text-destructive hover:underline">Delete</button>
						</form>
					</div>
				</li>
			{/each}
		</ul>

		<!-- Desktop / md+: existing table (unchanged behavior). -->
		<div class="galene-scroll-x hidden min-w-0 max-w-full overflow-x-auto rounded-lg border border-border bg-surface md:block">
			<table class="w-full min-w-[760px] text-sm">
				<thead>
					<tr class="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
						<th class="px-4 py-2.5 font-medium">Category</th>
						<th class="px-3 py-2.5 font-medium">Period</th>
						<th class="px-3 py-2.5 text-right font-medium">Limit</th>
						<th class="px-3 py-2.5 text-right font-medium">Spent</th>
						<th class="px-3 py-2.5 text-right font-medium">Remaining</th>
						<th class="w-44 px-3 py-2.5 font-medium">Progress</th>
						<th class="w-24 px-3 py-2.5"></th>
					</tr>
				</thead>
				<tbody>
					{#each data.budgets as b (b.id)}
						{@const over = b.spentCents > b.limit_cents}
						{@const pct = Math.min(100, Math.round((b.spentCents / Math.max(1, b.limit_cents)) * 100))}
						<tr class="border-b border-border last:border-0 hover:bg-muted/40">
							<td class="px-4 py-2.5">
								<span class="flex items-center gap-2">
									<span
										class="size-2.5 shrink-0 rounded-full"
										style="background: {b.category_color ?? 'transparent'}"
									></span>
									<span class="font-medium">{b.category_name}</span>
								</span>
							</td>
							<td class="whitespace-nowrap px-3 py-2.5 capitalize text-muted-foreground">{b.period}</td>
							<td class="whitespace-nowrap px-3 py-2.5 text-right">{formatMoney(b.limit_cents)}</td>
							<td class="whitespace-nowrap px-3 py-2.5 text-right">
								<a
									href={spentTransactionsHref(b)}
									class="font-medium underline decoration-current/40 underline-offset-2 hover:decoration-current {over
										? 'text-destructive'
										: 'text-foreground hover:text-primary'}"
									aria-label="Spent {formatMoney(b.spentCents)} transactions"
								>
									{formatMoney(b.spentCents)}
								</a>
								<span class="block text-xs text-muted-foreground">
									{periodLabel(b.period, b.from, b.to)}
								</span>
							</td>
							<td class="whitespace-nowrap px-3 py-2.5 text-right {over ? 'font-medium text-destructive' : 'text-muted-foreground'}">
								{formatMoney(b.limit_cents - b.spentCents)}
							</td>
							<td class="px-3 py-2.5">
								<div class="h-2 w-full overflow-hidden rounded-full bg-muted">
									<div class="h-full rounded-full {over ? 'bg-destructive' : 'bg-primary'}" style="width: {pct}%"></div>
								</div>
							</td>
							<td class="whitespace-nowrap px-3 py-2.5 text-right">
								<button type="button" class="text-sm text-primary hover:underline" onclick={() => openEdit(b)}>
									Edit
								</button>
								<form id="budget-delete-{b.id}" method="POST" action="?/delete" class="inline">
									<input type="hidden" name="id" value={b.id} />
									<button type="submit" class="ml-2 text-sm text-destructive hover:underline">Delete</button>
								</form>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>

<Dialog
	bind:open={dialogOpen}
	size="md"
	title={editing ? 'Edit budget' : 'Add budget'}
	description={editing ? undefined : 'Set a spending limit for a category.'}
>
	<form id="budget-dialog-form" method="POST" action="?/save" use:enhance={handleSubmit} class="flex flex-col gap-4">
		<div class="flex gap-2" role="radiogroup" aria-label="Budget type">
			<button
				type="button"
				onclick={() => onTypeChange('expense')}
				class="flex-1 rounded-md border px-3 py-2 text-sm font-medium transition-colors {type === 'expense'
					? 'border-primary bg-primary/10 text-primary'
					: 'border-border text-muted-foreground hover:bg-muted'}"
			>
				Expense
			</button>
			<button
				type="button"
				onclick={() => onTypeChange('income')}
				class="flex-1 rounded-md border px-3 py-2 text-sm font-medium transition-colors {type === 'income'
					? 'border-primary bg-primary/10 text-primary'
					: 'border-border text-muted-foreground hover:bg-muted'}"
			>
				Income
			</button>
		</div>

		<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
			<Field label="Limit amount">
				<Input type="text" inputmode="decimal" bind:value={amount} placeholder={centsToInput(0)} required autocomplete="off" />
			</Field>
			<Field label="Period">
				<Select
					bind:value={period}
					items={[
						{ value: 'week', label: 'Week' },
						{ value: 'month', label: 'Month' },
						{ value: 'year', label: 'Year' }
					]}
				/>
			</Field>
		</div>

		<Field label="Category">
			<Combobox
				bind:value={categoryId}
				bind:search={categorySearch}
				items={categoryItems}
				allowCreate
				createLabel="Create category"
				placeholder="Search or create category"
				onselect={(_, label, typed) => {
					categoryCreate = label === null;
					if (label === null) categoryNewName = typed;
				}}
			/>
		</Field>

		{#if form?.error}
			<p class="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{form.error}</p>
		{/if}

	</form>
	{#snippet footer()}
		<div class="flex justify-end gap-2">
			<Button variant="secondary" type="button" onclick={() => (dialogOpen = false)}>Cancel</Button>
			<Button type="submit" form="budget-dialog-form">{editing ? 'Save changes' : 'Add budget'}</Button>
		</div>
	{/snippet}
</Dialog>
