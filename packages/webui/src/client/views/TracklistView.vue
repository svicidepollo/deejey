<script setup lang="ts">
import DjArtwork from "@/components/player/DjArtwork.vue";
import DjIcon from "@/components/player/DjIcon.vue";
import { deezerTrackQuery, useLibraryStore } from "@/stores/library";
import { useMeStore } from "@/stores/me";
import { fromDeezerTrack, usePlayerStore, type PlayerTrack } from "@/stores/player";
import { useTouchMode } from "@/use/touch";
import { sendAddToQueue } from "@/utils/downloads";
import { emitter } from "@/utils/emitter";
import { formatTime } from "@/utils/format";
import { previewUrl } from "@/utils/media-urls";
import { convertDuration } from "@/utils/utils";
import { isEmpty } from "lodash-es";
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";

const { t } = useI18n();
const library = useLibraryStore();
const player = usePlayerStore();
const me = useMeStore();
const touch = useTouchMode();

const title = ref("");
const metadata = ref("");
const subtitleLink = ref<any>(null);
const release_date = ref("");
const label = ref("");
const explicit = ref(false);
const image = ref("");
const type = ref("empty");
const link = ref("");
const body = ref<any[] | null>([]);
const albumInfo = ref<any>(null);
const loaded = ref(false);

function reset() {
	title.value = "Loading...";
	image.value = "";
	metadata.value = "";
	subtitleLink.value = null;
	label.value = "";
	release_date.value = "";
	explicit.value = false;
	type.value = "empty";
	body.value = [];
	albumInfo.value = null;
	loaded.value = false;
}

/* ---------- normalised rows ---------- */

const rows = computed(() => (body.value ?? []).filter((x: any) => x.type === "track" || type.value === "spotifyPlaylist"));

function keyOf(track: any) {
	return type.value === "spotifyPlaylist" ? `sp:${track.id}` : String(track.id);
}
function linkOf(track: any) {
	return type.value === "spotifyPlaylist" ? track.uri : track.link;
}
function isOwned(track: any) {
	return library.isTrackOwned(keyOf(track));
}

function toPlayer(track: any): PlayerTrack | null {
	if (type.value === "spotifyPlaylist") {
		const owned = library.ownedTrackId(keyOf(track));
		const base = {
			title: track.name,
			artist: track.artists?.[0]?.name ?? "",
			album: track.album?.name,
			cover: track.album?.images?.[1]?.url ?? track.album?.images?.[0]?.url,
			coverLarge: track.album?.images?.[0]?.url,
		};
		if (owned) return { ...fromDeezerTrack({ id: 0 }, owned)!, ...base };
		if (!track.preview_url) return null;
		return { ...base, key: `sp:${track.id}`, kind: "preview", src: previewUrl(track.preview_url), duration: 30 };
	}
	return fromDeezerTrack(track, library.ownedTrackId(keyOf(track)), albumInfo.value);
}

const playable = computed(() => rows.value.map(toPlayer));
const ownedCount = computed(() => rows.value.filter(isOwned).length);
const missingLinks = computed(() =>
	rows.value
		.filter((x) => !isOwned(x))
		.map(linkOf)
		.filter(Boolean)
);
const selectedLinks = computed(() =>
	rows.value
		.filter((x: any) => x.selected)
		.map(linkOf)
		.filter(Boolean)
);
const allSelected = computed(() => rows.value.length > 0 && rows.value.every((x: any) => x.selected));

function matchOwnership() {
	if (type.value === "spotifyPlaylist") {
		library.matchTracks(
			rows.value.map((x: any) => ({
				key: `sp:${x.id}`,
				isrc: x.external_ids?.isrc,
				title: x.name,
				artist: (x.artists ?? []).map((a: any) => a.name).join(", "),
				duration: x.duration_ms ? Math.round(x.duration_ms / 1000) : undefined,
			}))
		);
	} else {
		library.matchTracks(rows.value.map(deezerTrackQuery));
	}
	loaded.value = true;
}

/* ---------- data from router events ---------- */

