<script lang="ts">
	import { formatMoney } from '$lib/utils';
	import { formatPct, pieArcs, type SpendingSlice } from '$lib/spendingPie';

	let {
		slices,
		label,
		size = 'size-52'
	}: {
		slices: SpendingSlice[];
		/** Read by screen readers after "Spending", e.g. "by group, October 2026". */
		label: string;
		/** Tailwind size class for the pie (the Home widget draws it smaller). */
		size?: string;
	} = $props();

	const VIEW = 220;
	const R = VIEW / 2 - 2;
	const arcs = $derived(pieArcs(slices, VIEW / 2, VIEW / 2, R));
	const total = $derived(slices.reduce((s, x) => s + x.cents, 0));

	// Hovering a wedge or its legend row highlights both.
	let active = $state<string | null>(null);
</script>

<!-- Pie beside the table when there is room for both, stacked when not. -->
<div class="@container">
	<div class="flex flex-col items-center gap-5 @lg:flex-row @lg:items-start">
		<svg
			viewBox="0 0 {VIEW} {VIEW}"
			class="{size} shrink-0"
			role="img"
			aria-label="Spending {label}: {arcs.map((a) => `${a.slice.name} ${formatPct(a.pct)}`).join(', ')}"
		>
			{#each arcs as arc (arc.slice.key)}
				{@const dim = active !== null && active !== arc.slice.key}
				{#if arc.slice.href}
					<a
						href={arc.slice.href}
						onpointerenter={() => (active = arc.slice.key)}
						onpointerleave={() => (active = null)}
						onfocus={() => (active = arc.slice.key)}
						onblur={() => (active = null)}
					>
						<path
							d={arc.d}
							fill={arc.slice.color}
							stroke="var(--color-surface)"
							stroke-width="2"
							stroke-linejoin="round"
							class="transition-opacity"
							opacity={dim ? 0.35 : 1}
						>
							<title>{arc.slice.name}: {formatMoney(arc.slice.cents)} ({formatPct(arc.pct)})</title>
						</path>
					</a>
				{:else}
					<path
						d={arc.d}
						fill={arc.slice.color}
						stroke="var(--color-surface)"
						stroke-width="2"
						stroke-linejoin="round"
						class="transition-opacity"
						opacity={dim ? 0.35 : 1}
					>
						<title>{arc.slice.name}: {formatMoney(arc.slice.cents)} ({formatPct(arc.pct)})</title>
					</path>
				{/if}
			{/each}
		</svg>

		<!-- Legend doubles as the table view: every slice with its amount and share. -->
		<!-- Fixed layout: amounts and shares get set widths, names take the rest. -->
		<table class="w-full min-w-0 table-fixed text-sm @lg:flex-1">
			<colgroup><col /><col class="w-24" /><col class="w-14" /></colgroup>
			<thead class="sr-only">
				<tr><th>Category</th><th>Spent</th><th>Share</th></tr>
			</thead>
			<tbody>
				{#each arcs as arc (arc.slice.key)}
					<tr
						class="transition-colors {active === arc.slice.key ? 'bg-muted' : ''}"
						onpointerenter={() => (active = arc.slice.key)}
						onpointerleave={() => (active = null)}
					>
						<td class="py-1.5 pl-1.5 pr-2" title={arc.slice.name}>
							<span class="flex min-w-0 items-center gap-2">
								<span class="size-2.5 shrink-0 rounded-full" style="background: {arc.slice.color}"></span>
								{#if arc.slice.href}
									<a href={arc.slice.href} class="truncate hover:underline">{arc.slice.name}</a>
								{:else}
									<span class="truncate">{arc.slice.name}</span>
								{/if}
							</span>
						</td>
						<td class="whitespace-nowrap py-1.5 pr-2 text-right font-medium tabular-nums">{formatMoney(arc.slice.cents)}</td>
						<td class="whitespace-nowrap py-1.5 pr-1.5 text-right tabular-nums text-muted-foreground">{formatPct(arc.pct)}</td>
					</tr>
					<!-- What "Other" holds, so no category is hidden by the fold. -->
					{#each arc.slice.children ?? [] as child (child.key)}
						<tr class="text-xs text-muted-foreground">
							<td class="py-1 pl-6 pr-2" title={child.name}>
								{#if child.href}
									<a href={child.href} class="block truncate hover:underline">{child.name}</a>
								{:else}
									<span class="block truncate">{child.name}</span>
								{/if}
							</td>
							<td class="whitespace-nowrap py-1 pr-2 text-right tabular-nums">{formatMoney(child.cents)}</td>
							<td class="whitespace-nowrap py-1 pr-1.5 text-right tabular-nums">{formatPct((child.cents / total) * 100)}</td>
						</tr>
					{/each}
				{/each}
			</tbody>
			<tfoot>
				<tr class="border-t border-border">
					<td class="py-1.5 pl-1.5 font-medium">Total</td>
					<td class="whitespace-nowrap py-1.5 pr-2 text-right font-semibold tabular-nums">{formatMoney(total)}</td>
					<td></td>
				</tr>
			</tfoot>
		</table>
	</div>
</div>
