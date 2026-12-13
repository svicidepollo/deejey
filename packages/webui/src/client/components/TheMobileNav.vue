<script setup lang="ts">
/** Phones only: mini-player + bottom tab bar (the desktop player bar and sidebar are hidden) */
import DjArtwork from "@/components/player/DjArtwork.vue";
import DjIcon from "@/components/player/DjIcon.vue";
import { useAppInfoStore } from "@/stores/appInfo";
import { useMeStore } from "@/stores/me";
import { usePlayerStore } from "@/stores/player";
import { computed } from "vue";
import { useRoute } from "vue-router";

const player = usePlayerStore();
const me = useMeStore();
const appInfo = useAppInfoStore();
const route = useRoute();
const cur = computed(() => player.current);

const tabs = [
	{ name: "Home", label: "Home", icon: "home", match: (n: string) => n === "Home" },
	{
		name: "Charts",
		label: "Browse",
		icon: "explore",
		match: (n: string) => ["Charts", "Genre", "Search", "Album", "Artist", "Playlist", "Spotify Playlist"].includes(n),
	},
	{ name: "Library Albums", label: "Library", icon: "library_music", match: (n: string) => n.startsWith("Library") },
	{
		name: "My Playlists",
		label: "Playlists",
		icon: "queue_music",
		match: (n: string) => ["My Playlists", "My Playlist", "Recently Played"].includes(n),
	},
];
const routeName = computed(() => String(route.name ?? ""));
</script>

<template>
	<nav class="dj-mnav" aria-label="Main">
		<div v-if="cur" class="dj-mini" role="button" aria-label="Open Now Playing" @click="player.openNowPlaying()">
			<DjArtwork :src="cur.cover" radius="6px" class="dj-mini__art" :lazy="false" />
			<div class="dj-mini__text">
				<div class="dj-mini__title truncate">
					{{ cur.title }}<span v-if="cur.kind === 'preview'" class="dj-mini__badge">Preview</span>
				</div>
				<div class="dj-mini__sub truncate">{{ cur.artist }}</div>
			</div>
			<button
				class="dj-mini__btn"
				:class="{ 'is-on': me.isLoved(cur.key) }"
				:aria-label="me.isLoved(cur.key) ? 'Remove from Loved Songs' : 'Love'"
				@click.stop="me.toggleLove(cur)"
			>
				<i class="material-icons">{{ me.isLoved(cur.key) ? "favorite" : "favorite_border" }}</i>
			</button>
			<button class="dj-mini__btn" :aria-label="player.isPlaying ? 'Pause' : 'Play'" @click.stop="player.toggle()">
				<span v-if="player.isLoading && player.isPlaying" class="dj-mini__spin"></span>
				<DjIcon v-else :name="player.isPlaying ? 'pause' : 'play'" :size="26" />
			</button>
			<button class="dj-mini__btn" aria-label="Next" :disabled="!player.hasNext" @click.stop="player.next()">
				<DjIcon name="next" :size="22" />
			</button>
			<div class="dj-mini__progress"><span :style="{ width: `${player.progress * 100}%` }"></span></div>
		</div>

		<div class="dj-tabs">
			<router-link
				v-for="t in tabs"
				:key="t.name"
				:to="{ name: t.name }"
				class="dj-tabs__item"
				:class="{ 'is-active': t.match(routeName) }"
			>
				<i class="material-icons">{{ t.icon }}</i>
				<span>{{ t.label }}</span>
			</router-link>
			<button class="dj-tabs__item" :class="{ 'is-active': appInfo.isMobileSidebarOpen }" @click="appInfo.toggleMobileSidebar()">
				<i class="material-icons">menu</i>
				<span>More</span>
			</button>
		</div>
	</nav>
</template>

<style>
.dj-mnav {
	display: none;
}
@media (max-width: 767px) {
	.dj-mnav {
		display: block;
		position: fixed;
		left: 0;
		right: 0;
		bottom: 0;
		z-index: 40;
		background: var(--playerbar-bg);
		backdrop-filter: saturate(180%) blur(24px);
		-webkit-backdrop-filter: saturate(180%) blur(24px);
		border-top: 1px solid var(--hairline);
		user-select: none;
		-webkit-user-select: none;
	}
	.dj-mini {
		position: relative;
		display: flex;
		align-items: center;
		gap: 10px;
		height: 60px;
		padding: 0 6px 0 10px;
		border-bottom: 1px solid var(--hairline);
		-webkit-tap-highlight-color: transparent;
	}
	.dj-mini__art {
		width: 44px;
		height: 44px;
		flex-shrink: 0;
	}
	.dj-mini__text {
		flex: 1;
		min-width: 0;
	}
	.dj-mini__title {
		font-size: 14px;
		font-weight: 600;
		color: var(--text-primary);
	}
	.dj-mini__sub {
		font-size: 12.5px;
		color: var(--text-secondary);
	}
	.dj-mini__badge {
		margin-left: 6px;
		font-size: 9px;
		font-weight: 700;
		text-transform: uppercase;
		padding: 1px 4px;
		border-radius: 4px;
		background: var(--accent);
		color: #fff;
		vertical-align: 1px;
	}
	.dj-mini__btn {
		width: 42px;
		height: 42px;
		flex-shrink: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		border: 0;
		background: transparent;
		color: var(--text-primary);
		border-radius: 50%;
		-webkit-tap-highlight-color: transparent;
	}
	.dj-mini__btn:active:not(:disabled) {
		background: var(--hover-bg);
	}
	.dj-mini__btn:disabled {
		opacity: 0.35;
	}
	.dj-mini__btn i {
		font-size: 22px;
		color: var(--text-secondary);
	}
	.dj-mini__btn.is-on i {
		color: var(--accent);
	}
	.dj-mini__spin {
		width: 22px;
		height: 22px;
		border-radius: 50%;
		border: 2.5px solid var(--hairline);
		border-top-color: var(--accent);
		animation: dj-spin 0.8s linear infinite;
	}
	@keyframes dj-spin {
		to {
			transform: rotate(360deg);
		}
	}
	.dj-mini__progress {
		position: absolute;
		left: 10px;
		right: 10px;
		bottom: -1px;
		height: 2px;
		background: transparent;
	}
	.dj-mini__progress span {
		display: block;
		height: 100%;
		background: var(--accent);
		border-radius: 1px;
	}
	.dj-tabs {
		display: grid;
		grid-template-columns: repeat(5, 1fr);
		height: 54px;
		padding-bottom: env(safe-area-inset-bottom, 0px);
		box-sizing: content-box;
	}
	.dj-tabs__item {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 1px;
		border: 0;
		background: transparent;
		color: var(--text-tertiary) !important;
		text-decoration: none;
		font: inherit;
		font-size: 10.5px;
		font-weight: 500;
		-webkit-tap-highlight-color: transparent;
	}
	.dj-tabs__item i {
		font-size: 24px;
	}
	.dj-tabs__item.is-active {
		color: var(--accent) !important;
	}
}
</style>