function showAlbum(data: any) {
	reset();
	const {
		id: albumID,
		title: albumTitle,
		explicit_lyrics,
		label: albumLabel,
		artist,
		tracks: albumTracks,
		nb_tracks: numberOfTracks,
		release_date: albumReleaseDate,
		cover_xl,
		cover_medium,
		genres,
	} = data;

	type.value = "album";
	link.value = `https://www.deezer.com/album/${albumID}`;
	title.value = albumTitle;
	explicit.value = explicit_lyrics;
	label.value = albumLabel;
	metadata.value = artist?.name ?? "";
	subtitleLink.value = artist?.id ? { name: "Artist", params: { id: artist.id } } : null;
	const genre = genres?.data?.[0]?.name;
	release_date.value = [genre, albumReleaseDate?.substring(0, 4), t("globals.listTabs.trackN", numberOfTracks)]
		.filter(Boolean)
		.join(" · ");
	image.value = cover_xl;
	albumInfo.value = { id: albumID, title: albumTitle, cover_medium };
	body.value = isEmpty(albumTracks) ? null : albumTracks;
	matchOwnership();
}

function showPlaylist(data: any) {
	reset();
	const {
		id: playlistID,
		title: playlistTitle,
		picture_xl: playlistCover,
		creation_date,
		creator,
		tracks: playlistTracks,
	} = data;

	type.value = "playlist";
	link.value = `https://www.deezer.com/playlist/${playlistID}`;
	title.value = playlistTitle;
	image.value = playlistCover;
	metadata.value = creator?.name ?? "";
	release_date.value = [
		"Playlist",
		creation_date?.substring(0, 4),
		t("globals.listTabs.trackN", playlistTracks?.length ?? 0),
	]
		.filter(Boolean)
		.join(" · ");
	body.value = isEmpty(playlistTracks) ? null : playlistTracks;
	matchOwnership();
}

function showSpotifyPlaylist(data: any) {
	reset();
	const { uri: playlistURI, name: playlistName, images, owner, tracks: playlistTracks } = data;

	type.value = "spotifyPlaylist";
	link.value = playlistURI;
	title.value = playlistName;
	image.value = images?.length
		? images[0].url
		: "https://e-cdns-images.dzcdn.net/images/cover/d41d8cd98f00b204e9800998ecf8427e/1000x1000-000000-80-0-0.jpg";
	metadata.value = owner?.display_name ?? "";
	release_date.value = ["Spotify Playlist", t("globals.listTabs.trackN", playlistTracks?.length ?? 0)].join(" · ");
	body.value = isEmpty(playlistTracks) ? null : playlistTracks;
	matchOwnership();
}

/* ---------- actions ---------- */

function playFrom(i: number) {
	const list = playable.value;
	const tr = list[i];
	if (!tr) return;
	if (player.current?.key === tr.key) return player.toggle();
	player.playTracks(list, i, { shuffle: false });
}
function playAll(shuffle: boolean) {
	player.playTracks(playable.value, 0, { shuffle });
}
function download(links: string | string[]) {
	const l = Array.isArray(links) ? links.join(";") : links;
	if (l) sendAddToQueue(l);
}
function toggleAll() {
	const v = !allSelected.value;
	rows.value.forEach((x: any) => (x.selected = v));
}
function openMenu(track: any) {
	const p = playable.value[rows.value.indexOf(track)];
	if (p) me.openMenu(p);
	else download(linkOf(track)); // no preview to play: the only useful action left
}
const isCurrent = (i: number) => !!playable.value[i] && player.current?.key === playable.value[i]!.key;

onMounted(() => {
	emitter.on("showAlbum", showAlbum);
	emitter.on("showPlaylist", showPlaylist);
	emitter.on("showSpotifyPlaylist", showSpotifyPlaylist);
});
onBeforeUnmount(() => {
	emitter.off("showAlbum", showAlbum);
	emitter.off("showPlaylist", showPlaylist);
	emitter.off("showSpotifyPlaylist", showSpotifyPlaylist);
});
</script>

