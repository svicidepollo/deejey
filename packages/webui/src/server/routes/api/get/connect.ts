import { Deezer } from "deezer-sdk";
import { currentUser } from "@/auth/index.js";
import { sessionDZ } from "@/deemixApp.js";
import { logger } from "@/helpers/logger.js";
import { getLoginCredentials } from "@/helpers/loginStorage.js";
import { type ApiHandler } from "@/types.js";
import {
	DEEMIX_PACKAGE_VERSION,
	GUI_VERSION,
	WEBUI_PACKAGE_VERSION,
} from "@/helpers/versions.js";

const path: ApiHandler["path"] = "/connect";
let update: {
	webuiVersion: string;
	deemixVersion: string;
	guiVersion?: string;
} | null = null;

const handler: ApiHandler["handler"] = async (req, res) => {
	if (!sessionDZ[req.session.id]) sessionDZ[req.session.id] = new Deezer();
	const dz = sessionDZ[req.session.id];
	const deemix = req.app.get("deemix");
	const isSingleUser = req.app.get("isSingleUser");

	if (!update) {
		logger.info(`webui version ${WEBUI_PACKAGE_VERSION}`);
		logger.info(`deemix version ${DEEMIX_PACKAGE_VERSION}`);
		if (GUI_VERSION) logger.info(`gui version ${GUI_VERSION}`);

		update = {
			webuiVersion: WEBUI_PACKAGE_VERSION,
			guiVersion: GUI_VERSION,
			deemixVersion: DEEMIX_PACKAGE_VERSION,
		};
	}

	const isMaster = currentUser(req)?.role === "master";

	// One shared Deezer login: sign this browser's Deezer session in on the
	// server with the saved ARL, so the ARL itself never reaches the browser.
	if (!dz.loggedIn) {
		const saved = isSingleUser ? getLoginCredentials() : null;
		if (saved?.arl) {
			try {
				if (await dz.loginViaArl(saved.arl)) deemix.startQueue(dz);
			} catch (e) {
				logger.error(e);
			}
		}
	}

	const result = <any>{
		update,
		autologin: !dz.loggedIn,
		currentUser: dz.currentUser,
		deezerAvailable: await deemix.isDeezerAvailable(),
		spotifyEnabled: deemix.plugins.spotify.enabled,
		settingsData: deemix.getSettings(isMaster),
	};

	// Only the master's Settings page shows (and can copy) the saved ARL
	if (isSingleUser && isMaster) result.singleUser = getLoginCredentials();

	if (result.settingsData.settings.autoCheckForUpdates)
		result.checkForUpdates = true;

	const queue = deemix.getQueue();

	if (Object.keys(queue.queue).length > 0) {
		result.queue = queue;
	}

	res.send(result);
};

const apiHandler: ApiHandler = { path, handler };

export default apiHandler;
