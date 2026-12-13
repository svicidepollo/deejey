/**
 * Deejey: hook that lets the host application tell the downloader that a
 * track already exists in the user's music library, so it is not downloaded
 * again. The checker returns the path of the owned file, or null.
 */
export interface OwnedTrackQuery {
	id: number | string;
	title: string;
	artist: string;
	album?: string;
	isrc?: string;
	duration?: number;
}

export type OwnedTrackChecker = (track: OwnedTrackQuery) => string | null;

let checker: OwnedTrackChecker | null = null;

export function setOwnedTrackChecker(fn: OwnedTrackChecker | null) {
	checker = fn;
}

export function findOwnedTrack(track: OwnedTrackQuery): string | null {
	if (!checker) return null;
	try {
		return checker(track);
	} catch {
		return null;
	}
}