<template>
	<div class="dj-album dj-dzlist">
		<header class="dj-album__head">
			<DjArtwork :src="image || null" radius="10px" :lazy="false" class="dj-album__art" />
			<div class="dj-album__info">
				<h1>
					{{ title }}
					<i v-if="explicit" class="material-icons dj-explicit" title="Explicit">explicit</i>
				</h1>
				<router-link v-if="subtitleLink" class="dj-album__artist" :to="subtitleLink">{{ metadata }}</router-link>
				<span v-else class="dj-album__artist">{{ metadata }}</span>
				<p class="dj-album__meta">{{ release_date }}</p>

				<div v-if="loaded && rows.length" class="dj-ownbar">
					<div class="dj-ownbar__ring" :style="{ '--p': (ownedCount / rows.length) * 100 + '%' }"></div>
					<span v-if="ownedCount === rows.length"><b>You own all {{ rows.length }} songs</b></span>
					<span v-else-if="ownedCount > 0">
						<b>{{ ownedCount }} of {{ rows.length }}</b> songs already in your library
					</span>
					<span v-else>None of these songs are in your library yet</span>
				</div>

				<div class="dj-album__actions">
					<button class="dj-btn" :disabled="!playable.some(Boolean)" @click="playAll(false)">
						<DjIcon name="play" :size="14" /> {{ ownedCount ? "Play" : "Preview" }}
					</button>
					<button
						v-if="ownedCount > 0 && ownedCount < rows.length"
						class="dj-btn dj-btn--tinted"
						:title="`Download the ${missingLinks.length} songs you don't have yet`"
						@click="download(missingLinks)"
					>
						<DjIcon name="download" :size="15" /> Download Missing ({{ missingLinks.length }})
					</button>
					<button class="dj-btn dj-btn--ghost" @click="download(link)">
						<DjIcon name="download" :size="15" />
						{{ t("globals.download", { thing: t(`globals.listTabs.${type}`, 1) }) }}
					</button>
					<button
						v-if="selectedLinks.length"
						class="dj-btn dj-btn--ghost"
						@click="download(selectedLinks)"
					>
						{{ t("tracklist.downloadSelection") }} ({{ selectedLinks.length }})
					</button>
				</div>
			</div>
		</header>

		<div class="dj-dz">
			<div class="dj-dz__head" :class="{ 'no-album': type === 'album' }">
				<span class="c-check"><input type="checkbox" :checked="allSelected" title="Select all" @click="toggleAll" /></span>
				<span>#</span>
				<span>{{ t("globals.listTabs.title", 1) }}</span>
				<span class="c-artist-h">{{ t("globals.listTabs.artist", 1) }}</span>
				<span v-if="type !== 'album'" class="c-album-h">{{ t("globals.listTabs.album", 1) }}</span>
				<span class="c-dur">Time</span>
				<span></span>
			</div>

			<template v-for="(track, index) in body ?? []" :key="(track.id ?? 'x') + '_' + index">
				<div v-if="track.type === 'disc_separator'" class="dj-tt__disc">Disc {{ track.number }}</div>
				<div
					v-else
					class="dj-dz__row"
					:class="{
						'is-owned': isOwned(track),
						'is-current': isCurrent(rows.indexOf(track)),
						'no-album': type === 'album',
					}"
					@click="touch && playFrom(rows.indexOf(track))"
					@dblclick="!touch && playFrom(rows.indexOf(track))"
					@contextmenu.prevent="openMenu(track)"
				>
					<span class="c-check" @click.stop>
						<input v-model="track.selected" type="checkbox" />
					</span>
					<span class="c-num">
						<button
							v-if="playable[rows.indexOf(track)]"
							class="dj-dz__play"
							:title="isOwned(track) ? 'Play from your library' : 'Play 30s preview'"
							@click.stop="playFrom(rows.indexOf(track))"
						>
							<DjIcon
								:name="isCurrent(rows.indexOf(track)) && player.isPlaying ? 'pause' : 'play'"
								:size="14"
							/>
						</button>
						<span class="dj-dz__n">
							<span v-if="isCurrent(rows.indexOf(track)) && player.isPlaying" class="dj-eqbars"><i></i><i></i><i></i></span>
							<template v-else>{{ type === "album" ? track.track_position : rows.indexOf(track) + 1 }}</template>
						</span>
					</span>
					<span class="c-title truncate">
						<template v-if="type === 'spotifyPlaylist'">{{ track.name }}</template>
						<template v-else>
							{{
								track.title +
								(track.title_version && track.title.indexOf(track.title_version) == -1 ? " " + track.title_version : "")
							}}
						</template>
						<i
							v-if="track.explicit_lyrics || track.explicit"
							class="material-icons dj-explicit dj-explicit--sm"
							title="Explicit"
							>explicit</i
						>
						<span v-if="isOwned(track)" class="dj-owned" title="Already in your library — will be skipped when downloading">
							<DjIcon name="check" :size="14" /> In Library
						</span>
						<span class="dj-dz__sub truncate">
							<template v-if="type === 'spotifyPlaylist'">{{ track.artists?.[0]?.name }}</template>
							<template v-else>
								{{ track.artist?.name }}<template v-if="type !== 'album' && track.album?.title"> · {{ track.album.title }}</template>
							</template>
							<template v-if="!playable[rows.indexOf(track)]"> · no preview</template>
						</span>
					</span>
					<template v-if="type === 'spotifyPlaylist'">
						<span class="c-artist truncate">{{ track.artists?.[0]?.name }}</span>
						<span class="c-album truncate">{{ track.album?.name }}</span>
						<span class="c-dur">{{ convertDuration(Math.floor(track.duration_ms / 1000)) }}</span>
					</template>
					<template v-else>
						<router-link class="c-artist truncate" :to="{ name: 'Artist', params: { id: track.artist.id } }">
							{{ track.artist.name }}
						</router-link>
						<router-link
							v-if="type !== 'album'"
							class="c-album truncate"
							:to="{ name: 'Album', params: { id: track.album.id } }"
						>
							{{ track.album.title }}
						</router-link>
						<span class="c-dur">{{ formatTime(track.duration) }}</span>
					</template>
					<span class="c-actions">
						<button
							v-if="playable[rows.indexOf(track)]"
							class="dj-iconbtn dj-iconbtn--sm"
							title="Play Next"
							@click.stop="player.playNext(playable[rows.indexOf(track)])"
						>
							<DjIcon name="playNext" :size="16" />
						</button>
						<button
							v-if="!isOwned(track)"
							class="dj-iconbtn dj-iconbtn--sm"
							title="Download"
							@click.stop="download(linkOf(track))"
						>
							<DjIcon name="download" :size="16" />
						</button>
					</span>
					<button class="dj-iconbtn dj-iconbtn--sm dj-dz__more" title="More" @click.stop="openMenu(track)">
						<DjIcon name="more" :size="18" />
					</button>
				</div>
			</template>
		</div>
		<p v-if="label" class="dj-album__foot">{{ label }}</p>
	</div>
