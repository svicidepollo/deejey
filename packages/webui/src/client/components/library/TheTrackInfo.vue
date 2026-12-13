<script setup lang="ts">
import DjArtwork from "@/components/player/DjArtwork.vue";
import DjIcon from "@/components/player/DjIcon.vue";
import { useAuthStore } from "@/stores/auth";
import { useLibraryStore } from "@/stores/library";
import { fromLibraryTrack, usePlayerStore } from "@/stores/player";
import { formatBytes, formatTime } from "@/utils/format";
import { getJson, libraryCoverUrl } from "@/utils/media-urls";
import { toast } from "@/utils/toasts";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";

const library = useLibraryStore();
const player = usePlayerStore();
const auth = useAuthStore();
const router = useRouter();

const info = ref<any | null>(null);
const dupes = ref<any[]>([]);
const loading = ref(false);
const error = ref("");

async function load(id: string | null) {
	info.value = null;
	dupes.value = [];
	error.value = "";
	if (!id) return;
	loading.value = true;
	try {
		info.value = await getJson(`library/track/${id}`);
		dupes.value = await Promise.all(
			(info.value.duplicates ?? []).slice(0, 10).map((d: string) => getJson(`library/track/${d}`).catch(() => null))
		).then((r) => r.filter(Boolean));
	} catch {
		error.value = "This song is no longer in your library.";
	} finally {
		loading.value = false;
	}
}
watch(() => library.infoId, load, { immediate: true });
// Re-read after a rescan (e.g. file replaced) while the sheet is open
watch(
	() => library.version,
	() => library.infoId && load(library.infoId)
);

const quality = computed(() => {
	const t = info.value;
	if (!t) return "";
	const parts = [t.format?.toUpperCase()];
	if (t.lossless) parts.push("Lossless");
	if (t.bitsPerSample) parts.push(`${t.bitsPerSample}-bit`);
	if (t.sampleRate) parts.push(`${(t.sampleRate / 1000).toFixed(1).replace(/\.0$/, "")} kHz`);
	if (t.bitrate) parts.push(`${t.bitrate} kbps`);
	return parts.filter(Boolean).join(" · ");
});

const rows = computed(() => {
	const t = info.value;
	if (!t) return [];
	const date = (ms: number) => (ms ? new Date(ms).toLocaleString() : "—");
	return [
		["Album Artist", t.albumArtist],
		["Album", t.album],
		["Track", t.trackNo ? `${t.trackNo}${t.albumTrackCount ? ` of ${t.albumTrackCount}` : ""}` : "—"],
		["Disc", t.discNo ?? "—"],
		["Year", t.year ?? "—"],
		["Genre", t.genre || "—"],
		["Duration", formatTime(t.duration)],
		["Quality", quality.value],
		["File Size", formatBytes(t.size)],
		["ISRC", t.isrc || "—"],
		["Lyrics", t.hasLrc ? "Synced .lrc file" : "From tags / online"],
		["Date Added", date(t.addedAt)],
		["Modified", date(t.modifiedAt)],
	];
});

function close() {
	library.closeInfo();
}
function play() {
	if (info.value) player.playTrack(fromLibraryTrack(info.value));
}
function goAlbum() {
	if (!info.value) return;
	router.push({ name: "Library Album", params: { id: info.value.albumId } });
	close();
}
function goArtist() {
	if (!info.value) return;
	router.push({ name: "Library Artist", params: { id: info.value.artistId } });
	close();
}
async function copyPath() {
	try {
		await navigator.clipboard.writeText(info.value.path);
		toast("File path copied", "content_copy");
	} catch {
		/* clipboard blocked (non-HTTPS) */
	}
}
async function del(t: any) {
	const deleted = await library.deleteTracks([t]);
	if (deleted.includes(t.id)) {
		if (t.id === info.value?.id) close();
		else dupes.value = dupes.value.filter((d) => d.id !== t.id);
	}
}
function show(id: string) {
	library.openInfo(id);
}

function onKey(e: KeyboardEvent) {
	if (e.key === "Escape" && library.infoId) {
		e.stopImmediatePropagation();
		close();
	}
}
onMounted(() => window.addEventListener("keydown", onKey));
onBeforeUnmount(() => window.removeEventListener("keydown", onKey));
</script>

