<template>
	<span hidden></span>
</template>

<script setup lang="ts">
/**
 * Deejey: bridges the legacy deemix "preview" events (emitted by Charts,
 * Favorites, Search…) to the new player, so every play button in the app goes
 * through the same queue, equalizer and lyrics.
 */
import { useLibraryStore } from "@/stores/library";
import { fromDeezerTrack, usePlayerStore } from "@/stores/player";
import { emitter } from "@/utils/emitter";
import { onBeforeUnmount, onMounted } from "vue";

const player = usePlayerStore();
const library = useLibraryStore();

function playPausePreview(e: MouseEvent) {
	e.preventDefault();
	e.stopPropagation();
	const el = e.currentTarget as HTMLElement | null;
	if (!el) return;
	const ds = el.dataset;
	const url = ds.preview;
	if (!url && !ds.trackId) return;

	const track = fromDeezerTrack(
		{
			id: ds.trackId,
			preview: url,
			title: ds.title ?? "Preview",
			artist: { name: ds.artist ?? "", id: ds.artistId },
			album: { title: ds.album, cover_medium: ds.cover, id: ds.albumId },
			duration: ds.duration,
		},
		library.ownedTrackId(ds.trackId)
	);
	player.playTrack(track);
}

const noop = () => {};

onMounted(() => {
	emitter.on("trackPreview:playPausePreview", playPausePreview);
	emitter.on("trackPreview:previewMouseEnter", noop);
	emitter.on("trackPreview:previewMouseLeave", noop);
});

onBeforeUnmount(() => {
	emitter.off("trackPreview:playPausePreview", playPausePreview);
});
</script>
