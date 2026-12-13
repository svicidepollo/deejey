<script setup lang="ts">
import { pinia } from "@/stores";
import { useAppInfoStore } from "@/stores/appInfo";
import { useOnline } from "@/use/online";
import { fetchData } from "@/utils/api-utils";
import { computed, ref } from "vue";

const REPO_URL = "https://github.com/svicidepollo/deejey";
const logoUrl = "favicon.svg"; // relative to <base>

const appInfo = useAppInfoStore(pinia);
const { isOnline } = useOnline();
const checking = ref(false);

const repoUrl = computed(() => appInfo.repoUrl || REPO_URL);
const releaseUrl = computed(() => appInfo.releaseUrl || `${repoUrl.value}/releases`);

const statusText = computed(() => {
	if (checking.value) return "Checking GitHub…";
	if (appInfo.updateCheckFailed) return "Couldn't reach GitHub to check for updates.";
	if (!appInfo.latestVersion) return "Not checked yet.";
	if (appInfo.updateAvailable) return `Deejey ${appInfo.latestVersion} is available.`;
	return "You're up to date.";
});

async function checkNow() {
	checking.value = true;
	try {
		appInfo.setUpdateInfo(await fetchData("checkForUpdates", { force: "1" }));
	} finally {
		checking.value = false;
	}
}
</script>

<template>
	<div class="dj-about">
		<div class="dj-about__hero">
			<img :src="logoUrl" alt="" class="dj-about__logo" />
			<div>
				<h1 class="dj-page-title" style="margin: 0">Deejey</h1>
				<p class="dj-meta">Self-hosted music downloader, library and player</p>
			</div>
			<span class="dj-about__status" :class="{ 'is-off': !isOnline }">{{ isOnline ? "Online" : "Offline" }}</span>
		</div>

		<section class="dj-card">
			<h2 class="dj-card__title">Updates</h2>
			<dl class="dj-about__grid">
				<dt>Installed</dt>
				<dd>{{ appInfo.webuiVersion || "—" }}</dd>
				<template v-if="appInfo.guiVersion">
					<dt>Desktop app</dt>
					<dd>{{ appInfo.guiVersion }}</dd>
				</template>
				<dt>Latest</dt>
				<dd>{{ appInfo.latestVersion && appInfo.latestVersion !== "NotFound" ? appInfo.latestVersion : "—" }}</dd>
				<dt>Engine</dt>
				<dd>deemix {{ appInfo.deemixVersion || "—" }}</dd>
			</dl>
			<p class="dj-about__update" :class="{ 'is-new': appInfo.updateAvailable }">
				<i class="material-icons">{{ appInfo.updateAvailable ? "new_releases" : appInfo.updateCheckFailed ? "cloud_off" : "check_circle" }}</i>
				{{ statusText }}
			</p>
			<div class="dj-about__actions">
				<button class="dj-btn dj-btn--ghost" :disabled="checking" @click="checkNow">Check for Updates</button>
				<a v-if="appInfo.updateAvailable" class="dj-btn" :href="releaseUrl" target="_blank" rel="noopener">
					What's New in {{ appInfo.latestVersion }}
				</a>
			</div>
			<p class="dj-meta" style="margin-top: 10px">
				To update a Docker install: <code>docker compose pull &amp;&amp; docker compose up -d</code>
				(or <code>git pull</code> and rebuild). Turn the automatic check on or off under
				Settings → Other → “Check for updates on startup”.
			</p>
		</section>

		<section class="dj-card">
			<h2 class="dj-card__title">Source Code &amp; Bug Reports</h2>
			<a :href="repoUrl" target="_blank" rel="noopener" class="dj-about__repo">
				<svg xmlns="http://www.w3.org/2000/svg" height="20" viewBox="0 0 16 16" width="20" aria-hidden="true">
					<path
						fill="currentColor"
						d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.530 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.230.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"
					></path>
				</svg>
				{{ repoUrl.replace("https://", "") }}
			</a>
			<p class="dj-meta" style="margin-top: 8px">Found a bug? Open an issue on GitHub with what you did and what happened.</p>
		</section>

		<section class="dj-card">
			<h2 class="dj-card__title">Credits &amp; License</h2>
			<p class="dj-meta">
				Deejey is built on
				<a href="https://github.com/bambanah/deemix" target="_blank" rel="noopener">deemix</a>. Synced lyrics
				fallback by <a href="https://lrclib.net" target="_blank" rel="noopener">LRCLIB</a>. Licensed under the
				<a href="https://www.gnu.org/licenses/gpl-3.0.en.html" target="_blank" rel="license noopener">GNU GPL v3.0</a>.
			</p>
		</section>
	</div>
</template>

<style>
.dj-about {
	max-width: 760px;
}
.dj-about__hero {
	display: flex;
	align-items: center;
	gap: 16px;
	margin-bottom: 22px;
}
.dj-about__logo {
	width: 64px;
	height: 64px;
	border-radius: 15px;
	box-shadow: 0 6px 18px rgba(232, 19, 47, 0.35);
}
.dj-about__status {
	margin-left: auto;
	padding: 3px 10px;
	border-radius: 999px;
	font-size: 11px;
	font-weight: 700;
	background: rgba(52, 199, 89, 0.16);
	color: #34c759;
}
.dj-about__status.is-off {
	background: rgba(255, 77, 100, 0.16);
	color: #ff4d64;
}
.dj-about__grid {
	display: grid;
	grid-template-columns: 110px 1fr;
	gap: 4px 12px;
	margin: 0 0 12px;
	font-size: 13px;
}
.dj-about__grid dt {
	color: var(--text-secondary);
}
.dj-about__grid dd {
	margin: 0;
	font-variant-numeric: tabular-nums;
}
.dj-about__update {
	display: flex;
	align-items: center;
	gap: 6px;
	font-size: 13px;
	margin: 0 0 12px;
}
.dj-about__update i {
	font-size: 18px;
	color: #34c759;
}
.dj-about__update.is-new i {
	color: var(--accent);
}
.dj-about__actions {
	display: flex;
	gap: 8px;
}
.dj-about__actions a.dj-btn {
	text-decoration: none;
	color: #fff !important;
}
.dj-about__repo {
	display: inline-flex;
	align-items: center;
	gap: 8px;
	font-weight: 600;
	color: var(--text-primary) !important;
	text-decoration: none;
}
.dj-about__repo:hover {
	text-decoration: underline;
}
.dj-about code {
	font-size: 11.5px;
	padding: 1px 5px;
	border-radius: 4px;
	background: var(--search-bg);
}
</style>