<template>
	<Transition name="dj-fade">
		<div v-if="library.infoId" class="dj-info" @click.self="close">
			<div class="dj-info__card" role="dialog" aria-label="Song info">
				<button class="dj-iconbtn dj-info__close" title="Close" @click="close"><i class="material-icons">close</i></button>

				<p v-if="error" class="dj-meta" style="padding: 30px; text-align: center">{{ error }}</p>
				<p v-else-if="loading && !info" class="dj-meta" style="padding: 30px; text-align: center">Loading…</p>

				<template v-if="info">
					<div class="dj-info__head">
						<DjArtwork :src="libraryCoverUrl(info.albumId)" radius="8px" class="dj-info__art" />
						<div class="dj-info__titles">
							<h2 class="dj-info__title">{{ info.title }}</h2>
							<a class="dj-info__link" @click="goArtist">{{ info.artist }}</a>
							<a class="dj-info__link dj-info__link--dim" @click="goAlbum">{{ info.album }}</a>
							<div class="dj-info__actions">
								<button class="dj-btn dj-btn--small" @click="play"><DjIcon name="play" :size="13" /> Play</button>
								<button class="dj-btn dj-btn--small dj-btn--ghost" @click="player.playNext(fromLibraryTrack(info))">Play Next</button>
								<button class="dj-btn dj-btn--small dj-btn--ghost" @click="goAlbum">Go to Album</button>
							</div>
						</div>
					</div>

					<dl class="dj-info__grid">
						<template v-for="[k, v] in rows" :key="k">
							<dt>{{ k }}</dt>
							<dd>{{ v }}</dd>
						</template>
					</dl>

					<div class="dj-info__file">
						<div class="dj-info__label">File</div>
						<code class="dj-info__path" :title="info.path">{{ info.path }}</code>
						<div class="dj-info__fileactions">
							<button class="dj-btn dj-btn--small dj-btn--ghost" @click="copyPath">Copy Path</button>
							<button
								v-if="auth.canDelete"
								class="dj-btn dj-btn--small dj-btn--danger"
								@click="del(info)"
							>
								<i class="material-icons" style="font-size: 16px">delete</i> Delete from Drive
							</button>
						</div>
					</div>

					<div v-if="dupes.length" class="dj-info__dupes">
						<div class="dj-info__label">Other copies in your library</div>
						<div v-for="d in dupes" :key="d.id" class="dj-info__dupe">
							<div class="dj-info__dupemeta" @click="show(d.id)">
								<b>{{ d.album }}</b>
								<span class="dj-meta">
									{{ d.format?.toUpperCase() }}{{ d.lossless ? " · Lossless" : d.bitrate ? ` · ${d.bitrate} kbps` : "" }} ·
									{{ formatTime(d.duration) }} · {{ formatBytes(d.size) }}
								</span>
								<code class="dj-info__path dj-info__path--sm">{{ d.path }}</code>
							</div>
							<button v-if="auth.canDelete" class="dj-iconbtn dj-iconbtn--sm dj-danger" title="Delete this copy" @click="del(d)">
								<i class="material-icons" style="font-size: 18px">delete</i>
							</button>
						</div>
					</div>
				</template>
			</div>
		</div>
	</Transition>
</template>

<style>
.dj-info {
	position: fixed;
	inset: 0;
	z-index: 1100;
	display: flex;
	align-items: center;
	justify-content: center;
	padding: 20px;
	background: rgba(0, 0, 0, 0.45);
}
.dj-info__card {
	position: relative;
	width: 100%;
	max-width: 600px;
	max-height: calc(100vh - 40px);
	overflow-y: auto;
	padding: 22px 24px;
	border-radius: 14px;
	background: var(--popover-bg, var(--sidebar-bg-solid, #2a2a2c));
	border: 1px solid var(--hairline);
	box-shadow: 0 24px 60px rgba(0, 0, 0, 0.5);
	color: var(--text-primary);
	font-size: 13px;
}
.dj-info__close {
	position: absolute !important;
	top: 10px;
	right: 10px;
}
.dj-info__head {
	display: flex;
	gap: 18px;
	margin-bottom: 18px;
}
.dj-info__art {
	width: 120px;
	height: 120px;
	flex-shrink: 0;
}
.dj-info__titles {
	min-width: 0;
	display: flex;
	flex-direction: column;
	gap: 2px;
	padding-right: 28px;
}
.dj-info__title {
	margin: 0 0 2px;
	font-size: 19px;
	font-weight: 700;
	line-height: 1.25;
}
.dj-info__link {
	color: var(--accent) !important;
	cursor: pointer;
	text-decoration: none;
	font-size: 14px;
}
.dj-info__link--dim {
	color: var(--text-secondary) !important;
}
.dj-info__link:hover {
	text-decoration: underline;
}
.dj-info__actions {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
	margin-top: 10px;
}
.dj-info__grid {
	display: grid;
	grid-template-columns: 110px 1fr;
	gap: 6px 14px;
	margin: 0 0 16px;
}
.dj-info__grid dt {
	color: var(--text-secondary);
	text-align: right;
}
.dj-info__grid dd {
	margin: 0;
	word-break: break-word;
}
.dj-info__label {
	font-size: 11px;
	font-weight: 700;
	text-transform: uppercase;
	letter-spacing: 0.04em;
	color: var(--text-tertiary);
	margin-bottom: 6px;
}
.dj-info__file,
.dj-info__dupes {
	border-top: 1px solid var(--hairline);
	padding-top: 14px;
	margin-top: 4px;
}
.dj-info__path {
	display: block;
	padding: 8px 10px;
	border-radius: 8px;
	background: var(--search-bg);
	font-size: 11.5px;
	word-break: break-all;
	color: var(--text-secondary);
}
.dj-info__path--sm {
	margin-top: 4px;
	padding: 4px 8px;
	font-size: 10.5px;
}
.dj-info__fileactions {
	display: flex;
	gap: 8px;
	margin-top: 10px;
}
.dj-info__dupes {
	margin-top: 16px;
}
.dj-info__dupe {
	display: flex;
	align-items: center;
	gap: 10px;
	padding: 8px 0;
}
.dj-info__dupe + .dj-info__dupe {
	border-top: 1px solid var(--hairline);
}
.dj-info__dupemeta {
	flex: 1;
	min-width: 0;
	display: flex;
	flex-direction: column;
	cursor: pointer;
}
.dj-danger {
	color: #ff4d64 !important;
}
@media (max-width: 560px) {
	.dj-info__head {
		flex-direction: column;
	}
	.dj-info__grid {
		grid-template-columns: 90px 1fr;
	}
}
</style>
