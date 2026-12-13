export interface NavItem {
	name: string;
	routerName: string;
	icon: string;
	label: string;
	/** Only shown to the master account */
	masterOnly?: boolean;
	params?: Record<string, string>;
}

export interface NavSection {
	title: string;
	items: NavItem[];
}

export const navSections: NavSection[] = [
	{
		title: "Deejey",
		items: [
			{ name: "home", routerName: "Home", icon: "home", label: "Home" },
			{ name: "charts", routerName: "Charts", icon: "grid_view", label: "Browse" },
			{ name: "favorites", routerName: "Favorites", icon: "star", label: "Deezer Favorites", masterOnly: true },
		],
	},
	{
		title: "Your Music",
		items: [
			{ name: "playlists", routerName: "My Playlists", icon: "queue_music", label: "Playlists" },
			{ name: "loved", routerName: "My Playlist", params: { id: "loved" }, icon: "favorite", label: "Loved Songs" },
			{ name: "history", routerName: "Recently Played", icon: "history", label: "Recently Played" },
		],
	},
	{
		title: "Library",
		items: [
			{ name: "recent", routerName: "Library Recent", icon: "schedule", label: "Recently Added" },
			{ name: "artists", routerName: "Library Artists", icon: "mic_external_on", label: "Artists" },
			{ name: "albums", routerName: "Library Albums", icon: "album", label: "Albums" },
			{ name: "songs", routerName: "Library Songs", icon: "music_note", label: "Songs" },
			{ name: "duplicates", routerName: "Library Duplicates", icon: "content_copy", label: "Duplicates", masterOnly: true },
		],
	},
	{
		title: "App",
		items: [
			{ name: "library-settings", routerName: "Library Settings", icon: "library_music", label: "Library Folders", masterOnly: true },
			{ name: "settings", routerName: "Settings", icon: "settings", label: "Settings" },
			{ name: "accounts", routerName: "Accounts", icon: "manage_accounts", label: "Accounts" },
			{ name: "about", routerName: "About", icon: "info", label: "About" },
		],
	},
];

/** Kept for compatibility with code that still imports the flat list */
export const mainNavItems = navSections.flatMap((s) => s.items);
