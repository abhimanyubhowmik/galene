/**
 * Settings → Merchant logos: turn the image someone picked into a small
 * square PNG in the browser, so the server only ever stores plain PNGs of a
 * few KB. Anything the browser can show works (PNG, JPEG, WebP, GIF, ICO,
 * SVG); an SVG is drawn to pixels here, so no SVG is ever stored or served.
 */

export const LOGO_SIZE = 128;

export async function logoPngFromFile(file: File): Promise<Blob> {
	const url = URL.createObjectURL(file);
	try {
		const img = new Image();
		img.src = url;
		await img.decode();
		// An SVG without width/height reports 0; draw it at full size.
		const w = img.naturalWidth || LOGO_SIZE;
		const h = img.naturalHeight || LOGO_SIZE;
		const scale = Math.min(LOGO_SIZE / w, LOGO_SIZE / h);
		const canvas = document.createElement('canvas');
		canvas.width = LOGO_SIZE;
		canvas.height = LOGO_SIZE;
		const ctx = canvas.getContext('2d');
		if (!ctx) throw new Error('This browser cannot draw images.');
		ctx.imageSmoothingQuality = 'high';
		ctx.drawImage(img, (LOGO_SIZE - w * scale) / 2, (LOGO_SIZE - h * scale) / 2, w * scale, h * scale);
		return await new Promise<Blob>((resolve, reject) =>
			canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not convert the image.'))), 'image/png')
		);
	} finally {
		URL.revokeObjectURL(url);
	}
}
