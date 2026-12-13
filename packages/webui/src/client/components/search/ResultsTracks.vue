<script setup lang="ts">
import BaseLoadingPlaceholder from "@/components/globals/BaseLoadingPlaceholder.vue";
import DjArtwork from "@/components/player/DjArtwork.vue";
import DjIcon from "@/components/player/DjIcon.vue";
import ResultsError from "@/components/search/ResultsError.vue";
import { formatTitle } from "@/data/search";
import { deezerTrackQuery, useLibraryStore } from "@/stores/library";
import { fromDeezerTrack, usePlayerStore } from "@/stores/player";
import { convertDuration } from "@/utils/utils";
import { computed, watch } from "vue";
import { useI18n } from "vue-i18n";

interface Props {
	viewInfo?: {
		error: string;
		data: any[];
		hasLoaded: boolean;
	};
	itemsToShow?: number;
	wantHeaders?: boolean;
}

const { viewInfo, itemsToShow = 6, wantHeaders = false } = defineProps<Props>();
defineEmits(["add-to-queue"]);

const { t } = useI18n();
const library = useLibraryStore();
const player = usePlayerStore();

const tracks = computed(() => (viewInfo?.data ?? []).slice(0, itemsToShow));

watch(
	tracks,
	(list) => {
		library.matchTracks(
			list.map((x: any) =>
				deezerTrackQuery({
					id: x.id,
					isrc: x.isrc,
					title: x.trackTitle,
					artist: { name: x.artistName },
					duration: x.trackDuration,
				})
			)
		);
	},
	{ immediate: true }
);

const toPlayer = (x: any) => fromDeezerTrack(x, library.ownedTrackId(x.id));
const isCurrent = (x: any) => {
	const p = toPlayer(x);
	return !!p && player.current?.key === p.key;
};

function play(i: number) {
	const list = tracks.value.map(toPlayer);
	const tr = list[i];
	if (!tr) return;
	if (player.current?.key === tr.key) return player.toggle();
	player.playTracks(list, i, { shuffle: false });
}
</script>

<template>
	<section>
		<BaseLoadingPlaceholder v-if="!viewInfo?.hasLoaded" />

		<template v-else>
			<ResultsError v-if="viewInfo.error" :error="viewInfo.error" />
			<div v-else-if="viewInfo.data.length === 0">
				<h1 class="text-center">{{ t("search.noResultsTrack") }}</h1>
			</div>

			<div v-else class="dj-results">
				<div v-if="wantHeaders" class="dj-results__head">
					<span></span>
					<span>{{ t("globals.listTabs.title", 1) }}</span>
					<span>{{ t("globals.listTabs.artist", 1) }}</span>
					<span>{{ t("globals.listTabs.album", 1) }}</span>
					<span class="c-dur">Time</span>
					<span></span>
				</div>
				<div
					v-for="(track, i) in tracks"
					:key="track.trackLink"
					class="dj-results__row"
					:class="{ 'is-current': isCurrent(track), 'is-owned': library.isTrackOwned(track.id) }"
					@dblclick="play(i)"
				>
					<button
						class="dj-results__art"
						:title="library.isTrackOwned(track.id) ? 'Play from your library' : 'Play preview'"
						@click="play(i)"
					>
						<DjArtwork :src="track.albumPicture" radius="4px" />
						<span class="dj-results__play">
							<DjIcon :name="isCurrent(track) && player.isPlaying ? 'pause' : 'play'" :size="16" />
						</span>
					</button>
					<span class="dj-results__title truncate">
						<i v-if="track.isTrackExplicit" class="material-icons dj-explicit dj-explicit--sm">explicit</i>
						{{ formatTitle(track) }}
						<span v-if="library.isTrackOwned(track.id)" class="dj-owned" title="Already in your library">
							<DjIcon name="check" :size="14" /> In Library
						</span>
					</span>
					<router-link class="dj-results__dim truncate" :to="{ name: 'Artist', params: { id: track.artistID } }">
						{{ track.artistName }}
					</router-link>
					<router-link class="dj-results__dim truncate" :to="{ name: 'Album', params: { id: track.albumID } }">
						{{ track.albumTitle }}
					</router-link>
					<span class="c-dur">{{ convertDuration(track.trackDuration) }}</span>
					<button
						class="dj-iconbtn dj-iconbtn--sm"
						:data-link="track.trackLink"
						:title="library.isTrackOwned(track.id) ? 'Already in your library' : t('globals.download_hint')"
						aria-label="download"
						@click.stop="$emit('add-to-queue', $event)"
					>
						<DjIcon :name="library.isTrackOwned(track.id) ? 'check' : 'download'" :size="17" />
					</button>
				</div>
			</div>
		</template>
	</section>
</template>

<style>
.dj-results {
	font-size: 13px;
}
.dj-results__head,
.dj-results__row {
	display: grid;
	grid-template-columns: 44px minmax(160px, 2fr) minmax(100px, 1.2fr) minmax(100px, 1.2fr) 50px 36px;
	align-items: center;
	gap: 12px;
	padding: 0 8px;
}
.dj-results__head {
	height: 30px;
	font-size: 12px;
	color: var(--text-secondary);
	border-bottom: 1px solid var(--hairline);
	margin-bottom: 4px;
}
.dj-results__row {
	height: 54px;
	border-radius: 6px;
}
.dj-results__row:hover {
	background: var(--hover-bg);
}
.dj-results__row.is-current .dj-results__title {
	color: var(--accent);
}
.dj-results__art {
	position: relative;
	width: 42px;
	height: 42px;
	padding: 0;
	border: 0;
	background: none;
	cursor: pointer;
}
.dj-results__art .dj-art {
	width: 42px;
	height: 42px;
	box-shadow: none;
}
.dj-results__play {
	position: absolute;
	inset: 0;
	display: flex;
	align-items: center;
	justify-content: center;
	color: #fff;
	background: rgba(0, 0, 0, 0.45);
	border-radius: 4px;
	opacity: 0;
	transition: opacity 0.15s;
}
.dj-results__row:hover .dj-results__play,
.dj-results__row.is-current .dj-results__play {
	opacity: 1;
}
.dj-results__title {
	display: flex;
	align-items: center;
	gap: 6px;
	color: var(--text-primary);
}
.dj-results__dim {
	color: var(--text-secondary) !important;
	text-decoration: none;
}
.dj-results__dim:hover {
	text-decoration: underline;
}
.dj-results .c-dur {
	color: var(--text-secondary);
	font-variant-numeric: tabular-nums;
	text-align: right;
}
.dj-results__row.is-owned .dj-iconbtn {
	color: var(--accent);
}
@media (max-width: 800px) {
	.dj-results__head,
	.dj-results__row {
		grid-template-columns: 44px minmax(140px, 1fr) 50px 36px;
	}
	.dj-results__dim,
	.dj-results__head span:nth-child(3),
	.dj-results__head span:nth-child(4) {
		display: none;
	}
}
</style>
