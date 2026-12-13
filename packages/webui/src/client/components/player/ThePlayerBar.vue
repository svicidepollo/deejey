<script setup lang="ts">
import DjArtwork from "@/components/player/DjArtwork.vue";
import DjIcon from "@/components/player/DjIcon.vue";
import DjSlider from "@/components/player/DjSlider.vue";
import { useEqStore } from "@/stores/eq";
import { useMeStore } from "@/stores/me";
import { usePlayerStore } from "@/stores/player";
import { formatTime } from "@/utils/format";
import { computed } from "vue";
import { useRouter } from "vue-router";

const player = usePlayerStore();
const eq = useEqStore();
const me = useMeStore();
const router = useRouter();

const cur = computed(() => player.current);
const volumeIcon = computed(() =>
	player.muted || player.volume === 0 ? "volumeOff" : player.volume < 0.5 ? "volumeLow" : "volume"
);
const remaining = computed(() => Math.max(0, player.duration - player.currentTime));

function goToArtist() {
	const t = cur.value;
	if (t?.deezerArtistId) router.push({ name: "Artist", params: { id: t.deezerArtistId } });
}
function goToAlbum() {
	const t = cur.value;
	if (t?.libAlbumId) router.push({ name: "Library Album", params: { id: t.libAlbumId } });
	else if (t?.deezerAlbumId) router.push({ name: "Album", params: { id: t.deezerAlbumId } });
}
</script>

<template>
	<header class="dj-playerbar" aria-label="player">
		<div class="dj-playerbar__transport">
			<button
				class="dj-iconbtn dj-iconbtn--sm"
				:class="{ 'is-active': player.shuffle }"
				title="Shuffle"
				@click="player.toggleShuffle()"
			>
				<DjIcon name="shuffle" :size="17" />
			</button>
			<button class="dj-iconbtn" title="Previous" :disabled="!cur" @click="player.previous()">
				<DjIcon name="prev" :size="22" />
			</button>
			<button
				class="dj-iconbtn dj-iconbtn--lg"
				:title="player.isPlaying ? 'Pause' : 'Play'"
				:disabled="!cur"
				@click="player.toggle()"
			>
				<DjIcon :name="player.isPlaying ? 'pause' : 'play'" :size="30" />
			</button>
			<button class="dj-iconbtn" title="Next" :disabled="!player.hasNext" @click="player.next()">
				<DjIcon name="next" :size="22" />
			</button>
			<button
				class="dj-iconbtn dj-iconbtn--sm"
				:class="{ 'is-active': player.repeat !== 'off' }"
				:title="`Repeat: ${player.repeat}`"
				@click="player.cycleRepeat()"
			>
				<DjIcon :name="player.repeat === 'one' ? 'repeat1' : 'repeat'" :size="17" />
			</button>
		</div>

		<div class="dj-lcd" :class="{ 'is-empty': !cur }">
			<template v-if="cur">
				<button class="dj-lcd__art" title="Open Now Playing" @click="player.openNowPlaying()">
					<DjArtwork :src="cur.cover" radius="4px" :lazy="false" />
					<span class="dj-lcd__art-hover"><DjIcon name="expand" :size="16" /></span>
				</button>
				<div class="dj-lcd__center">
					<div class="dj-lcd__title">
						<span class="truncate">{{ cur.title }}</span>
						<span v-if="cur.kind === 'preview'" class="dj-pill">Preview</span>
						<span v-else-if="cur.lossless" class="dj-pill dj-pill--ghost">Lossless</span>
					</div>
					<div class="dj-lcd__sub truncate">
						<a class="dj-link" @click="goToArtist">{{ cur.artist }}</a>
						<template v-if="cur.album">
							— <a class="dj-link" @click="goToAlbum">{{ cur.album }}</a>
						</template>
					</div>
					<div class="dj-lcd__progress">
						<span class="dj-lcd__time">{{ formatTime(player.currentTime) }}</span>
						<DjSlider
							:value="player.currentTime"
							:max="player.duration || 1"
							:step="0.1"
							thin
							label="Seek"
							@change="player.seek($event)"
						/>
						<span class="dj-lcd__time">-{{ formatTime(remaining) }}</span>
					</div>
				</div>
			</template>
			<div v-else class="dj-lcd__logo">
				<DjIcon name="note" :size="22" />
			</div>
		</div>

		<div class="dj-playerbar__right">
			<template v-if="cur">
				<button
					class="dj-iconbtn dj-iconbtn--sm"
					:class="{ 'is-active': me.isLoved(cur.key) }"
					:title="me.isLoved(cur.key) ? 'Remove from Loved Songs' : 'Love'"
					@click="me.toggleLove(cur)"
				>
					<i class="material-icons" style="font-size: 19px">{{ me.isLoved(cur.key) ? "favorite" : "favorite_border" }}</i>
				</button>
				<button class="dj-iconbtn dj-iconbtn--sm" title="Add to Playlist" @click="me.openPicker([cur])">
					<i class="material-icons" style="font-size: 20px">playlist_add</i>
				</button>
			</template>
			<div class="dj-volume">
				<button class="dj-iconbtn dj-iconbtn--sm" title="Mute" @click="player.toggleMute()">
					<DjIcon :name="volumeIcon" :size="18" />
				</button>
				<DjSlider
					:value="player.muted ? 0 : player.volume"
					label="Volume"
					@input="player.setVolume($event)"
					@change="player.setVolume($event)"
				/>
			</div>
			<button
				class="dj-iconbtn dj-iconbtn--sm"
				:class="{ 'is-active': player.sidePanel === 'lyrics' }"
				title="Lyrics (L)"
				@click="player.toggleSidePanel('lyrics')"
			>
				<DjIcon name="lyrics" :size="19" />
			</button>
			<button
				class="dj-iconbtn dj-iconbtn--sm"
				:class="{ 'is-active': player.eqOpen, 'has-dot': eq.enabled && eq.presetName !== 'Flat' }"
				title="Equalizer (E)"
				@click="player.eqOpen = !player.eqOpen"
			>
				<DjIcon name="eq" :size="19" />
			</button>
			<button
				class="dj-iconbtn dj-iconbtn--sm"
				:class="{ 'is-active': player.sidePanel === 'queue' }"
				title="Playing Next (Q)"
				@click="player.toggleSidePanel('queue')"
			>
				<DjIcon name="queue" :size="19" />
			</button>
		</div>
	</header>
