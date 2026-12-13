const base = () => (location as any).base ?? "/";

export const apiUrl = (path: string) => `${base()}api/${path.replace(/^\//, "")}`;

export const libraryStreamUrl = (id: string) => apiUrl(`library/stream/${id}`);

export const libraryCoverUrl = (id: string) => apiUrl(`library/cover/${id}`);

export const previewUrl = (url: string) => apiUrl(`preview?url=${encodeURIComponent(url)}`);

/** Swap a Deezer cover URL size, e.g. 56x56 -> 1000x1000 */
export function deezerCoverSize(url: string | undefined, size: number) {
	if (!url) return url;
	return url.replace(/\/\d+x\d+-/, `/${size}x${size}-`);
}

export async function postJson<T = any>(path: string, body: unknown): Promise<T> {
	const res = await fetch(apiUrl(path), {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
	});
	if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
	return res.json();
}

export async function getJson<T = any>(path: string, params: Record<string, any> = {}): Promise<T> {
	const qs = new URLSearchParams();
	for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
	const res = await fetch(apiUrl(path) + (qs.toString() ? `?${qs}` : ""));
	if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
	return res.json();
}
