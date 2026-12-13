import { onBeforeUnmount, ref } from "vue";

/** True on touch screens / phone widths, where there's no hover and no double-click */
export function useTouchMode() {
	const q = window.matchMedia("(hover: none), (max-width: 767px)");
	const touch = ref(q.matches);
	const onChange = (e: MediaQueryListEvent) => (touch.value = e.matches);
	q.addEventListener("change", onChange);
	onBeforeUnmount(() => q.removeEventListener("change", onChange));
	return touch;
}
