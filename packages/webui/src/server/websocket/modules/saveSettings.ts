import { WebSocket, WebSocketServer } from "ws";
import { logger } from "@/helpers/logger.js";
import { DeemixApp } from "@/deemixApp.js";
import type { Settings, SpotifySettings } from "deemix";

const eventName = "saveSettings";

export interface SaveSettingsData {
	settings: Settings;
	spotifySettings: SpotifySettings;
}

const cb = (
	data: SaveSettingsData,
	ws: WebSocket,
	wss: WebSocketServer,
	deemix: DeemixApp
) => {
	// Download settings belong to the master account only
	if ((ws as any).deejeyRole !== "master") {
		logger.warn("Refused to save settings: not the master account");
		return;
	}
	const { settings, spotifySettings } = data;
	deemix.saveSettings(settings, spotifySettings);
	logger.info("Settings saved");

	// Everyone gets the new settings, but only the master sees Spotify credentials
	const forMaster = JSON.stringify({ key: "updateSettings", data: { settings, spotifySettings } });
	const forMembers = JSON.stringify({ key: "updateSettings", data: { settings } });
	wss.clients.forEach((client) => {
		if (client.readyState !== WebSocket.OPEN) return;
		client.send((client as any).deejeyRole === "master" ? forMaster : forMembers);
	});
};

export default { eventName, cb };
