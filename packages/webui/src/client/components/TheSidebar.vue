<script setup lang="ts">
import ThemePicker from "@/components/ThemePicker.vue";
import TheSearchBar from "@/components/TheSearchBar.vue";
import { navSections, type NavItem } from "@/data/sidebar";
import { pinia } from "@/stores";
import { useAppInfoStore } from "@/stores/appInfo";
import { useAuthStore } from "@/stores/auth";
import { useLibraryStore } from "@/stores/library";
import { computed, nextTick, ref, watch } from "vue";
import { useRoute } from "vue-router";

const route = useRoute();
const logoUrl = "favicon.svg"; // relative to <base>, so it works behind a reverse-proxy subfolder
const appInfoStore = useAppInfoStore(pinia);
const library = useLibraryStore();
const auth = useAuthStore(pinia);

const updateAvailable = computed(() => appInfoStore.updateAvailable);
const isMobileSidebarOpen = computed(() => appInfoStore.isMobileSidebarOpen);
const isSlim = computed(() => appInfoStore.hasSlimSidebar);
function isActive(link: NavItem) {
	if (route.name !== link.routerName) return false;
	return !link.params || Object.entries(link.params).every(([k, v]) => route.params[k] === v);
}
const visibleSections = computed(() =>
	navSections.map((s) => ({ ...s, items: s.items.filter((i) => !i.masterOnly || auth.isMaster) }))
);

// In slim mode the search field is hidden; the search icon temporarily widens the sidebar.
const peek = ref(false);
async function openSearch() {
	peek.value = true;
	await nextTick();
	(document.getElementById("searchbar") as HTMLInputElement | null)?.focus();
}
function onFocusOut(e: FocusEvent) {
	const aside = e.currentTarget as HTMLElement;
	// Wait for focus to settle: clicking the search icon removes that button
	// (a focusout) right before the search field takes focus.
	setTimeout(() => {
		if (peek.value && !aside.contains(document.activeElement)) peek.value = false;
	}, 120);
}

function closeSidebar() {
	appInfoStore.closeMobileSidebar();
	peek.value = false;
}
// on phones the drawer closes once you pick a page
watch(() => route.fullPath, () => appInfoStore.closeMobileSidebar());
</script>

<template>
	<div v-if="isMobileSidebarOpen" class="fixed inset-0 z-40 bg-black bg-opacity-50 md:hidden" @click="closeSidebar"></div>

	<aside
		class="dj-sidebar"
		:class="{ 'is-open': isMobileSidebarOpen, 'is-slim': isSlim && !peek, 'is-peek': isSlim && peek }"
		aria-label="sidebar"
		role="navigation"
		@focusout="onFocusOut"
	>
		<router-link :to="{ name: 'Home' }" class="dj-brand" title="Deejey" @click="closeSidebar">
			<img :src="logoUrl" alt="" class="dj-brand__logo" />
			<span class="dj-brand__name dj-slim-hide">Deejey</span>
		</router-link>

		<button v-if="isSlim && !peek" class="dj-nav__item dj-slim-search" title="Search" @click="openSearch">
			<i class="material-icons dj-nav__icon">search</i>
		</button>
		<TheSearchBar v-show="!isSlim || peek" />

		<nav class="dj-nav">
			<section v-for="section in visibleSections" :key="section.title" class="dj-nav__section">
				<h4 class="dj-nav__title dj-slim-hide">{{ section.title }}</h4>
				<router-link
					v-for="link in section.items"
					:key="link.name"
					:to="{ name: link.routerName, params: link.params }"
					class="dj-nav__item"
					:class="{ 'is-active': isActive(link) }"
					:title="isSlim ? link.label : undefined"
					@click="closeSidebar"
				>
					<i class="material-icons dj-nav__icon">{{ link.icon }}</i>
					<span class="truncate dj-slim-hide">{{ link.label }}</span>
					<span v-if="link.name === 'about' && updateAvailable" class="dj-nav__dot"></span>
					<span v-if="link.name === 'songs' && library.stats" class="dj-nav__count dj-slim-hide">{{
						library.stats.tracks.toLocaleString()
					}}</span>
				</router-link>
			</section>
		</nav>

		<footer class="dj-sidebar__footer">
			<div v-if="library.isScanning" class="dj-scan" :title="`Scanning ${library.status?.processed ?? 0}/${library.status?.total ?? 0}`">
				<div class="dj-scan__label dj-slim-hide">
					<span>Scanning library…</span>
					<span>{{ library.status?.processed ?? 0 }}/{{ library.status?.total ?? 0 }}</span>
				</div>
				<div class="dj-scan__bar"><div :style="{ width: library.scanProgress + '%' }"></div></div>
			</div>
			<div v-if="auth.user" class="dj-userchip">
				<router-link :to="{ name: 'Accounts' }" class="dj-userchip__main" :title="`Signed in as ${auth.user.username}`" @click="closeSidebar">
					<span class="dj-userchip__avatar">{{ auth.user.username.slice(0, 1).toUpperCase() }}</span>
					<span class="dj-userchip__text dj-slim-hide">
						<span class="truncate dj-userchip__name">{{ auth.user.username }}</span>
						<span class="dj-userchip__role">{{ auth.isMaster ? "Master" : "Member" }}</span>
					</span>
				</router-link>
				<button class="dj-iconbtn dj-iconbtn--sm dj-slim-hide" title="Sign Out" @click="auth.logout()">
					<i class="material-icons" style="font-size: 18px">logout</i>
				</button>
			</div>
			<ThemePicker />
		</footer>
	</aside>
