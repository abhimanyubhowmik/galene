<script lang="ts">
	/**
	 * A merchant's logo (from /logos, stored in Galene), or its initial on a
	 * neutral tile so rows still line up when there's no logo.
	 */
	let { logoId, name, size = 'size-6' }: { logoId?: number | null; name?: string | null; size?: string } = $props();

	const initial = $derived(
		(name ?? '')
			.trim()
			.replace(/^[^\p{L}\p{N}]+/u, '')
			.charAt(0)
			.toUpperCase()
	);
</script>

{#if logoId}
	<img
		src="/logos/{logoId}"
		alt=""
		loading="lazy"
		class="{size} shrink-0 rounded-md bg-white object-contain p-0.5 ring-1 ring-border"
	/>
{:else}
	<span
		class="{size} inline-flex shrink-0 items-center justify-center rounded-md bg-muted text-[0.65rem] font-semibold text-muted-foreground"
		aria-hidden="true">{initial || '·'}</span
	>
{/if}
