<script lang="ts">
	import { enhance } from '$app/forms';
	import DemoReadonlyBanner from '$lib/components/DemoReadonlyBanner.svelte';
	import MerchantLogo from '$lib/components/MerchantLogo.svelte';
	import Title from '$lib/components/Title.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import Dialog from '$lib/components/ui/Dialog.svelte';
	import Field from '$lib/components/ui/Field.svelte';
	import Input from '$lib/components/ui/Input.svelte';
	import { watchFormToast } from '$lib/formToast.svelte';
	import { logoPngFromFile } from '$lib/logoImage';
	import { normalizeMerchant } from '$lib/merchantNormalize';
	import type { SubmitFunction } from '@sveltejs/kit';

	type Logo = { id: number; brand: string; patterns: string[]; updated_at: string };
	type Merchant = { name: string; key: string; count: number };

	let {
		form,
		data
	}: {
		form: { error?: string | null; message?: string | null } | undefined;
		data: { logos: Logo[]; merchants: Merchant[]; demo: boolean };
	} = $props();

	// Same matching as everywhere logos show: the merchant contains a pattern.
	const matches = (patterns: string[], key: string) => patterns.some((p) => key.includes(normalizeMerchant(p)));
	const logoFor = (key: string) => data.logos.find((l) => matches(l.patterns, key)) ?? null;
	const missing = $derived(data.merchants.filter((m) => !logoFor(m.key)));
	const matchCount = (l: Logo) => data.merchants.filter((m) => matches(l.patterns, m.key)).length;

	// --- Add / edit dialog ---
	let dialogOpen = $state(false);
	let editing = $state<Logo | null>(null);
	let brand = $state('');
	let patternsText = $state('');
	let image = $state<Blob | null>(null);
	let preview = $state<string | null>(null);
	let imageError = $state('');

	const draftPatterns = $derived(
		patternsText
			.split(/[\n,]/)
			.map(normalizeMerchant)
			.filter((p) => p.length >= 2)
	);
	const draftMatches = $derived(data.merchants.filter((m) => matches(draftPatterns, m.key)));

	function setPreview(blob: Blob | null) {
		if (preview) URL.revokeObjectURL(preview);
		preview = blob ? URL.createObjectURL(blob) : null;
	}

	function openFor(merchant: Merchant | null, logo: Logo | null = null) {
		editing = logo;
		brand = logo?.brand ?? merchant?.name ?? '';
		patternsText = logo ? logo.patterns.join('\n') : (merchant?.key ?? '');
		image = null;
		imageError = '';
		setPreview(null);
		dialogOpen = true;
	}

	async function onPick(e: Event) {
		const file = (e.currentTarget as HTMLInputElement).files?.[0];
		imageError = '';
		if (!file) return;
		try {
			image = await logoPngFromFile(file);
			setPreview(image);
		} catch {
			image = null;
			setPreview(null);
			imageError = 'Could not read that image. Try a PNG or JPEG.';
		}
	}

	const handleSubmit: SubmitFunction = ({ formData, cancel }) => {
		if (!editing && !image) {
			imageError = 'Choose an image for the new logo.';
			cancel();
			return;
		}
		formData.set('id', editing ? String(editing.id) : '');
		formData.set('brand', brand);
		formData.set('patterns', patternsText);
		if (image) formData.set('image', image, 'logo.png');
		else formData.delete('image');
		return async ({ result, update }) => {
			await update();
			if (result.type === 'success' && !result.data?.error) dialogOpen = false;
		};
	};

	watchFormToast(() => form);
</script>

<Title title="Merchant logos" />

