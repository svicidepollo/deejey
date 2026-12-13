<script setup lang="ts">
/**
 * Home: personal first (continue playing, quick picks, recently played, your
 * playlists, top artists, picks for you), then what's new in the library and
 * popular Deezer releases.
 */
import MediaTile from "@/components/music/MediaTile.vue";
import PlaylistCover from "@/components/music/PlaylistCover.vue";
import TrackTile from "@/components/music/TrackTile.vue";
import DjArtwork from "@/components/player/DjArtwork.vue";
import DjIcon from "@/components/player/DjIcon.vue";
import { getHomeData } from "@/data/home";
import { useAuthStore } from "@/stores/auth";
import { useLoginStore } from "@/stores/login";
import { savedToPlayer, useMeStore } from "@/stores/me";
import { usePlayerStore } from "@/stores/player";
import { useDzPlayable } from "@/use/dz-tracks";
import { formatTime } from "@/utils/format";
import { getJson, libraryCoverUrl } from "@/utils/media-urls";
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";

interface LibAlbum {
	id: string;
	title: string;
	artist: string;
	year: number | null;
	addedAt: number;
	trackCount: number;
}

const { t } = useI18n();
const auth = useAuthStore();
const loginStore = useLoginStore();
const me = useMeStore();
const player = usePlayerStore();

const popularPlaylists = ref<any[]>([]);
const popularAlbums = ref<any[]>([]);
const recentAlbums = ref<LibAlbum[]>([]);

const greeting = computed(() => {
	const h = new Date().getHours();
	const part = h < 5 ? "Good night" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
	return `${part}, ${auth.user?.username ?? ""}`;
});

const o = computed(() => me.overview);
const resume = computed(() => {
	const r = o.value?.resume;
	if (!r) return null;
	// "Continue" only makes sense for something that isn't playing right now
	if (player.current?.key === savedToPlayer(r.track).key && player.isPlaying) return null;
	return r;
});
const resumeTrack = computed(() => (resume.value ? savedToPlayer(resume.value.track) : null));
const resumeProgress = computed(() => {
	const r = resume.value;
	const d = r?.track.duration || (resumeTrack.value?.kind === "preview" ? 30 : 0);
	return r && d ? Math.min(1, r.position / d) : 0;
});
const recent = computed(() => (o.value?.recent ?? []).map(savedToPlayer));
const mix = useDzPlayable(computed(() => me.recs?.mix ?? []));
const hasHistory = computed(() => (o.value?.stats.plays ?? 0) > 0);

onMounted(async () => {
	me.load();
	me.loadRecs();
	getJson<LibAlbum[]>("library/albums")
		.then((albums) => (recentAlbums.value = albums.sort((a, b) => b.addedAt - a.addedAt).slice(0, 16)))
		.catch(() => {});
	try {
		const home = await getHomeData();
		popularPlaylists.value = home?.playlists?.data ?? [];
		popularAlbums.value = home?.albums?.data ?? [];
	} catch {
		/* Deezer unreachable */
	}
});

function continuePlaying() {
	if (!resume.value || !resumeTrack.value) return;
	player.resumeTrack(resumeTrack.value, resume.value.position);
}
function playMix(shuffle = false) {
	if (mix.value.length) player.playTracks(mix.value, 0, { shuffle });
}
async function playLoved() {
	const loved = await me.getLoved();
	if (loved.length) player.playTracks(loved.map(savedToPlayer), 0, { shuffle: true });
}
async function playPlaylist(id: string) {
	const p = await me.getPlaylist(id);
	if (p.tracks.length) player.playTracks(p.tracks.map(savedToPlayer), 0, { shuffle: false });
}
const ago = (at: number) => {
	const m = Math.round((Date.now() - at) / 60000);
	if (m < 1) return "just now";
	if (m < 60) return `${m} min ago`;
	const h = Math.round(m / 60);
	if (h < 24) return `${h} hr ago`;
	const d = Math.round(h / 24);
	return d === 1 ? "yesterday" : `${d} days ago`;
};
</script>

