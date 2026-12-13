<template>
	<main
		id="content"
		ref="content"
		aria-label="main content"
		@scroll="$route.name === 'Search' ? handleContentScroll() : null"
	>
		<div id="container">
			<BackButton v-if="showBackButton" class="dj-back" />

			<router-view
				v-if="!$route.meta.notKeepAlive"
				:key="$route.fullPath"
				:perform-scrolled-search="performScrolledSearch"
			></router-view>

			<router-view
				v-if="$route.meta.notKeepAlive"
				:key="$route.fullPath"
				:perform-scrolled-search="performScrolledSearch"
			></router-view>
		</div>
	</main>
</template>

<script setup lang="ts">
import { debounce } from "@/utils/utils";
import BackButton from "@/components/globals/BackButton.vue";
import { computed, nextTick, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

const router = useRouter();
const route = useRoute();

const performScrolledSearch = ref(false);
const content = ref<HTMLElement | null>(null);

const showBackButton = computed(() => {
	return [
		"Tracklist",
		"Artist",
		"Album",
		"Playlist",
		"Spotify Playlist",
		"Library Album",
		"Library Artist",
	].includes(String(route.name));
});

const handleContentScroll = debounce(async function () {
	if (
		content.value.scrollTop + content.value.clientHeight <
		content.value.scrollHeight
	)
		return;

	performScrolledSearch.value = true;

	await nextTick();

	performScrolledSearch.value = false;
}, 100);

onMounted(() => {
	router.beforeEach((_, __, next) => {
		content.value?.scrollTo(0, 0);
		next();
	});
});
</script>

<style>
#container {
	margin: 0 auto;
	max-width: 1400px;
	width: 100%;
	padding: 0 clamp(16px, 3vw, 40px) 40px;
	transform: scale(1);
}

main#content {
	background-color: var(--main-background);
	width: 100%;
	flex: 1;
	min-height: 0;
	overflow-y: auto;
	overflow-x: hidden;
	padding-top: 8px;
}

main::-webkit-scrollbar {
	width: 10px;
}

main::-webkit-scrollbar-track {
	background: var(--main-background);
}

main::-webkit-scrollbar-thumb {
	background: var(--main-scroll);
	border-radius: 4px;
	width: 6px;
	padding: 0px 2px;
}
</style>