<div class="settings-stack mx-auto max-w-3xl 2xl:max-w-5xl">
	<a href="/settings" class="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
		>← Back to Settings</a
	>
	<div class="flex flex-wrap items-center justify-between gap-3">
		<div>
			<h1 class="text-2xl font-semibold tracking-tight">Merchant logos</h1>
			<p class="text-sm text-muted-foreground">
				Shown beside merchants in Transactions and on Home. Stored in Galene, never fetched from other sites.
			</p>
		</div>
		<Button type="button" onclick={() => openFor(null)} disabled={data.demo}>+ Add logo</Button>
	</div>

	<DemoReadonlyBanner demo={data.demo} feature="Logo uploads" />

	<section class="rounded-lg border border-border bg-surface">
		<div class="border-b border-border px-4 py-3">
			<h2 class="font-medium">Merchants without a logo</h2>
			<p class="text-sm text-muted-foreground">Most transactions first. Add a logo and every matching merchant gets it.</p>
		</div>
		{#if missing.length === 0}
			<p class="p-4 text-sm text-muted-foreground">Every merchant has a logo.</p>
		{:else}
			<ul class="divide-y divide-border">
				{#each missing as m (m.key)}
					<li class="flex items-center gap-3 px-4 py-2.5">
						<MerchantLogo name={m.name} size="size-8" />
						<div class="min-w-0 flex-1">
							<p class="truncate text-sm font-medium">{m.name}</p>
							<p class="text-xs text-muted-foreground">{m.count} {m.count === 1 ? 'transaction' : 'transactions'}</p>
						</div>
						<Button variant="secondary" size="sm" type="button" onclick={() => openFor(m)} disabled={data.demo}
							>Add logo</Button
						>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<section class="rounded-lg border border-border bg-surface">
		<div class="border-b border-border px-4 py-3">
			<h2 class="font-medium">Logos</h2>
			<p class="text-sm text-muted-foreground">
				A merchant gets a logo when its name contains one of the logo’s names, like a rule.
			</p>
		</div>
		{#if data.logos.length === 0}
			<p class="p-4 text-sm text-muted-foreground">No logos yet.</p>
		{:else}
			<ul class="divide-y divide-border">
				{#each data.logos as l (l.id)}
					{@const n = matchCount(l)}
					<li class="flex items-center gap-3 px-4 py-2.5">
						<MerchantLogo logoId={l.id} name={l.brand} size="size-8" />
						<div class="min-w-0 flex-1">
							<p class="truncate text-sm font-medium">{l.brand}</p>
							<p class="truncate text-xs text-muted-foreground" title={l.patterns.join(', ')}>
								{l.patterns.join(' · ')} — {n === 0 ? 'no merchants yet' : `${n} ${n === 1 ? 'merchant' : 'merchants'}`}
							</p>
						</div>
						<Button variant="ghost" size="sm" type="button" onclick={() => openFor(null, l)} disabled={data.demo}
							>Edit</Button
						>
						<form
							method="POST"
							action="?/delete"
							use:enhance={({ cancel }) => {
								if (!confirm(`Delete the ${l.brand} logo?`)) cancel();
							}}
						>
							<input type="hidden" name="id" value={l.id} />
							<Button variant="ghost" size="sm" type="submit" disabled={data.demo}>Delete</Button>
						</form>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
</div>

<Dialog bind:open={dialogOpen} size="md" title={editing ? 'Edit logo' : 'Add logo'}>
	<form
		id="logo-dialog-form"
		method="POST"
		action="?/save"
		enctype="multipart/form-data"
		use:enhance={handleSubmit}
		class="flex flex-col gap-4"
	>
		<div class="flex items-center gap-4">
			{#if preview}
				<img src={preview} alt="" class="size-16 shrink-0 rounded-lg bg-white object-contain p-1 ring-1 ring-border" />
			{:else}
				<MerchantLogo logoId={editing?.id} name={brand} size="size-16" />
			{/if}
			<label class="flex min-w-0 flex-1 flex-col gap-1 text-sm">
				<span class="text-muted-foreground">{editing ? 'Replace image (optional)' : 'Image'}</span>
				<input
					type="file"
					name="image"
					accept="image/*"
					onchange={onPick}
					class="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary-foreground"
				/>
				<span class="text-xs text-muted-foreground">Any image; it’s scaled to a small square PNG before upload.</span>
			</label>
		</div>
		{#if imageError}
			<p class="text-sm text-destructive">{imageError}</p>
		{/if}

		<Field label="Brand">
			<Input bind:value={brand} required maxlength={60} autocomplete="off" />
		</Field>

		<Field
			label="Merchant names to match"
			hint="One per line. A merchant matches when its name contains one of these (case and spacing don’t matter)."
		>
			<textarea
				bind:value={patternsText}
				rows="3"
				required
				class="w-full rounded-md border border-input bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/30"
			></textarea>
		</Field>
		<p class="-mt-2 text-xs text-muted-foreground">
			{#if draftMatches.length === 0}
				Matches none of your merchants yet.
			{:else}
				Matches {draftMatches.length}: {draftMatches
					.slice(0, 4)
					.map((m) => m.name)
					.join(' · ')}{draftMatches.length > 4 ? ' …' : ''}
			{/if}
		</p>

		{#if form?.error}
			<p class="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{form.error}</p>
		{/if}
	</form>
	{#snippet footer()}
		<div class="flex justify-end gap-2">
			<Button variant="secondary" type="button" onclick={() => (dialogOpen = false)}>Cancel</Button>
			<Button type="submit" form="logo-dialog-form">{editing ? 'Save changes' : 'Add logo'}</Button>
		</div>
	{/snippet}
</Dialog>