<template>
	<div class="dj-home">
		<header class="dj-home__head">
			<h1 class="dj-page-title" style="margin-bottom: 4px">{{ greeting }}</h1>
			<p v-if="o && hasHistory" class="dj-meta">
				{{ o.stats.minutes.toLocaleString() }} minutes of music in the last 30 days
				<template v-if="o.topArtists[0]"> · most played: {{ o.topArtists[0].name }}</template>
			</p>
			<p v-else class="dj-meta">Play, love and save songs and Deejey will learn what you like.</p>
		</header>

		<!-- Continue playing -->
		<section v-if="resume && resumeTrack" class="dj-continue" role="button" tabindex="0" @click="continuePlaying" @keyup.enter="continuePlaying">
			<DjArtwork :src="resumeTrack.cover" radius="10px" class="dj-continue__art" :lazy="false" />
			<div class="dj-continue__body">
				<div class="dj-mixcard__kicker">Continue playing · {{ ago(resume.at) }}</div>
				<div class="dj-continue__title truncate">{{ resumeTrack.title }}</div>
				<div class="dj-continue__sub truncate">{{ resumeTrack.artist }}<template v-if="resumeTrack.album"> · {{ resumeTrack.album }}</template></div>
				<div class="dj-continue__bar"><span :style="{ width: `${resumeProgress * 100}%` }"></span></div>
				<div class="dj-continue__time">{{ formatTime(resume.position) }}<template v-if="resume.track.duration"> / {{ formatTime(resume.track.duration) }}</template></div>
			</div>
			<span class="dj-continue__play"><DjIcon name="play" :size="22" /></span>
		</section>

		<!-- Quick picks -->
		<section class="dj-quick">
			<button class="dj-quick__item" @click="playMix(false)" :disabled="!mix.length">
				<span class="dj-quick__icon" style="background: linear-gradient(135deg, #fa2d48, #7a2cff)"><i class="material-icons">auto_awesome</i></span>
				<span class="dj-quick__text"><b>Discovery Mix</b><small>{{ mix.length ? `${mix.length} new songs` : me.recsLoading ? "Building…" : "Not ready yet" }}</small></span>
			</button>
			<router-link :to="{ name: 'My Playlist', params: { id: 'loved' } }" class="dj-quick__item">
				<span class="dj-quick__icon" style="background: linear-gradient(135deg, #fa2d48, #a1126b)"><i class="material-icons">favorite</i></span>
				<span class="dj-quick__text"><b>Loved Songs</b><small>{{ o?.loved.count ?? 0 }} song{{ o?.loved.count === 1 ? "" : "s" }}</small></span>
				<button v-if="o?.loved.count" class="dj-quick__play" title="Shuffle Loved Songs" @click.prevent.stop="playLoved">
					<i class="material-icons">shuffle</i>
				</button>
			</router-link>
			<router-link
				v-for="p in me.playlists.slice(0, 4)"
				:key="p.id"
				:to="{ name: 'My Playlist', params: { id: p.id } }"
				class="dj-quick__item"
			>
				<PlaylistCover :covers="p.covers" :size="48" />
				<span class="dj-quick__text"><b class="truncate">{{ p.name }}</b><small>{{ p.count }} song{{ p.count === 1 ? "" : "s" }}</small></span>
				<button v-if="p.count" class="dj-quick__play" title="Play" @click.prevent.stop="playPlaylist(p.id)">
					<i class="material-icons">play_arrow</i>
				</button>
			</router-link>
			<router-link v-if="!me.playlists.length" :to="{ name: 'My Playlists' }" class="dj-quick__item">
				<span class="dj-quick__icon" style="background: var(--segmented-bg); color: var(--accent)"><i class="material-icons">add</i></span>
				<span class="dj-quick__text"><b>New Playlist</b><small>Only you can see it</small></span>
			</router-link>
		</section>

		<!-- Recently played -->
		<section v-if="recent.length" class="dj-section">
			<div class="dj-section__head">
				<h2 class="dj-section__title">Recently Played</h2>
				<router-link class="dj-section__link" :to="{ name: 'Recently Played' }">See All</router-link>
			</div>
			<div class="dj-shelf">
				<TrackTile
					v-for="(tr, i) in recent.slice(0, 20)"
					:key="tr.key"
					:track="tr"
					@play="player.playTracks(recent, i, { shuffle: false })"
				/>
			</div>
		</section>

		<!-- Picks for you -->
		<section v-if="mix.length || me.recsLoading" class="dj-section">
			<div class="dj-section__head">
				<div>
					<h2 class="dj-section__title">Picks for You</h2>
					<p class="dj-section__sub">New to you, based on {{ me.recs?.personalized ? "your listening" : "your library and what's popular" }}</p>
				</div>
				<router-link class="dj-section__link" :to="{ name: 'Charts' }">More in Browse</router-link>
			</div>
			<div v-if="!mix.length" class="dj-shelf">
				<div v-for="n in 6" :key="n" class="dj-skeleton" style="aspect-ratio: 1"></div>
			</div>
			<div v-else class="dj-shelf">
				<TrackTile
					v-for="(tr, i) in mix.slice(0, 12)"
					:key="tr.key"
					:track="tr"
					:sub="me.recs?.mix[i]?.reason"
					recommended
					@play="player.playTracks(mix, i, { shuffle: false })"
				/>
			</div>
		</section>

		<!-- Top artists -->
		<section v-if="(o?.topArtists.length ?? 0) > 1" class="dj-section">
			<div class="dj-section__head">
				<div>
					<h2 class="dj-section__title">Your Top Artists</h2>
					<p class="dj-section__sub">Last 90 days</p>
				</div>
			</div>
			<div class="dj-shelf">
				<MediaTile
					v-for="a in o!.topArtists"
					:key="a.name"
					round
					:to="a.deezerArtistId ? { name: 'Artist', params: { id: a.deezerArtistId } } : { name: 'Search', query: { term: a.name } }"
					:image="a.cover"
					:title="a.name"
					:sub="`${a.plays} play${a.plays === 1 ? '' : 's'}`"
				/>
			</div>
		</section>

		<!-- Recently added -->
		<section v-if="recentAlbums.length" class="dj-section">
			<div class="dj-section__head">
				<h2 class="dj-section__title">Recently Added to the Library</h2>
				<router-link class="dj-section__link" :to="{ name: 'Library Recent' }">See All</router-link>
			</div>
			<div class="dj-shelf">
				<MediaTile
					v-for="a in recentAlbums"
					:key="a.id"
					:to="{ name: 'Library Album', params: { id: a.id } }"
					:image="libraryCoverUrl(a.id)"
					:title="a.title"
					:sub="a.artist"
				/>
			</div>
		</section>

		<!-- Deezer not connected -->
		<section v-if="!loginStore.isLoggedIn" class="dj-empty" style="margin-bottom: 26px; text-align: left">
			<template v-if="auth.isMaster">
				{{ t("home.needTologin") }}
				<div style="margin-top: 10px">
					<router-link :to="{ name: 'Settings' }" class="dj-btn">{{ t("home.openSettings") }}</router-link>
				</div>
			</template>
			<template v-else>Deezer isn't connected yet. Ask the master account to sign in to Deezer in Settings.</template>
		</section>

		<!-- Popular on Deezer -->
		<section v-if="popularPlaylists.length" class="dj-section">
			<div class="dj-section__head"><h2 class="dj-section__title">{{ t("home.sections.popularPlaylists") }}</h2></div>
			<div class="dj-shelf">
				<MediaTile
					v-for="p in popularPlaylists"
					:key="p.id"
					:to="{ name: 'Playlist', params: { id: p.id } }"
					:image="p.picture_medium"
					:title="p.title"
					:sub="`${p.nb_tracks} songs`"
				/>
			</div>
		</section>

		<section v-if="popularAlbums.length" class="dj-section">
			<div class="dj-section__head"><h2 class="dj-section__title">{{ t("home.sections.popularAlbums") }}</h2></div>
			<div class="dj-shelf">
				<MediaTile
					v-for="a in popularAlbums"
					:key="a.id"
					:to="{ name: 'Album', params: { id: a.id } }"
					:image="a.cover_medium"
					:title="a.title"
					:sub="a.artist?.name"
				/>
			</div>
		</section>
	</div>
