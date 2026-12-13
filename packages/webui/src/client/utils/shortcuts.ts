import type { usePlayerStore } from "@/stores/player";

type Player = ReturnType<typeof usePlayerStore>;

function isTyping(e: KeyboardEvent) {
	const el = e.target as HTMLElement | null;
	if (!el) return false;
	const tag = el.tagName;
	return (
		el.isContentEditable ||
		tag === "TEXTAREA" ||
		tag === "SELECT" ||
		(tag === "INPUT" && !["range", "checkbox", "radio", "button"].includes((el as HTMLInputElement).type))
	);
}

/**
 * Space          play / pause
 * Ctrl+→ / Ctrl+←   next / previous track
 * Shift+→ / Shift+← seek ±10s
 * Ctrl+↑ / Ctrl+↓   volume
 * L / Q / E / F     lyrics, queue, equalizer, full-screen player
 * Esc               close full-screen player / equalizer
 */
export function registerPlayerShortcuts(player: Player) {
	document.addEventListener("keydown", (e) => {
		if (e.key === "Escape") {
			if (player.eqOpen) player.eqOpen = false;
			else if (player.nowPlayingOpen) player.openNowPlaying(false);
			(document.activeElement as HTMLElement | null)?.blur?.();
			return;
		}
		if (isTyping(e)) return;
		const mod = e.ctrlKey || e.metaKey;
		if (e.code === "Space" && !mod) {
			e.preventDefault();
			player.toggle();
		} else if (mod && e.key === "ArrowRight") {
			e.preventDefault();
			player.next();
		} else if (mod && e.key === "ArrowLeft") {
			e.preventDefault();
			player.previous();
		} else if (e.shiftKey && e.key === "ArrowRight") {
			e.preventDefault();
			player.seek(player.currentTime + 10);
		} else if (e.shiftKey && e.key === "ArrowLeft") {
			e.preventDefault();
			player.seek(player.currentTime - 10);
		} else if (mod && e.key === "ArrowUp") {
			e.preventDefault();
			player.setVolume(player.volume + 0.05);
		} else if (mod && e.key === "ArrowDown") {
			e.preventDefault();
			player.setVolume(player.volume - 0.05);
		} else if (!mod && !e.altKey) {
			const k = e.key.toLowerCase();
			if (k === "l") player.toggleSidePanel("lyrics");
			else if (k === "q") player.toggleSidePanel("queue");
			else if (k === "e") player.eqOpen = !player.eqOpen;
			else if (k === "f" && player.current) player.openNowPlaying(!player.nowPlayingOpen);
		}
	});
}
