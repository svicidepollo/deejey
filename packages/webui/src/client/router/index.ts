import { pinia } from "@/stores";
import { useAuthStore } from "@/stores/auth";
import { fetchData } from "@/utils/api-utils";
import { emitter } from "@/utils/emitter";
import {
	createRouter,
	createWebHistory,
	type RouteRecordRaw,
} from "vue-router";

// Pages
import About from "@/views/AboutView.vue";
import Charts from "@/views/ChartsView.vue";
import Errors from "@/views/ErrorsView.vue";
import Favorites from "@/views/FavoritesView.vue";
import Home from "@/views/HomeView.vue";
import InfoArl from "@/views/InfoArl.vue";
import InfoSpotifyFeatures from "@/views/InfoSpotifyFeatures.vue";
import Tracklist from "@/views/TracklistView.vue";

const Search = () => import("@/views/SearchView.vue");
const Settings = () => import("@/views/SettingsPage.vue");
const Artist = () => import("@/views/ArtistView.vue");
const LinkAnalyzer = () => import("@/views/LinkAnalyzer.vue");
const LibrarySongs = () => import("@/views/library/LibrarySongs.vue");
const LibraryAlbums = () => import("@/views/library/LibraryAlbums.vue");
const LibraryArtists = () => import("@/views/library/LibraryArtists.vue");
const LibraryAlbum = () => import("@/views/library/LibraryAlbum.vue");
const LibraryArtist = () => import("@/views/library/LibraryArtist.vue");
const LibrarySettings = () => import("@/views/library/LibrarySettings.vue");
const LibraryDuplicates = () => import("@/views/library/LibraryDuplicates.vue");
const AccountsView = () => import("@/views/AccountsView.vue");

const routes: RouteRecordRaw[] = [
	{
		path: "/",
		name: "Home",
		component: Home,
		meta: {
			notKeepAlive: true,
		},
	},
	{
		path: "/tracklist/:type/:id",
		name: "Tracklist",
		component: Tracklist,
	},
	{
		path: "/artist/:id",
		name: "Artist",
		component: Artist,
		meta: {
			notKeepAlive: true,
		},
	},
	{
		path: "/album/:id",
		name: "Album",
		component: Tracklist,
	},
	{
		path: "/playlist/:id",
		name: "Playlist",
		component: Tracklist,
	},
	{
		path: "/spotify-playlist/:id",
		name: "Spotify Playlist",
		component: Tracklist,
	},
	{
		path: "/charts",
		name: "Charts",
		component: Charts,
		meta: {
			notKeepAlive: true,
		},
	},
	{
		path: "/favorites",
		name: "Favorites",
		component: Favorites,
		meta: {
			notKeepAlive: true,
		},
	},
	{
		path: "/errors",
		name: "Errors",
		component: Errors,
	},
	{
		path: "/link-analyzer",
		name: "Link Analyzer",
		component: LinkAnalyzer,
	},
	{
		path: "/about",
		name: "About",
		component: About,
	},
	{
		path: "/info-arl",
		name: "ARL",
		component: InfoArl,
	},
	{
		path: "/info-spotify",
		name: "Spotify Features",
		component: InfoSpotifyFeatures,
	},
	{
		path: "/settings",
		name: "Settings",
		component: Settings,
	},
	{
		path: "/accounts",
		name: "Accounts",
		component: AccountsView,
		meta: { notKeepAlive: true },
	},
	{
		path: "/search",
		name: "Search",
		component: Search,
		meta: {
			notKeepAlive: true,
		},
	},
	/* === Deejey library === */
	{
		path: "/library/recent",
		name: "Library Recent",
		component: LibraryAlbums,
		meta: { notKeepAlive: true },
	},
	{
		path: "/library/albums",
		name: "Library Albums",
		component: LibraryAlbums,
		meta: { notKeepAlive: true },
	},
	{
		path: "/library/artists",
		name: "Library Artists",
		component: LibraryArtists,
		meta: { notKeepAlive: true },
	},
	{
		path: "/library/songs",
		name: "Library Songs",
		component: LibrarySongs,
		meta: { notKeepAlive: true },
	},
	{
		path: "/library/album/:id",
		name: "Library Album",
		component: LibraryAlbum,
		meta: { notKeepAlive: true },
	},
	{
		path: "/library/artist/:id",
		name: "Library Artist",
		component: LibraryArtist,
		meta: { notKeepAlive: true },
	},
	{
		path: "/library/duplicates",
		name: "Library Duplicates",
		component: LibraryDuplicates,
		meta: { notKeepAlive: true, masterOnly: true },
	},
	{
		path: "/library/settings",
		name: "Library Settings",
		component: LibrarySettings,
		meta: { notKeepAlive: true, masterOnly: true },
	},
	// 404 client side
	{
		path: "/",
		component: Home,
	},
];

const router = createRouter({
	history: createWebHistory(location.base),
	routes,
	scrollBehavior() {
		return { left: 0, right: 0 };
	},
});

router.beforeEach((to, _, next) => {
	if (to.meta.masterOnly && !useAuthStore(pinia).isMaster) {
		return next({ name: "Home" });
	}

	if (to.name && to.name !== "Home") {
		document.title = to.name.toString().replace(/^Library /, "") + " · Deejey";
	} else {
		document.title = "Deejey";
	}

	switch (to.name) {
		case "Tracklist": {
			// const getTracklistParams = {
			// 	type: to.params.type,
			// 	id: to.params.id
			// }
			console.warn("This should never happen.");
			break;
		}
		case "Album": {
			const getTracklistParams = {
				type: "album",
				id: to.params.id,
			};
			fetchData("getTracklist", getTracklistParams).then((albumData) => {
				emitter.emit("showAlbum", albumData);
			});
			break;
		}
		case "Playlist": {
			const getTracklistParams = {
				type: "playlist",
				id: to.params.id,
			};
			fetchData("getTracklist", getTracklistParams).then((playlistData) => {
				emitter.emit("showPlaylist", playlistData);
			});
			break;
		}
		case "Spotify Playlist": {
			const getTracklistParams = {
				type: "spotifyplaylist",
				id: to.params.id,
			};
			fetchData("getTracklist", getTracklistParams).then(
				(spotifyPlaylistData) => {
					emitter.emit("showSpotifyPlaylist", spotifyPlaylistData);
				}
			);
			break;
		}

		default:
			break;
	}

	next();
});

export default router;
