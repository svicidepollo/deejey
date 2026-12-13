/**
 * Text normalisation used to decide whether a Deezer track and a file on disk
 * are "the same song". Tags written by different tools disagree on things like
 * "feat." credits, remaster suffixes and punctuation, so we strip those.
 */

const VERSION_NOISE =
	/\s*[([][^)\]]*\b(feat\.?|ft\.?|featuring|with|remaster(ed)?|\d{4} remaster|deluxe|explicit|clean|album version|single version|original mix|mono|stereo|bonus track)\b[^)\]]*[)\]]/gi;

export function stripAccents(s: string) {
	return s.normalize("NFKD").replace(/[̀-ͯ]/g, "");
}

export function normTitle(s: string | undefined | null): string {
	if (!s) return "";
	return stripAccents(String(s))
		.toLowerCase()
		.replace(VERSION_NOISE, "")
		.replace(/\s+-\s+(\d{4}\s+)?remaster(ed)?.*$/i, "")
		.replace(/\s+(feat\.?|ft\.?|featuring)\s+.*$/i, "")
		.replace(/&/g, " and ")
		.replace(/[^a-z0-9Ѐ-ӿ぀-ヿ一-鿿]+/g, " ")
		.trim();
}

export function normArtist(s: string | undefined | null): string {
	if (!s) return "";
	return stripAccents(String(s))
		.toLowerCase()
		.replace(/^the\s+/, "")
		.replace(/&/g, " and ")
		.replace(/[^a-z0-9Ѐ-ӿ぀-ヿ一-鿿]+/g, " ")
		.trim();
}

const ARTIST_SPLIT = /\s*(?:,|;|\/|\s&\s|\sx\s|\sfeat\.?\s|\sft\.?\s|\sfeaturing\s|\swith\s|\svs\.?\s)\s*/i;

/** Splits "A, B & C feat. D" into ["A","B","C","D"] */
export function splitArtists(s: string | undefined | null): string[] {
	if (!s) return [];
	return String(s)
		.split(ARTIST_SPLIT)
		.map((a) => a.trim())
		.filter(Boolean);
}

export function primaryArtist(s: string | undefined | null): string {
	return splitArtists(s)[0] ?? "";
}

export function normAlbum(s: string | undefined | null): string {
	if (!s) return "";
	return normTitle(
		String(s).replace(
			/\s*[([][^)\]]*\b(edition|version|anniversary|expanded|special)\b[^)\]]*[)\]]/gi,
			""
		)
	);
}

export function normIsrc(s: string | undefined | null): string {
	if (!s) return "";
	return String(s).toUpperCase().replace(/[^A-Z0-9]/g, "");
}
