import { error } from '@sveltejs/kit';
import { getLogo } from '$lib/server/merchantLogos';

/**
 * One merchant logo from the database. Owner or viewer only (a viewer sees
 * the owner's logos). The image is inert: no sniffing, and a CSP that would
 * stop any script if the file were ever opened directly.
 */
export function GET({ params, locals, request }) {
	if (!locals.user) error(401, 'Not authenticated');
	const id = Number(params.id);
	const logo = Number.isInteger(id) ? getLogo(locals.user.id, id) : null;
	if (!logo) error(404, 'Logo not found');
	const etag = `"${id}-${logo.updated_at.replace(/\D/g, '')}"`;
	const headers = {
		'Content-Type': logo.mime,
		// Revalidate each time (a 304 is cheap) so a replaced logo shows at once.
		'Cache-Control': 'private, no-cache',
		ETag: etag,
		'X-Content-Type-Options': 'nosniff',
		'Content-Security-Policy': "default-src 'none'; sandbox"
	};
	if (request.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers });
	// A copy typed over a plain ArrayBuffer, which is what Response accepts.
	return new Response(new Uint8Array(logo.data), { headers });
}
