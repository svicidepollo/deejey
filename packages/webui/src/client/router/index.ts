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
import Browse from "@/views/BrowseView.vue";
import Errors from "@/views/ErrorsView.vue";
import Favorites from "@/views/FavoritesView.vue";
import Home from "@/views/HomeView.vue";
import InfoArl from "@/views/InfoArl.vue";
import InfoSpotifyFeatures from "@/views/InfoSpotifyFeatures.vue";
import Tracklist from "@/views/TracklistView.vue";

const Search = () => import("@/views/SearchView.vue");
const Settings = () => import("@/views/SettingsPage.vue");
const Artist = () => import("@/views/ArtistView.vue");
const LibrarySongs = () => import("@/views/library/LibrarySongs.vue");
const LibraryAlbums = () => import("@/views/library/LibraryAlbums.vue");
const LibraryArtists = () => import("@/views/library/LibraryArtists.vue");
const LibraryAlbum = () => import("@/views/library/LibraryAlbum.vue");
const LibraryArtist = () => import("@/views/library/LibraryArtist.vue");
const LibrarySettings = () => import("@/views/library/LibrarySettings.vue");
const LibraryDuplicates = () => import("@/views/library/LibraryDuplicates.vue");
const AccountsView = () => import("@/views/AccountsView.vue");
const Genre = () => import("@/views/GenreView.vue");
const MyPlaylists = () => import("@/views/me/PlaylistsView.vue");
const MyPlaylist = () => import("@/views/me/PlaylistView.vue");
const RecentlyPlayed = () => import("@/views/me/HistoryView.vue");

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
		path: "/browse",
		alias: "/charts",
		name: "Charts",
		component: Browse,
		meta: {
			notKeepAlive: true,
			title: "Browse",
		},
	},
	{
		path: "/browse/genre/:id",
		name: "Genre",
		component: Genre,
		meta: { notKeepAlive: true },
	},
	/* === per-account music === */
	{
		path: "/playlists",
		name: "My Playlists",
		component: MyPlaylists,
		meta: { notKeepAlive: true, title: "Playlists" },
	},
	{
		path: "/playlists/:id",
		name: "My Playlist",
		component: MyPlaylist,
		meta: { notKeepAlive: true, title: "Playlist" },
	},
	{
		path: "/recently-played",
		name: "Recently Played",
		component: RecentlyPlayed,
		meta: { notKeepAlive: true },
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
		path: "/:pathMatch(.*)*",
		redirect: { name: "Home" },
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
		const title = (to.meta.title as string | undefined) ?? to.name.toString().replace(/^Library /, "");
		document.title = title + " · Deejey";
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