</template>

<style>
.dj-playerbar {
	height: var(--playerbar-h);
	display: grid;
	grid-template-columns: minmax(200px, 1fr) minmax(320px, 620px) minmax(200px, 1fr);
	align-items: center;
	gap: 16px;
	padding: 0 20px;
	background: var(--playerbar-bg);
	backdrop-filter: saturate(180%) blur(24px);
	-webkit-backdrop-filter: saturate(180%) blur(24px);
	border-bottom: 1px solid var(--hairline);
	position: relative;
	z-index: 20;
	user-select: none;
}
.dj-playerbar__transport {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 6px;
}
.dj-playerbar__right {
	display: flex;
	align-items: center;
	justify-content: flex-end;
	gap: 4px;
}
.dj-volume {
	display: flex;
	align-items: center;
	gap: 4px;
	width: 140px;
	margin-right: 8px;
}

.dj-iconbtn {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 34px;
	height: 34px;
	border-radius: 8px;
	color: var(--text-primary);
	background: transparent;
	border: 0;
	cursor: pointer;
	position: relative;
	transition: background 0.15s, color 0.15s, transform 0.1s;
}
.dj-iconbtn:hover:not(:disabled) {
	background: var(--hover-bg);
}
.dj-iconbtn:active:not(:disabled) {
	transform: scale(0.92);
}
.dj-iconbtn:disabled {
	opacity: 0.35;
	cursor: default;
}
.dj-iconbtn--sm {
	width: 30px;
	height: 30px;
	color: var(--text-secondary);
}
.dj-iconbtn--lg {
	width: 42px;
	height: 42px;
}
.dj-iconbtn.is-active {
	color: var(--accent);
}
.dj-iconbtn.has-dot::after {
	content: "";
	position: absolute;
	top: 5px;
	right: 5px;
	width: 5px;
	height: 5px;
	border-radius: 50%;
	background: var(--accent);
}

.dj-lcd {
	height: 50px;
	display: flex;
	align-items: stretch;
	background: var(--lcd-bg);
	border: 1px solid var(--hairline);
	border-radius: 8px;
	overflow: hidden;
	min-width: 0;
}
.dj-lcd.is-empty {
	justify-content: center;
	align-items: center;
}
.dj-lcd__logo {
	color: var(--text-tertiary);
}
.dj-lcd__art {
	width: 50px;
	height: 50px;
	padding: 0;
	border: 0;
	background: none;
	position: relative;
	cursor: pointer;
	flex-shrink: 0;
}
.dj-lcd__art .dj-art {
	width: 50px;
	height: 50px;
	border-radius: 0 !important;
	box-shadow: none;
}
.dj-lcd__art-hover {
	position: absolute;
	inset: 0;
	display: flex;
	align-items: center;
	justify-content: center;
	color: #fff;
	background: rgba(0, 0, 0, 0.45);
	opacity: 0;
	transition: opacity 0.15s;
}
.dj-lcd__art:hover .dj-lcd__art-hover {
	opacity: 1;
}
.dj-lcd__center {
	flex: 1;
	min-width: 0;
	display: flex;
	flex-direction: column;
	justify-content: center;
	align-items: center;
	padding: 0 10px;
	position: relative;
}
.dj-lcd__title {
	display: flex;
	align-items: center;
	gap: 6px;
	max-width: 100%;
	font-size: 12.5px;
	font-weight: 600;
	color: var(--text-primary);
	line-height: 16px;
}
.dj-lcd__sub {
	max-width: 100%;
	font-size: 12px;
	color: var(--text-secondary);
	line-height: 16px;
}
.dj-lcd__progress {
	position: absolute;
	left: 0;
	right: 0;
	bottom: -5px;
	display: flex;
	align-items: center;
	gap: 6px;
}
.dj-lcd__time {
	font-size: 10px;
	color: var(--text-tertiary);
	font-variant-numeric: tabular-nums;
	opacity: 0;
	transition: opacity 0.15s;
	padding: 0 4px;
	transform: translateY(-6px);
}
.dj-lcd:hover .dj-lcd__time {
	opacity: 1;
}
.dj-link {
	color: inherit !important;
	cursor: pointer;
	text-decoration: none;
}
.dj-link:hover {
	text-decoration: underline;
}
.dj-pill {
	font-size: 9px;
	font-weight: 700;
	letter-spacing: 0.04em;
	text-transform: uppercase;
	padding: 1px 5px;
	border-radius: 4px;
	background: var(--accent);
	color: #fff;
	flex-shrink: 0;
}
.dj-pill--ghost {
	background: transparent;
	color: var(--text-secondary);
	border: 1px solid var(--text-tertiary);
}

@media (max-width: 1100px) {
	.dj-volume {
		width: 90px;
	}
	.dj-playerbar {
		grid-template-columns: auto minmax(200px, 1fr) auto;
	}
}
/* phones use the mini-player above the tab bar instead (TheMobileNav) */
@media (max-width: 767px) {
	.dj-playerbar {
		display: none;
	}
}
</style>