</template>

<style>
.dj-home__head {
	margin-bottom: 18px;
}
.dj-continue {
	display: flex;
	align-items: center;
	gap: 16px;
	padding: 14px;
	margin-bottom: 18px;
	border-radius: 14px;
	background: var(--segmented-bg);
	border: 1px solid var(--hairline);
	cursor: pointer;
	max-width: 720px;
}
.dj-continue:hover {
	background: var(--nav-active-bg);
}
.dj-continue__art {
	width: 76px;
	height: 76px;
	flex-shrink: 0;
}
.dj-continue__body {
	flex: 1;
	min-width: 0;
}
.dj-continue .dj-mixcard__kicker {
	color: var(--accent);
}
.dj-continue__title {
	font-size: 17px;
	font-weight: 700;
	margin-top: 2px;
}
.dj-continue__sub {
	font-size: 13px;
	color: var(--text-secondary);
}
.dj-continue__bar {
	height: 4px;
	border-radius: 2px;
	background: var(--hairline);
	margin-top: 8px;
	overflow: hidden;
}
.dj-continue__bar span {
	display: block;
	height: 100%;
	background: var(--accent);
}
.dj-continue__time {
	font-size: 11.5px;
	color: var(--text-tertiary);
	margin-top: 3px;
	font-variant-numeric: tabular-nums;
}
.dj-continue__play {
	width: 46px;
	height: 46px;
	border-radius: 50%;
	flex-shrink: 0;
	display: flex;
	align-items: center;
	justify-content: center;
	background: var(--accent);
	color: #fff;
}
.dj-quick {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
	gap: 10px;
	margin-bottom: 30px;
}
.dj-quick__item {
	display: flex;
	align-items: center;
	gap: 12px;
	min-width: 0;
	padding: 0 10px 0 0;
	height: 58px;
	border-radius: 10px;
	overflow: hidden;
	border: 0;
	background: var(--segmented-bg);
	color: var(--text-primary) !important;
	text-decoration: none;
	font: inherit;
	text-align: left;
	cursor: pointer;
}
.dj-quick__item:hover:not(:disabled) {
	background: var(--nav-active-bg);
}
.dj-quick__item:disabled {
	opacity: 0.6;
	cursor: default;
}
.dj-quick__item .dj-plcover {
	width: 58px !important;
	height: 58px !important;
	border-radius: 0;
	box-shadow: none;
}
.dj-quick__icon {
	width: 58px;
	height: 58px;
	flex-shrink: 0;
	display: flex;
	align-items: center;
	justify-content: center;
	color: #fff;
}
.dj-quick__text {
	display: flex;
	flex-direction: column;
	min-width: 0;
	flex: 1;
}
.dj-quick__text b {
	font-size: 14px;
	font-weight: 600;
}
.dj-quick__text small {
	font-size: 12px;
	color: var(--text-secondary);
}
.dj-quick__play {
	width: 34px;
	height: 34px;
	border-radius: 50%;
	border: 0;
	flex-shrink: 0;
	display: flex;
	align-items: center;
	justify-content: center;
	background: var(--accent);
	color: #fff;
	cursor: pointer;
	opacity: 0;
	transition: opacity 0.15s;
}
.dj-quick__item:hover .dj-quick__play {
	opacity: 1;
}
.dj-quick__play i {
	font-size: 20px;
}
@media (max-width: 767px), (hover: none) {
	.dj-quick {
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 8px;
		margin-bottom: 24px;
	}
	.dj-quick__item {
		height: 52px;
		gap: 8px;
		padding-right: 6px;
	}
	.dj-quick__item .dj-plcover,
	.dj-quick__icon {
		width: 52px !important;
		height: 52px !important;
	}
	.dj-quick__text b {
		font-size: 12.5px;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.dj-quick__text small {
		font-size: 11px;
	}
	.dj-quick__play {
		display: none;
	}
	.dj-continue {
		gap: 12px;
		padding: 10px;
	}
	.dj-continue__art {
		width: 60px;
		height: 60px;
	}
	.dj-continue__title {
		font-size: 15px;
	}
	.dj-continue__play {
		width: 40px;
		height: 40px;
	}
}
</style>
