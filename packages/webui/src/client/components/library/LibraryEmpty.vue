<script setup lang="ts">
import { useLibraryStore } from "@/stores/library";

const library = useLibraryStore();
</script>

<template>
	<div class="dj-empty">
		<div class="dj-empty__icon"><i class="material-icons">library_music</i></div>
		<h2>Your library is empty</h2>
		<p v-if="library.isScanning">Scanning your music folders… new songs will appear here as soon as the scan finishes.</p>
		<p v-else>
			Point Deejey at the folder where your music lives. It will index every song so you can play it here and
			never download the same track twice.
		</p>
		<router-link :to="{ name: 'Library Settings' }" class="dj-btn">Choose Music Folders</router-link>
	</div>
</template>

<style>
.dj-empty {
	max-width: 460px;
	margin: 12vh auto 0;
	text-align: center;
	color: var(--text-secondary);
}
.dj-empty__icon i {
	font-size: 56px;
	color: var(--accent);
}
.dj-empty h2 {
	color: var(--text-primary);
	font-size: 22px;
	margin: 8px 0;
}
.dj-empty p {
	font-size: 14px;
	line-height: 1.5;
	margin: 0 0 18px;
}
.dj-empty .dj-btn {
	text-decoration: none;
}
</style>
