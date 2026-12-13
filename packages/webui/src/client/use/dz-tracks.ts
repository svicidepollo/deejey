import { useLibraryStore } from "@/stores/library";
import { dzToPlayer, type DzTrack } from "@/stores/me";
import type { PlayerTrack } from "@/stores/player";
import { computed, watch, type Ref } from "vue";

/**
 * Deezer catalogue songs -> playable tracks. Songs that are already in the
 * library play the full local file instead of the 30-second preview.
 */
export function useDzPlayable(list: Ref<DzTrack[] | undefined | null>) {
	const library = useLibraryStore();
	watch(
		list,
		(l) =>
			l?.length &&
			library.matchTracks(l.map((t) => ({ key: t.id, title: t.title, artist: t.artist.name, duration: t.duration }))),
		{ immediate: true }
	);
	return computed<PlayerTrack[]>(() => (list.value ?? []).map((t) => dzToPlayer(t, library.ownedTrackId(t.id))));
}
