<script setup lang="ts">
import DjIcon from "@/components/player/DjIcon.vue";
import { useLibraryStore } from "@/stores/library";
import { formatBytes, formatLongDuration } from "@/utils/format";
import { toast } from "@/utils/toasts";
import { computed, onMounted, ref, watch } from "vue";

const library = useLibraryStore();

const folders = ref<string[]>([]);
const newFolder = ref("");
const skipOwnedTracks = ref(true);
const matchByTitle = ref(true);
const lrclib = ref(true);
const autoScanMinutes = ref(30);
const dirty = ref(false);
const saving = ref(false);

function syncFromStats() {
	const s = library.stats;
	if (!s) return;
	folders.value = [...s.config.folders];
	skipOwnedTracks.value = s.skipOwnedTracks;
	matchByTitle.value = s.config.matchByTitle;
	lrclib.value = s.config.lrclib;
	autoScanMinutes.value = s.config.autoScanMinutes;
	dirty.value = false;
}
onMounted(async () => {
	await library.refreshStats();
	syncFromStats();
});
watch(() => library.stats, () => !dirty.value && syncFromStats());

function addFolder() {
	const f = newFolder.value.trim();
	if (!f || folders.value.includes(f)) return;
	folders.value.push(f);
	newFolder.value = "";
	dirty.value = true;
}
function removeFolder(i: number) {
	folders.value.splice(i, 1);
	dirty.value = true;
}

async function save() {
	if (newFolder.value.trim()) addFolder();
	saving.value = true;
	try {
		await library.saveSettings({
			folders: folders.value,
			skipOwnedTracks: skipOwnedTracks.value,
			matchByTitle: matchByTitle.value,
			lrclib: lrclib.value,
			autoScanMinutes: Number(autoScanMinutes.value),
		});
		dirty.value = false;
		toast("Library settings saved", "done", true);
	} finally {
		saving.value = false;
	}
}

const stats = computed(() => library.stats);
const losslessPct = computed(() =>
	stats.value?.tracks ? Math.round((stats.value.lossless / stats.value.tracks) * 100) : 0
);
const formatList = computed(() =>
	Object.entries(stats.value?.formats ?? {})
		.sort((a, b) => b[1] - a[1])
		.map(([f, n]) => ({ f: f.toUpperCase(), n }))
);
const lastScan = computed(() =>
	library.status?.lastScan ? new Date(library.status.lastScan).toLocaleString() : "Never"
);
</script>

<template>
	<div class="dj-libset">
		<h1 class="dj-page-title">Library</h1>

		<section v-if="stats" class="dj-stats">
			<div class="dj-stat"><b>{{ stats.tracks.toLocaleString() }}</b><span>Songs</span></div>
			<div class="dj-stat"><b>{{ stats.albums.toLocaleString() }}</b><span>Albums</span></div>
			<div class="dj-stat"><b>{{ stats.artists.toLocaleString() }}</b><span>Artists</span></div>
			<div class="dj-stat"><b>{{ formatBytes(stats.size) }}</b><span>On disk</span></div>
			<div class="dj-stat"><b>{{ formatLongDuration(stats.duration) }}</b><span>of music</span></div>
			<div class="dj-stat"><b>{{ losslessPct }}%</b><span>Lossless</span></div>
		</section>
		<p v-if="formatList.length" class="dj-formats">
			<span v-for="x in formatList" :key="x.f">{{ x.f }} <em>{{ x.n.toLocaleString() }}</em></span>
		</p>

		<section class="dj-panel">
			<header class="dj-panel__head">
				<div>
					<h3>Music Folders</h3>
					<p>Deejey scans these folders (and everything inside them) for audio files. Use paths as the server sees them — in Docker that's usually <code>/downloads</code>.</p>
				</div>
				<button class="dj-btn dj-btn--ghost" :disabled="library.isScanning" @click="library.scan()">
					<DjIcon name="refresh" :size="15" />
					{{ library.isScanning ? `Scanning ${library.scanProgress}%` : "Scan Now" }}
				</button>
			</header>
			<ul class="dj-folders">
				<li v-for="(f, i) in folders" :key="f">
					<i class="material-icons">folder</i>
					<span class="truncate">{{ f }}</span>
					<button class="dj-iconbtn dj-iconbtn--sm" title="Remove folder" @click="removeFolder(i)">
						<DjIcon name="close" :size="14" />
					</button>
				</li>
				<li v-if="!folders.length" class="dj-folders__none">No folders yet.</li>
			</ul>
			<div class="dj-folders__add">
				<input v-model="newFolder" type="text" placeholder="e.g. D:\Music or /mnt/media/music" @keyup.enter="addFolder" />
				<button class="dj-btn dj-btn--ghost" @click="addFolder">Add Folder</button>
			</div>
			<p class="dj-panel__note">Last scan: {{ lastScan }}<template v-if="library.status?.error"> · <span style="color: var(--accent)">{{ library.status.error }}</span></template></p>
		</section>

		<section class="dj-panel">
			<h3>Downloads</h3>
			<label class="dj-row">
				<div>
					<b>Skip songs I already own</b>
					<p>When you download an album or playlist, tracks that are already in your library are skipped instead of downloaded again.</p>
				</div>
				<span class="dj-switch"><input v-model="skipOwnedTracks" type="checkbox" @change="dirty = true" /><span></span></span>
			</label>
			<label class="dj-row">
				<div>
					<b>Match by artist &amp; title</b>
					<p>Besides exact ISRC codes, treat a song as owned when the artist, title and length match (handles files tagged by other apps).</p>
				</div>
				<span class="dj-switch"><input v-model="matchByTitle" type="checkbox" @change="dirty = true" /><span></span></span>
			</label>
		</section>

		<section class="dj-panel">
			<h3>Lyrics &amp; Scanning</h3>
			<label class="dj-row">
				<div>
					<b>Fetch lyrics from LRCLIB</b>
					<p>If a song has no .lrc file or embedded lyrics, look up time-synced lyrics on lrclib.net (sends the artist and title).</p>
				</div>
				<span class="dj-switch"><input v-model="lrclib" type="checkbox" @change="dirty = true" /><span></span></span>
			</label>
			<label class="dj-row">
				<div>
					<b>Rescan automatically</b>
					<p>Pick up files you add outside Deejey. New downloads are always added right away.</p>
				</div>
				<select v-model="autoScanMinutes" class="dj-select" @change="dirty = true">
					<option :value="0">Never</option>
					<option :value="15">Every 15 minutes</option>
					<option :value="30">Every 30 minutes</option>
					<option :value="60">Every hour</option>
					<option :value="360">Every 6 hours</option>
					<option :value="1440">Daily</option>
				</select>
			</label>
		</section>

		<div class="dj-libset__save">
			<button class="dj-btn" :disabled="!dirty || saving" @click="save">{{ saving ? "Saving…" : "Save Changes" }}</button>
		</div>
	</div>