</template>

<style>
.dj-sidebar {
	width: var(--sidebar-w);
	flex-shrink: 0;
	height: 100vh;
	height: 100dvh;
	display: flex;
	flex-direction: column;
	background: var(--sidebar-bg);
	backdrop-filter: saturate(180%) blur(30px);
	-webkit-backdrop-filter: saturate(180%) blur(30px);
	border-right: 1px solid var(--hairline);
	color: var(--text-primary);
	user-select: none;
	z-index: 50;
	transition: width 0.2s ease;
}
.dj-brand {
	display: flex;
	align-items: center;
	gap: 10px;
	padding: 18px 18px 12px;
	text-decoration: none;
	color: var(--text-primary) !important;
}
.dj-brand__logo {
	width: 28px;
	height: 28px;
	border-radius: 7px;
	box-shadow: 0 2px 6px rgba(232, 19, 47, 0.35);
	flex-shrink: 0;
}
.dj-brand__name {
	font-size: 19px;
	font-weight: 700;
	letter-spacing: -0.02em;
}
.dj-sidebar #search {
	margin: 4px 14px 10px !important;
	border-radius: 8px;
	padding: 0 0 0 8px;
	height: 30px;
	background: var(--search-bg);
	border: 1px solid var(--hairline);
}
.dj-sidebar #search:not(.showSearchButton) {
	padding-right: 8px;
}
.dj-sidebar #search:not(.showSearchButton) .search__icon {
	display: flex !important;
	align-items: center;
	width: 18px;
	height: 18px;
}
.dj-sidebar #search .search__icon i {
	font-size: 17px;
	color: var(--text-tertiary);
}
.dj-sidebar #search #searchbar {
	height: 28px !important;
	min-height: 0 !important;
	line-height: 28px !important;
	font-family: inherit !important;
	font-size: 13px !important;
	font-weight: 400 !important;
	background: transparent !important;
	padding-left: 6px !important;
}
.dj-sidebar #search .searchButton {
	width: 32px;
	margin-left: 4px;
	border-radius: 0 7px 7px 0;
	background: var(--accent);
	color: #fff;
}
.dj-sidebar #search .searchButton i {
	font-size: 17px;
}
.dj-sidebar #search:focus-within {
	border-color: var(--accent);
	box-shadow: 0 0 0 3px var(--focus-ring);
}
.dj-nav {
	flex: 1;
	overflow-y: auto;
	overflow-x: hidden;
	padding: 0 10px 12px;
	scrollbar-width: thin;
}
.dj-nav__section {
	margin-bottom: 14px;
}
.dj-nav__title {
	margin: 10px 10px 4px;
	font-size: 11px;
	font-weight: 600;
	color: var(--text-tertiary);
}
.dj-nav__item {
	display: flex;
	align-items: center;
	gap: 10px;
	height: 30px;
	padding: 0 10px;
	border-radius: 7px;
	font-size: 13.5px;
	color: var(--text-primary) !important;
	text-decoration: none;
	position: relative;
	border: 0;
	background: transparent;
	width: 100%;
	cursor: pointer;
	font-family: inherit;
}
.dj-nav__item:hover {
	background: var(--hover-bg);
}
.dj-nav__item.is-active {
	background: var(--nav-active-bg);
}
.dj-nav__icon {
	font-size: 18px !important;
	color: var(--accent);
	width: 20px;
	text-align: center;
}
.dj-nav__count {
	margin-left: auto;
	font-size: 11px;
	color: var(--text-tertiary);
	font-variant-numeric: tabular-nums;
}
.dj-nav__dot {
	width: 7px;
	height: 7px;
	border-radius: 50%;
	background: var(--accent);
	margin-left: auto;
}
.dj-sidebar__footer {
	padding: 8px 14px 12px;
	border-top: 1px solid var(--hairline);
}
.dj-scan {
	margin-bottom: 8px;
}
.dj-scan__label {
	display: flex;
	justify-content: space-between;
	font-size: 11px;
	color: var(--text-secondary);
	margin-bottom: 4px;
}
.dj-scan__bar {
	height: 3px;
	border-radius: 2px;
	background: var(--slider-track);
	overflow: hidden;
}
.dj-scan__bar div {
	height: 100%;
	background: var(--accent);
	transition: width 0.3s;
}
.dj-userchip {
	display: flex;
	align-items: center;
	gap: 4px;
	margin-bottom: 6px;
}
.dj-userchip__main {
	flex: 1;
	min-width: 0;
	display: flex;
	align-items: center;
	gap: 8px;
	padding: 4px;
	border-radius: 8px;
	text-decoration: none;
	color: var(--text-primary) !important;
}
.dj-userchip__main:hover {
	background: var(--hover-bg);
}
.dj-userchip__avatar {
	width: 26px;
	height: 26px;
	border-radius: 50%;
	flex-shrink: 0;
	display: flex;
	align-items: center;
	justify-content: center;
	background: linear-gradient(135deg, var(--accent), #7a2cff);
	color: #fff;
	font-size: 12px;
	font-weight: 700;
}
.dj-userchip__text {
	display: flex;
	flex-direction: column;
	min-width: 0;
	line-height: 1.2;
}
.dj-userchip__name {
	font-size: 12.5px;
	font-weight: 600;
}
.dj-userchip__role {
	font-size: 10.5px;
	color: var(--text-tertiary);
}

/* ----- slim sidebar (Settings → Appearance) ----- */
@media (min-width: 768px) {
	.dj-sidebar.is-slim {
		width: 64px;
	}
	.dj-sidebar.is-slim .dj-slim-hide {
		display: none !important;
	}
	.dj-sidebar.is-slim .dj-brand {
		justify-content: center;
		padding: 18px 0 12px;
	}
	.dj-sidebar.is-slim .dj-nav {
		padding: 0 10px 12px;
	}
	.dj-sidebar.is-slim .dj-nav__section {
		margin-bottom: 8px;
		padding-top: 8px;
		border-top: 1px solid var(--hairline);
	}
	.dj-sidebar.is-slim .dj-nav__item {
		justify-content: center;
		padding: 0;
		height: 36px;
	}
	.dj-sidebar.is-slim .dj-nav__dot {
		position: absolute;
		top: 6px;
		right: 8px;
	}
	.dj-sidebar.is-slim .dj-slim-search {
		width: auto;
		margin: 0 10px 6px;
	}
	.dj-sidebar.is-slim .dj-sidebar__footer {
		padding: 8px 6px 12px;
	}
	.dj-sidebar.is-slim .dj-userchip__main {
		justify-content: center;
	}
	.dj-sidebar.is-slim .dj-theme-label {
		display: none;
	}
	.dj-sidebar.is-slim .dj-theme {
		flex-direction: column;
	}
	/* temporarily full width, overlapping the page instead of pushing it */
	.dj-sidebar.is-peek {
		position: relative;
		width: var(--sidebar-w);
		margin-right: calc(64px - var(--sidebar-w));
		z-index: 60;
		background: var(--sidebar-bg-solid);
		box-shadow: 8px 0 30px rgba(0, 0, 0, 0.35);
	}
}
@media (max-width: 767px) {
	.dj-sidebar {
		position: fixed;
		left: 0;
		top: 0;
		transform: translateX(-100%);
		transition: transform 0.3s ease;
		background: var(--sidebar-bg-solid);
		z-index: 50;
		height: 100dvh;
		width: min(300px, 84vw);
		padding-top: env(safe-area-inset-top, 0px);
		padding-bottom: env(safe-area-inset-bottom, 0px);
	}
	.dj-sidebar.is-open {
		transform: translateX(0);
	}
	.dj-slim-search {
		display: none !important;
	}
}
</style>
