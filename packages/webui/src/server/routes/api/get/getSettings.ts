import { currentUser } from "../../../auth/index.js";
import { type ApiHandler } from "../../../types.js";

const path: ApiHandler["path"] = "/getSettings";

const handler: ApiHandler["handler"] = (req, res) => {
	const deemix = req.app.get("deemix");
	res.send(deemix.getSettings(currentUser(req)?.role === "master"));
};

const apiHandler: ApiHandler = { path, handler };

export default apiHandler;
