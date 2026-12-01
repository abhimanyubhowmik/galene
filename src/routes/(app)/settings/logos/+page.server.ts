import { fail } from '@sveltejs/kit';
import { isDemoMode } from '$lib/server/demoMode';
import {
	MAX_LOGO_BYTES,
	deleteLogo,
	distinctMerchants,
	listLogos,
	parsePatterns,
	saveLogo
} from '$lib/server/merchantLogos';

export function load({ locals }) {
	const userId = locals.user!.id;
	return { logos: listLogos(userId), merchants: distinctMerchants(userId), demo: isDemoMode() };
}

export const actions = {
	save: async ({ request, locals }) => {
		const form = await request.formData();
		const id = form.get('id') ? parseInt(String(form.get('id')), 10) : null;
		const brand = String(form.get('brand') ?? '').trim();
		if (!brand || brand.length > 60) return fail(400, { error: 'Brand name is required (up to 60 characters).' });
		const patterns = parsePatterns(String(form.get('patterns') ?? ''));
		if (patterns.length === 0) {
			return fail(400, { error: 'Add at least one merchant name to match (two characters or more).' });
		}
		const file = form.get('image');
		let png: Uint8Array | null = null;
		if (file instanceof File && file.size > 0) {
			if (file.size > MAX_LOGO_BYTES) return fail(400, { error: 'The image is too large.' });
			png = new Uint8Array(await file.arrayBuffer());
		}
		try {
			saveLogo(locals.user!.id, id, { brand, patterns, png });
		} catch (e) {
			const message = e instanceof Error ? e.message : '';
			return fail(400, {
				error: /UNIQUE/.test(message) ? 'There is already a logo with this brand name.' : message || 'Could not save.'
			});
		}
		return { ok: true, message: id ? 'Logo updated.' : 'Logo added.' };
	},

	delete: async ({ request, locals }) => {
		const id = parseInt(String((await request.formData()).get('id') ?? ''), 10);
		if (!Number.isFinite(id)) return fail(400, { error: 'Logo not found.' });
		deleteLogo(locals.user!.id, id);
		return { ok: true, message: 'Logo deleted.' };
	}
};
