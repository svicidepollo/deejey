<script setup lang="ts">
import ThemePicker from "@/components/ThemePicker.vue";
import TheSearchBar from "@/components/TheSearchBar.vue";
import { navSections } from "@/data/sidebar";
import { pinia } from "@/stores";
import { useAppInfoStore } from "@/stores/appInfo";
import { useLibraryStore } from "@/stores/library";
import { computed } from "vue";
import { useRoute } from "vue-router";

const route = useRoute();
const logoUrl = "favicon.svg"; // relative to <base>, so it works behind a reverse-proxy subfolder
const appInfoStore = useAppInfoStore(pinia);
const library = useLibraryStore();

const updateAvailable = computed(() => appInfoStore.updateAvailable);
const isMobileSidebarOpen = computed(() => appInfoStore.isMobileSidebarOpen);

function closeSidebar() {
	appInfoStore.closeMobileSidebar();
}
</script>

<template>
	<div v-if="isMobileSidebarOpen" class="fixed inset-0 z-40 bg-black bg-opacity-50 md:hidden" @click="closeSidebar"></div>

	<aside
		class="dj-sidebar"
		:class="{ 'is-open': isMobileSidebarOpen }"
		aria-label="sidebar"
		role="navigation"
	>
		<router-link :to="{ name: 'Home' }" class="dj-brand" @click="closeSidebar">
			<img :src="logoUrl" alt="" class="dj-brand__logo" />
			<span class="dj-brand__name">Deejey</span>
		</router-link>

		<TheSearchBar />

		<nav class="dj-nav">
			<section v-for="section in navSections" :key="section.title" class="dj-nav__section">
				<h4 class="dj-nav__title">{{ section.title }}</h4>
				<router-link
					v-for="link in section.items"
					:key="link.name"
					:to="{ name: link.routerName }"
					class="dj-nav__item"
					:class="{ 'is-active': route.name === link.routerName }"
					@click="closeSidebar"
				>
					<i class="material-icons dj-nav__icon">{{ link.icon }}</i>
					<span class="truncate">{{ link.label }}</span>
					<span v-if="link.name === 'about' && updateAvailable" class="dj-nav__dot"></span>
					<span v-if="link.name === 'songs' && library.stats" class="dj-nav__count">{{
						library.stats.tracks.toLocaleString()
					}}</span>
				</router-link>
			</section>
		</nav>

		<footer class="dj-sidebar__footer">
			<div v-if="library.isScanning" class="dj-scan">
				<div class="dj-scan__label">
					<span>Scanning library…</span>
					<span>{{ library.status?.processed ?? 0 }}/{{ library.status?.total ?? 0 }}</span>
				</div>
				<div class="dj-scan__bar"><div :style="{ width: library.scanProgress + '%' }"></div></div>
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
}
.dj-brand__name {
	font-size: 19px;
	font-weight: 700;
	letter-spacing: -0.02em;
}
.dj-sidebar #search {
	margin: 4px 14px 10px !important;
	border-radius: 8px;
	padding: 0 8px;
	height: 30px;
	background: var(--search-bg);
	border: 1px solid var(--hairline);
}
.dj-sidebar #search .search__icon {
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
.dj-sidebar #search:focus-within {
	border-color: var(--accent);
	box-shadow: 0 0 0 3px var(--focus-ring);
}
.dj-nav {
	flex: 1;
	overflow-y: auto;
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
@media (max-width: 767px) {
	.dj-sidebar {
		position: fixed;
		left: 0;
		top: 0;
		transform: translateX(-100%);
		transition: transform 0.3s ease;
		background: var(--sidebar-bg-solid);
	}
	.dj-sidebar.is-open {
		transform: translateX(0);
	}
}
</style>