</template>

<style>
.dj-explicit {
	font-size: 20px !important;
	vertical-align: middle;
	color: var(--text-tertiary);
}
.dj-explicit--sm {
	font-size: 15px !important;
	margin-left: 4px;
}
.dj-ownbar {
	display: flex;
	align-items: center;
	gap: 8px;
	margin: -6px 0 16px;
	font-size: 12.5px;
	color: var(--text-secondary);
}
.dj-ownbar b {
	color: var(--text-primary);
}
.dj-ownbar__ring {
	width: 16px;
	height: 16px;
	border-radius: 50%;
	background: conic-gradient(var(--accent) var(--p), var(--slider-track) 0);
	-webkit-mask: radial-gradient(circle, transparent 4px, #000 4.5px);
	mask: radial-gradient(circle, transparent 4px, #000 4.5px);
}
.dj-dz {
	font-size: 13px;
	--cols: 28px 36px minmax(150px, 2fr) minmax(100px, 1.2fr) minmax(100px, 1.2fr) 52px 70px 30px;
}
.dj-dz__sub {
	display: none;
}
.dj-dz__more {
	opacity: 0.5;
}
.dj-dz__row:hover .dj-dz__more {
	opacity: 1;
}
.dj-dz__head,
.dj-dz__row {
	display: grid;
	grid-template-columns: var(--cols);
	align-items: center;
	gap: 10px;
	padding: 0 10px;
}
.dj-dz__row.no-album,
.dj-dz__head.no-album {
	grid-template-columns: 28px 36px minmax(150px, 2fr) minmax(100px, 1.2fr) 52px 70px 30px;
}
.dj-dzlist .dj-dz__head {
	height: 30px;
	font-size: 12px;
	color: var(--text-secondary);
	border-bottom: 1px solid var(--hairline);
	margin-bottom: 2px;
}
.dj-dz__row {
	height: 44px;
	border-bottom: 1px solid var(--hairline);
	color: var(--text-primary);
}
.dj-dz__row:hover {
	background: var(--hover-bg);
	border-radius: 6px;
}
.dj-dz__row.is-owned .c-title {
	color: var(--text-secondary);
}
.dj-dz__row.is-current .c-title {
	color: var(--accent) !important;
}
.dj-dz__row .c-title {
	display: flex;
	align-items: center;
	gap: 6px;
}
.dj-dz__row .dj-owned {
	margin-left: 6px;
}
.c-check input {
	margin: 0 !important;
}
.c-num {
	position: relative;
	display: flex;
	align-items: center;
	justify-content: center;
	color: var(--text-tertiary);
	font-variant-numeric: tabular-nums;
}
.dj-dz__play {
	display: none;
	align-items: center;
	justify-content: center;
	border: 0;
	background: none;
	color: var(--text-primary);
	cursor: pointer;
	padding: 4px;
}
.dj-dz__row:hover .dj-dz__play {
	display: flex;
}
.dj-dz__row:hover .dj-dz__n {
	display: none;
}
.dj-dz .c-artist,
.dj-dz .c-album {
	color: var(--text-secondary) !important;
	text-decoration: none;
}
.dj-dz a.c-artist:hover,
.dj-dz a.c-album:hover {
	text-decoration: underline;
}
.dj-dz .c-actions {
	display: flex;
	justify-content: flex-end;
	opacity: 0;
}
.dj-dz__row:hover .c-actions {
	opacity: 1;
}
@media (max-width: 900px) {
	.dj-dz {
		--cols: 28px 36px minmax(140px, 1fr) 52px 60px 30px;
	}
	.dj-dz .c-artist,
	.dj-dz .c-album,
	.dj-dz .c-artist-h,
	.dj-dz .c-album-h {
		display: none;
	}
	.dj-dz__row.no-album,
	.dj-dz__head.no-album {
		grid-template-columns: var(--cols);
	}
}
/* phones: number, title with artist underneath, "…" — tap a row to play */
@media (max-width: 767px) {
	.dj-dz,
	.dj-dz__row.no-album {
		--cols: 26px minmax(0, 1fr) 44px;
		grid-template-columns: var(--cols);
	}
	.dj-dz__head,
	.dj-dz .c-check,
	.dj-dz .c-dur,
	.dj-dz .c-actions {
		display: none !important;
	}
	.dj-dz__row {
		height: 58px;
		gap: 10px;
		padding: 0 2px;
		-webkit-tap-highlight-color: transparent;
	}
	.dj-dz__row:hover {
		background: transparent;
	}
	.dj-dz__row:active {
		background: var(--hover-bg);
	}
	.dj-dz__row .c-title {
		display: block;
		font-size: 14.5px;
		font-weight: 500;
		line-height: 1.3;
	}
	.dj-dz__row .dj-owned {
		margin-left: 4px;
		font-size: 10px;
	}
	.dj-dz__sub {
		display: block;
		font-size: 12.5px;
		font-weight: 400;
		color: var(--text-secondary);
	}
	.dj-dz__more {
		opacity: 1;
		width: 44px !important;
		height: 44px !important;
		border-radius: 8px !important;
	}
	.dj-dz__row:hover .dj-dz__play {
		display: none;
	}
	.dj-dz__row:hover .dj-dz__n {
		display: inline;
	}
}
</style>