</template>

<style>
.dj-libset {
	max-width: 860px;
}
.dj-stats {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
	gap: 10px;
	margin-bottom: 10px;
}
.dj-stat {
	padding: 14px 16px;
	border-radius: 12px;
	background: var(--lcd-bg);
	border: 1px solid var(--hairline);
}
.dj-stat b {
	display: block;
	font-size: 20px;
	font-weight: 700;
	font-variant-numeric: tabular-nums;
}
.dj-stat span {
	font-size: 12px;
	color: var(--text-secondary);
}
.dj-formats {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
	margin: 0 0 24px;
}
.dj-formats span {
	font-size: 11px;
	font-weight: 600;
	padding: 2px 8px;
	border-radius: 10px;
	background: var(--segmented-bg);
	color: var(--text-secondary);
}
.dj-formats em {
	font-style: normal;
	color: var(--text-tertiary);
	margin-left: 2px;
}
.dj-panel {
	padding: 18px 20px;
	border-radius: 12px;
	background: var(--lcd-bg);
	border: 1px solid var(--hairline);
	margin-bottom: 16px;
}
.dj-panel h3 {
	margin: 0 0 6px;
	font-size: 15px;
	font-weight: 700;
}
.dj-panel p {
	margin: 0;
	font-size: 12.5px;
	line-height: 1.45;
	color: var(--text-secondary);
}
.dj-panel code {
	font-size: 12px;
	background: var(--segmented-bg);
	padding: 1px 4px;
	border-radius: 4px;
}
.dj-panel__head {
	display: flex;
	align-items: flex-start;
	justify-content: space-between;
	gap: 16px;
}
.dj-panel__note {
	margin-top: 12px !important;
	font-size: 11.5px !important;
	color: var(--text-tertiary) !important;
}
.dj-folders {
	list-style: none;
	margin: 14px 0 10px;
	padding: 0;
	border-radius: 8px;
	border: 1px solid var(--hairline);
	overflow: hidden;
}
.dj-folders li {
	display: flex;
	align-items: center;
	gap: 10px;
	padding: 6px 8px 6px 12px;
	font-size: 13px;
	font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
}
.dj-folders li + li {
	border-top: 1px solid var(--hairline);
}
.dj-folders li i {
	font-size: 18px;
	color: #5ac8fa;
}
.dj-folders li span {
	flex: 1;
}
.dj-folders__none {
	color: var(--text-tertiary);
	font-family: inherit !important;
}
.dj-folders__add {
	display: flex;
	gap: 8px;
}
.dj-folders__add input {
	flex: 1;
	font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
	font-size: 13px;
}
.dj-row {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 20px;
	padding: 12px 0;
	cursor: pointer;
}
.dj-row + .dj-row {
	border-top: 1px solid var(--hairline);
}
.dj-row b {
	font-size: 13.5px;
	font-weight: 600;
}
.dj-libset__save {
	display: flex;
	justify-content: flex-end;
	margin: 8px 0 40px;
}
</style>
