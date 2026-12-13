<script setup lang="ts">
/** The song menu ("…"): a bottom sheet on phones, a small card on desktop. */
import DjArtwork from "@/components/player/DjArtwork.vue";
import DjIcon from "@/components/player/DjIcon.vue";
import { useAuthStore } from "@/stores/auth";
import { useLibraryStore } from "@/stores/library";
import { useMeStore } from "@/stores/me";
import { usePlayerStore } from "@/stores/player";
import { sendAddToQueue } from "@/utils/downloads";
import { toast } from "@/utils/toasts";
import { computed, onBeforeUnmount, onMounted } from "vue";
import { useRouter } from "vue-router";

const me = useMeStore();
const player = usePlayerStore();
const library = useLibraryStore();
const auth = useAuthStore();
const router = useRouter();

const m = computed(() => me.menu);
const t = computed(() => me.menu?.track ?? null);
const close = () => (me.menu = null);

function run(fn: () => void) {
	fn();
	close();
}

const actions = computed(() => {
	const tr = t.value;
	if (!tr) return [];
	const list: { icon: string; label: string; danger?: boolean; fn: () => void }[] = [
		{ icon: "playlist_play", label: "Play Next", fn: () => (player.playNext(tr), toast(`“${tr.title}” plays next`, "playlist_play")) },
		{ icon: "queue_music", label: "Add to Queue", fn: () => (player.addToQueue(tr), toast(`Added “${tr.title}” to the queue`, "queue_music")) },
		{
			icon: me.isLoved(tr.key) ? "favorite" : "favorite_border",
			label: me.isLoved(tr.key) ? "Remove from Loved" : "Love",
			fn: () => me.toggleLove(tr),
		},
		{ icon: "playlist_add", label: "Add to Playlist…", fn: () => me.openPicker([tr]) },
	];
	if (m.value?.playlistId && m.value.onRemove) {
		const cb = m.value.onRemove;
		list.push({ icon: "remove_circle_outline", label: "Remove from This Playlist", fn: cb });
	}
	if (tr.libAlbumId)
		list.push({ icon: "album", label: "Go to Album", fn: () => router.push({ name: "Library Album", params: { id: tr.libAlbumId } }) });
	else if (tr.deezerAlbumId)
		list.push({ icon: "album", label: "Go to Album", fn: () => router.push({ name: "Album", params: { id: tr.deezerAlbumId } }) });
	if (tr.deezerArtistId)
		list.push({ icon: "person", label: "Go to Artist", fn: () => router.push({ name: "Artist", params: { id: tr.deezerArtistId } }) });
	if (tr.kind === "preview" && tr.deezerId)
		list.push({
			icon: "download",
			label: "Download to Library",
			fn: () => (sendAddToQueue(`https://www.deezer.com/track/${tr.deezerId}`), toast(`Downloading “${tr.title}”`, "download")),
		});
	if (tr.libId) list.push({ icon: "info_outline", label: "Get Info", fn: () => library.openInfo(tr.libId!) });
	if (m.value?.recommended && tr.deezerId)
		list.push({ icon: "thumb_down_off_alt", label: "Not Interested", fn: () => me.dismiss(tr.deezerId!) });
	if (tr.libId && auth.canDelete)
		list.push({
			icon: "delete_outline",
			label: "Delete from Drive",
			danger: true,
			fn: () => library.deleteTracks([{ id: tr.libId!, title: tr.title, artist: tr.artist }]),
		});
	return list;
});

function onKey(e: KeyboardEvent) {
	if (e.key === "Escape" && me.menu) close();
}
onMounted(() => window.addEventListener("keydown", onKey));
onBeforeUnmount(() => window.removeEventListener("keydown", onKey));
</script>

<template>
	<Transition name="dj-sheet">
		<div v-if="t" class="dj-sheet" @click.self="close">
			<div class="dj-sheet__card" role="menu" :aria-label="`Options for ${t.title}`">
				<div class="dj-sheet__grip"></div>
				<div class="dj-sheet__head">
					<DjArtwork :src="t.cover" radius="6px" class="dj-sheet__art" :lazy="false" />
					<div class="dj-sheet__text">
						<div class="truncate dj-sheet__title">{{ t.title }}</div>
						<div class="truncate dj-sheet__sub">{{ t.artist }}<template v-if="t.album"> · {{ t.album }}</template></div>
					</div>
					<button class="dj-iconbtn dj-iconbtn--sm" title="Close" @click="close"><DjIcon name="close" :size="18" /></button>
				</div>
				<button
					v-for="a in actions"
					:key="a.label"
					class="dj-sheet__item"
					:class="{ 'is-danger': a.danger }"
					role="menuitem"
					@click="run(a.fn)"
				>
					<i class="material-icons">{{ a.icon }}</i>
					<span>{{ a.label }}</span>
				</button>
			</div>
		</div>
	</Transition>
</template>
