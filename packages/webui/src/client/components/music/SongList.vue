<script setup lang="ts">
/**
 * Song list used by playlists, Loved Songs, Recently Played, genres and
 * recommendations. Tap/click a row to play (works on phones too); the "…"
 * button opens the song menu.
 */
import DjArtwork from "@/components/player/DjArtwork.vue";
import DjIcon from "@/components/player/DjIcon.vue";
import { useMeStore } from "@/stores/me";
import { usePlayerStore, type PlayerTrack } from "@/stores/player";
import { formatTime } from "@/utils/format";

const props = withDefaults(
	defineProps<{
		tracks: PlayerTrack[];
		numbered?: boolean;
		showAlbum?: boolean;
		playlistId?: string;
		recommended?: boolean;
		/** small grey line under the artist (e.g. "Because you like …") */
		notes?: (string | undefined)[];
		durations?: (number | undefined)[];
	}>(),
	{ numbered: false, showAlbum: true }
);
const emit = defineEmits<{ (e: "removed", key: string): void }>();

const player = usePlayerStore();
const me = useMeStore();

const isCurrent = (t: PlayerTrack) => player.current?.key === t.key;

function play(i: number) {
	const t = props.tracks[i];
	if (isCurrent(t)) return player.toggle();
	player.playTracks(props.tracks, i, { shuffle: false });
}
function more(t: PlayerTrack) {
	me.openMenu(t, {
		playlistId: props.playlistId,
		recommended: props.recommended,
		onRemove: props.playlistId ? () => emit("removed", t.key) : undefined,
	});
}
</script>

<template>
	<div class="dj-songs">
		<div
			v-for="(t, i) in tracks"
			:key="t.key + i"
			class="dj-songs__row"
			:class="{ 'is-current': isCurrent(t) }"
			role="button"
			tabindex="0"
			@click="play(i)"
			@keyup.enter="play(i)"
			@contextmenu.prevent="more(t)"
		>
			<div class="dj-songs__lead">
				<span v-if="numbered" class="dj-songs__num">
					<span v-if="isCurrent(t) && player.isPlaying" class="dj-eqbars"><i></i><i></i><i></i></span>
					<template v-else>{{ i + 1 }}</template>
				</span>
				<div class="dj-songs__art">
					<DjArtwork :src="t.cover" radius="5px" />
					<span v-if="isCurrent(t)" class="dj-songs__overlay">
						<DjIcon :name="player.isPlaying ? 'pause' : 'play'" :size="16" />
					</span>
				</div>
			</div>
			<div class="dj-songs__text">
				<div class="dj-songs__title truncate">
					{{ t.title }}
					<span v-if="t.kind === 'preview'" class="dj-songs__badge" title="30-second preview from Deezer">Preview</span>
				</div>
				<div class="dj-songs__sub truncate">
					{{ t.artist }}<template v-if="showAlbum && t.album"> · {{ t.album }}</template>
				</div>
				<div v-if="notes?.[i]" class="dj-songs__note truncate">{{ notes[i] }}</div>
			</div>
			<button
				class="dj-iconbtn dj-iconbtn--sm dj-songs__love"
				:class="{ 'is-on': me.isLoved(t.key) }"
				:title="me.isLoved(t.key) ? 'Remove from Loved Songs' : 'Love'"
				@click.stop="me.toggleLove(t)"
			>
				<i class="material-icons">{{ me.isLoved(t.key) ? "favorite" : "favorite_border" }}</i>
			</button>
			<span class="dj-songs__dur">{{
				(durations?.[i] ?? (t.kind === "library" ? t.duration : undefined))
					? formatTime((durations?.[i] ?? t.duration) as number)
					: ""
			}}</span>
			<button class="dj-iconbtn dj-iconbtn--sm dj-songs__more" title="More" @click.stop="more(t)">
				<DjIcon name="more" :size="18" />
			</button>
		</div>
	</div>
</template>

<style>
.dj-songs__row {
	display: grid;
	grid-template-columns: auto minmax(0, 1fr) auto 48px auto;
	align-items: center;
	gap: 12px;
	padding: 6px 8px;
	border-radius: 8px;
	cursor: pointer;
	-webkit-tap-highlight-color: transparent;
}
.dj-songs__row + .dj-songs__row {
	box-shadow: 0 -1px 0 var(--hairline);
}
.dj-songs__row:hover {
	background: var(--hover-bg);
}
.dj-songs__row:active {
	background: var(--nav-active-bg);
}
.dj-songs__row.is-current .dj-songs__title {
	color: var(--accent);
}
.dj-songs__lead {
	display: flex;
	align-items: center;
	gap: 10px;
}
.dj-songs__num {
	width: 22px;
	text-align: center;
	font-size: 13px;
	color: var(--text-tertiary);
	font-variant-numeric: tabular-nums;
}
.dj-songs__art {
	position: relative;
	width: 44px;
	height: 44px;
	flex-shrink: 0;
}
.dj-songs__art .dj-art {
	width: 44px;
	height: 44px;
	box-shadow: none !important;
}
.dj-songs__overlay {
	position: absolute;
	inset: 0;
	display: flex;
	align-items: center;
	justify-content: center;
	border-radius: 5px;
	background: rgba(0, 0, 0, 0.45);
	color: #fff;
}
.dj-songs__text {
	min-width: 0;
}
.dj-songs__title {
	font-size: 14px;
	font-weight: 500;
	color: var(--text-primary);
}
.dj-songs__sub {
	font-size: 12.5px;
	color: var(--text-secondary);
	margin-top: 1px;
}
.dj-songs__note {
	font-size: 11.5px;
	color: var(--text-tertiary);
	margin-top: 1px;
}
.dj-songs__badge {
	margin-left: 6px;
	font-size: 9px;
	font-weight: 700;
	letter-spacing: 0.04em;
	text-transform: uppercase;
	padding: 1px 4px;
	border-radius: 4px;
	color: var(--text-tertiary);
	border: 1px solid var(--hairline);
	vertical-align: 1px;
}
.dj-songs__love i {
	font-size: 18px;
}
.dj-songs__love {
	opacity: 0;
}
.dj-songs__love.is-on {
	opacity: 1;
	color: var(--accent) !important;
}
.dj-songs__row:hover .dj-songs__love {
	opacity: 1;
}
.dj-songs__dur {
	font-size: 12.5px;
	color: var(--text-tertiary);
	font-variant-numeric: tabular-nums;
	text-align: right;
}
@media (max-width: 767px), (hover: none) {
	.dj-songs__row {
		grid-template-columns: auto minmax(0, 1fr) auto auto;
		gap: 10px;
		padding: 6px 2px;
	}
	.dj-songs__dur {
		display: none;
	}
	.dj-songs__love {
		opacity: 1;
		display: none;
	}
	.dj-songs__love.is-on {
		display: inline-flex;
	}
	/* the ⋯ button covers the full row height so a near-miss doesn't play the song */
	.dj-songs__row {
		align-items: stretch;
		padding-right: 0;
	}
	.dj-songs__lead,
	.dj-songs__text {
		align-self: center;
	}
	.dj-songs__love {
		align-self: center;
	}
	.dj-songs__more {
		width: 44px !important;
		height: auto !important;
		min-height: 44px;
		margin: -6px 0;
		border-radius: 8px !important;
	}
}
</style>
