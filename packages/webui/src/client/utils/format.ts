export function formatTime(sec: number | undefined | null) {
	if (!sec || !isFinite(sec) || sec < 0) sec = 0;
	const s = Math.floor(sec);
	const h = Math.floor(s / 3600);
	const m = Math.floor((s % 3600) / 60);
	const r = String(s % 60).padStart(2, "0");
	return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}

export function formatBytes(bytes: number) {
	if (!bytes) return "0 B";
	const units = ["B", "KB", "MB", "GB", "TB"];
	const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
	return `${(bytes / Math.pow(1024, i)).toFixed(i >= 3 ? 2 : 0)} ${units[i]}`;
}

export function formatLongDuration(sec: number) {
	const h = Math.floor(sec / 3600);
	const m = Math.round((sec % 3600) / 60);
	if (h > 48) return `${Math.round(h / 24)} days`;
	if (h) return `${h} hr ${m} min`;
	return `${m} min`;
}
