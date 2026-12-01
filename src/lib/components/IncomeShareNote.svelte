<script lang="ts">
	import { formatMoney } from '$lib/utils';

	/** Headline over the group pie: how much of the period's income was saved. */
	let { incomeCents, savedCents, overspentCents }: { incomeCents: number; savedCents: number; overspentCents: number } =
		$props();

	const pct = $derived(incomeCents > 0 ? (savedCents / incomeCents) * 100 : 0);
</script>

<p class="mb-3 text-sm">
	{#if incomeCents <= 0}
		<span class="text-muted-foreground">No income in this period, so the chart shows shares of spending.</span>
	{:else if overspentCents > 0}
		Spent <span class="font-semibold text-destructive">{formatMoney(overspentCents)}</span> more than you earned
		<span class="text-muted-foreground">({formatMoney(incomeCents)}), so the chart shows shares of spending.</span>
	{:else}
		Saved <span class="font-semibold">{pct.toFixed(1)}%</span> of income
		<span class="text-muted-foreground">({formatMoney(savedCents)} of {formatMoney(incomeCents)})</span>
	{/if}
</p>
