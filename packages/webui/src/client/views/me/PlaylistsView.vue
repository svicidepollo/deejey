<script setup lang="ts">
import PlaylistCover from "@/components/music/PlaylistCover.vue";
import { useMeStore } from "@/stores/me";
import { toast } from "@/utils/toasts";
import { formatTime } from "@/utils/format";
import { nextTick, onMounted, ref } from "vue";
import { useRouter } from "vue-router";

const me = useMeStore();
const router = useRouter();
const creating = ref(false);
const name = ref("");
const input = ref<HTMLInputElement | null>(null);

onMounted(() => me.load());

function startCreate() {
	creating.value = true;
	name.value = "";
	nextTick(() => input.value?.focus());
}
async function create() {
	try {
		const p = await me.createPlaylist(name.value.trim() || "New Playlist");
		creating.value = false;
		router.push({ name: "My Playlist", params: { id: p.id } });
	} catch (e: any) {
		toast(e.message, "error");
	}
}
const lovedGradient = "linear-gradient(135deg, #fa2d48, #a1126b)";
const historyGradient = "linear-gradient(135deg, #3a7bd5, #6a3fd0)";
const hours = (s: number) => (s >= 3600 ? `${Math.round(s / 3600)} hr` : formatTime(s));
</script>

<template>
	<div>
		<div class="dj-pagehead">
			<h1 class="dj-page-title">Playlists</h1>
			<div class="dj-pagehead__tools">
				<button class="dj-btn" @click="startCreate"><i class="material-icons" style="font-size: 18px">add</i>New Playlist</button>
			</div>
		</div>
		<p class="dj-meta" style="margin-top: -10px">Your playlists are private: only you can see them.</p>

		<form v-if="creating" class="dj-newpl dj-newpl--page" @submit.prevent="create">
			<input ref="input" v-model="name" type="text" maxlength="100" placeholder="Playlist name" class="dj-newpl__input" />
			<button class="dj-btn">Create</button>
			<button type="button" class="dj-btn dj-btn--ghost" @click="creating = false">Cancel</button>
		</form>

		<div class="dj-plgrid">
			<router-link :to="{ name: 'My Playlist', params: { id: 'loved' } }" class="dj-tile">
				<PlaylistCover :covers="[]" icon="favorite" :gradient="lovedGradient" />
				<div class="dj-tile__title">Loved Songs</div>
				<div class="dj-tile__sub">{{ me.overview?.loved.count ?? 0 }} songs</div>
			</router-link>
			<router-link :to="{ name: 'Recently Played' }" class="dj-tile">
				<PlaylistCover :covers="[]" icon="history" :gradient="historyGradient" />
				<div class="dj-tile__title">Recently Played</div>
				<div class="dj-tile__sub">Your listening history</div>
			</router-link>
			<router-link
				v-for="p in me.playlists"
				:key="p.id"
				:to="{ name: 'My Playlist', params: { id: p.id } }"
				class="dj-tile"
			>
				<PlaylistCover :covers="p.covers" />
				<div class="dj-tile__title">{{ p.name }}</div>
				<div class="dj-tile__sub">
					{{ p.count }} song{{ p.count === 1 ? "" : "s" }}<template v-if="p.duration"> · {{ hours(p.duration) }}</template>
				</div>
			</router-link>
		</div>

		<div v-if="me.loaded && !me.playlists.length" class="dj-empty" style="margin-top: 24px">
			<i class="material-icons">queue_music</i>
			No playlists yet. Make one with <b>New Playlist</b>, or use <b>Add to Playlist…</b> from any song's
			<b>⋯</b> menu.
		</div>
	</div>
</template>

<style>
.dj-newpl--page {
	max-width: 520px;
	padding: 0 0 18px;
}
</style>
