import { DeemixApp } from "@/deemixApp.js";
import { GUI_VERSION, WEBUI_PACKAGE_VERSION } from "@/helpers/versions.js";
import { type ApiHandler } from "@/types.js";

const path: ApiHandler["path"] = "/checkForUpdates";

const handler: ApiHandler["handler"] = async (req, res) => {
	const deemix: DeemixApp = req.app.get("deemix");
	const latestVersion = await deemix.getLatestVersion(req.query.force === "1");
	const repo = DeemixApp.githubRepo();

	res.setHeader("Cache-Control", "no-store");
	res.send({
		currentVersion: GUI_VERSION ?? WEBUI_PACKAGE_VERSION,
		latestVersion,
		updateAvailable: deemix.isUpdateAvailable(),
		checkFailed: latestVersion === "NotFound",
		checkedAt: deemix.latestCheckedAt,
		repoUrl: `https://github.com/${repo}`,
		releaseUrl: deemix.latestReleaseUrl ?? `https://github.com/${repo}/releases`,
	});
};

const apiHandler: ApiHandler = { path, handler };

export default apiHandler;
