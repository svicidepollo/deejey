<script setup lang="ts">
import TheDownloadBar from "@/components/downloads/TheDownloadBar.vue";
import BaseLoadingPlaceholder from "@/components/globals/BaseLoadingPlaceholder.vue";
import DeezerWarning from "@/components/globals/DeezerWarning.vue";
import TheConfirmDialog from "@/components/globals/TheConfirmDialog.vue";
import TheContextMenu from "@/components/globals/TheContextMenu.vue";
import TheTrackInfo from "@/components/library/TheTrackInfo.vue";
import TheQualityModal from "@/components/globals/TheQualityModal.vue";
import TheTrackPreview from "@/components/globals/TheTrackPreview.vue";
import TheEqualizer from "@/components/player/TheEqualizer.vue";
import TheNowPlaying from "@/components/player/TheNowPlaying.vue";
import ThePlayerBar from "@/components/player/ThePlayerBar.vue";
import TheSidePanel from "@/components/player/TheSidePanel.vue";
import TheAddToPlaylist from "@/components/music/TheAddToPlaylist.vue";
import TheTrackMenu from "@/components/music/TheTrackMenu.vue";
import TheContent from "@/components/TheContent.vue";
import TheMobileNav from "@/components/TheMobileNav.vue";
import TheSidebar from "@/components/TheSidebar.vue";
import { pinia } from "@/stores";
import { useAppInfoStore } from "@/stores/appInfo";
import { useLibraryStore } from "@/stores/library";
import { useMeStore } from "@/stores/me";
import { usePlayerStore } from "@/stores/player";
import { registerPlayerShortcuts } from "@/utils/shortcuts";
import { socket } from "@/utils/socket";
import { onMounted, ref } from "vue";

const appInfoStore = useAppInfoStore(pinia);
const player = usePlayerStore(pinia);
const library = useLibraryStore(pinia);

const logoUrl = "favicon.svg"; // relative to <base>, so it works behind a reverse-proxy subfolder
const isSocketConnected = ref(false);
const loadingText = ref("Connecting to local server...");

function toggleMobileSidebar() {
	appInfoStore.toggleMobileSidebar();
}

player.init();
registerPlayerShortcuts(player);
// this account's playlists, loved songs and history
useMeStore(pinia).load();

onMounted(() => {
	isSocketConnected.value = socket.readyState === WebSocket.OPEN;

	socket.addEventListener("open", () => {
		isSocketConnected.value = true;
	});

	socket.addEventListener("error", (event) => {
		console.error(event);
		loadingText.value = "Couldn't connect to local server.";
	});

	library.init();
});
</script>

<template>
	<div id="app" :class="{ 'has-mini': !!player.current }">
		<div class="app-container">
			<TheSidebar />

			<div class="dj-main">
				<ThePlayerBar />
				<div class="mobile-header">
					<button class="hamburger-btn" aria-label="Toggle menu" @click="toggleMobileSidebar">
						<svg viewBox="0 0 24 24">
							<rect x="3" y="5" width="18" height="2" rx="1" />
							<rect x="3" y="11" width="18" height="2" rx="1" />
							<rect x="3" y="17" width="18" height="2" rx="1" />
						</svg>
					</button>
					<router-link :to="{ name: 'Home' }" class="mobile-title">
						<img :src="logoUrl" alt="" width="22" height="22" />Deejey
					</router-link>
					<router-link :to="{ name: 'Search' }" class="hamburger-btn mobile-search" aria-label="Search">
						<i class="material-icons">search</i>
					</router-link>
				</div>
				<div class="dj-body">
					<div class="content-container">
						<DeezerWarning />
						<TheContent />
					</div>
					<TheSidePanel />
				</div>
			</div>

			<TheDownloadBar />
		</div>
		<TheMobileNav />

		<BaseLoadingPlaceholder
			:text="loadingText"
			:hidden="isSocketConnected"
			additional-classes="absolute top-0 left-0 w-screen h-screen bg-black bg-opacity-50 z-50"
		/>

		<TheTrackPreview />
		<TheQualityModal />
		<TheNowPlaying />
		<TheEqualizer />

		<TheContextMenu />
		<TheTrackInfo />
		<TheTrackMenu />
		<TheAddToPlaylist />
		<TheConfirmDialog />
	</div>
</template>

<style>
.app-container {
	display: flex;
	height: 100vh;
	height: 100dvh;
	overflow: hidden;
}

.dj-main {
	flex: 1;
	min-width: 0;
	display: flex;
	flex-direction: column;
	background: var(--main-background);
}

.dj-body {
	flex: 1;
	min-height: 0;
	display: flex;
	position: relative;
}

.content-container {
	flex: 1;
	min-width: 0;
	display: flex;
	flex-direction: column;
	overflow-x: hidden;
}

.mobile-header {
	display: none;
	align-items: center;
	gap: 8px;
	padding: 6px 10px;
	border-bottom: 1px solid var(--hairline);
}
.mobile-title {
	display: flex;
	align-items: center;
	gap: 8px;
	flex: 1;
	font-weight: 700;
	font-size: 17px;
	color: var(--text-primary) !important;
	text-decoration: none;
}
.mobile-search {
	display: flex;
	align-items: center;
	justify-content: center;
	color: var(--text-primary) !important;
}

.hamburger-btn {
	width: 40px;
	height: 40px;
	padding: 8px;
	border: none;
	background: transparent;
	border-radius: 10px;
	cursor: pointer;
	flex-shrink: 0;
}

.hamburger-btn svg {
	width: 24px;
	height: 24px;
	fill: var(--foreground);
}

@media (max-width: 767px) {
	.mobile-header {
		display: flex;
		padding-top: calc(6px + env(safe-area-inset-top, 0px));
		background: var(--playerbar-bg);
	}
	/* room for the tab bar (54px) and, when something is loaded, the mini-player (60px) */
	.content-container {
		padding-bottom: calc(70px + env(safe-area-inset-bottom, 0px));
	}
	.has-mini .content-container {
		padding-bottom: calc(130px + env(safe-area-inset-bottom, 0px));
	}
	.dj-fab {
		bottom: calc(66px + env(safe-area-inset-bottom, 0px));
	}
	.has-mini .dj-fab {
		bottom: calc(126px + env(safe-area-inset-bottom, 0px));
	}
}
</style>
