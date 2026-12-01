<script lang="ts">
	import MerchantLogo from '$lib/components/MerchantLogo.svelte';
	import MonthNav from './MonthNav.svelte';
	import { formatMoney } from '$lib/utils';
	import type { DashboardWidgetData } from '$lib/types';

	type Data = Extract<DashboardWidgetData, { kind: 'merchants' }>;
	let { data }: { data: Data } = $props();

	// Bars are relative to the top merchant, so the ranking reads at a glance.
	const max = $derived(Math.max(1, ...data.items.map((m) => m.totalCents)));

	/** That merchant's transactions in the same period. */
	function href(query: string): string {
		const p = new URLSearchParams({ q: query });
		if (data.from) p.set('date_from', data.from);
		if (data.to) p.set('date_to', data.to);
		return `/transactions?${p}`;
	}
</script>

{#if data.period === 'month'}
	<MonthNav month={data.month} thisMonth={data.thisMonth} />
{:else}
	<p class="mb-2 text-xs text-muted-foreground">{data.periodLabel}</p>
{/if}
{#if data.items.length === 0}
	<p class="text-sm text-muted-foreground">No payments to merchants in this period.</p>
{:else}
	<ol class="flex flex-col gap-3">
		{#each data.items as m, i (m.query)}
			<li>
				<a href={href(m.query)} class="group block min-w-0">
					<div class="mb-1 flex min-w-0 items-center gap-2 text-sm">
						<span class="w-4 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{i + 1}</span>
						<MerchantLogo logoId={m.logoId} name={m.merchant} />
						<span class="min-w-0 flex-1 truncate group-hover:underline">{m.merchant}</span>
						<span class="shrink-0 font-medium tabular-nums">{formatMoney(m.totalCents)}</span>
					</div>
					<div class="ml-14 flex items-center gap-2">
						<div class="h-2 flex-1 overflow-hidden rounded-full bg-muted">
							<div class="h-full rounded-full bg-primary" style="width: {(m.totalCents / max) * 100}%"></div>
						</div>
						<span class="w-20 shrink-0 text-right text-xs text-muted-foreground"
							>{m.count} {m.count === 1 ? 'payment' : 'payments'}</span
						>
					</div>
				</a>
			</li>
		{/each}
	</ol>
{/if}
