import { reactive } from "vue";

export interface ConfirmOptions {
	title: string;
	message?: string;
	detail?: string;
	confirmLabel?: string;
	cancelLabel?: string;
	danger?: boolean;
}

export const dialogState = reactive<{
	open: boolean;
	options: ConfirmOptions;
	resolve: ((ok: boolean) => void) | null;
}>({
	open: false,
	options: { title: "" },
	resolve: null,
});

/** Shows the app-wide confirmation sheet; resolves true when the user confirms. */
export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
	dialogState.resolve?.(false);
	return new Promise((resolve) => {
		dialogState.options = options;
		dialogState.resolve = resolve;
		dialogState.open = true;
	});
}

export function closeDialog(ok: boolean) {
	const r = dialogState.resolve;
	dialogState.open = false;
	dialogState.resolve = null;
	r?.(ok);
}
