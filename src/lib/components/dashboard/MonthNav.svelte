<script lang="ts">
	import { monthLabel } from '$lib/utils';

	/**
	 * Previous / next month for Home. The month lives in the URL (?month=), so
	 * every widget follows it together: Month, Top merchants, Needs & wants,
	 * Budgets, and the highlighted Spending trends bar.
	 */
	let { month, thisMonth }: { month: string; thisMonth: string } = $props();

	function shift(m: string, by: number): string {
		const [y, mo] = m.split('-').map(Number);
		const d = new Date(y, mo - 1 + by, 1);
		return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
	}
	const href = (m: string) => (m === thisMonth ? '/' : `/?month=${m}`);
	const linkClass = 'rounded-md border border-border px-2 py-0.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground';
</script>

<div class="mb-2 flex items-center justify-between gap-2">
	<a href={href(shift(month, -1))} class={linkClass} data-sveltekit-noscroll aria-label="Previous month">←</a>
	<span class="flex items-center gap-2 text-sm font-medium">
		{monthLabel(`${month}-01`)}
		{#if month !== thisMonth}
			<a href="/" class="text-xs font-normal text-primary hover:underline" data-sveltekit-noscroll>This month</a>
		{/if}
	</span>
	<a href={href(shift(month, 1))} class={linkClass} data-sveltekit-noscroll aria-label="Next month">→</a>
</div>
