<script lang="ts">
	import IncomeShareNote from '$lib/components/IncomeShareNote.svelte';
	import SpendingPie from '$lib/components/SpendingPie.svelte';
	import type { DashboardWidgetData } from '$lib/types';

	type Data = Extract<DashboardWidgetData, { kind: 'groups' }>;
	let { data }: { data: Data } = $props();
</script>

<p class="mb-2 text-xs text-muted-foreground">{data.periodLabel}</p>
{#if !data.hasGroups}
	<p class="text-sm text-muted-foreground">
		Put categories under a parent such as Needs or Wants in
		<a href="/settings/categories" class="text-primary underline underline-offset-2">Settings → Categories</a>
		to see spending split by group.
	</p>
{:else if data.slices.length === 0}
	<p class="text-sm text-muted-foreground">No spending in this period.</p>
{:else}
	<IncomeShareNote incomeCents={data.incomeCents} savedCents={data.savedCents} overspentCents={data.overspentCents} />
	<SpendingPie slices={data.slices} label="share of income by group, {data.periodLabel}" size="size-32" />
{/if}
