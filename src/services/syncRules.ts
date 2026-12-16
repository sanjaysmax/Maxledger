/**
 * The yes/no rules behind cloud sync, kept apart from the screen so they can
 * be tested. App.tsx only asks these questions; it does not decide them.
 */

/**
 * How long to wait before uploading to the cloud. Upload at once after a
 * retry or when the app is not on screen; otherwise wait for a pause in
 * editing.
 */
export function cloudPushDelay(
  retried: boolean,
  visibility: string,
  quietMs: number
): number {
  return retried || visibility === "hidden" ? 0 : quietMs;
}

/**
 * Whether coming back to the front should fetch changes from the cloud. Not
 * while an edit waits to upload or an Undo is showing: those saves merge
 * anyway.
 */
export function shouldRefreshFromCloud(state: {
  visibility: string;
  holdingForUndo: boolean;
  uploadWaiting: boolean;
  signedIn: boolean;
}): boolean {
  return (
    state.visibility === "visible" &&
    !state.holdingForUndo &&
    !state.uploadWaiting &&
    state.signedIn
  );
}

/**
 * Whether a merged copy from the cloud may be shown on screen. Only when no
 * newer edit has been made since the save started, so the merge never
 * replaces an edit the person has just made.
 */
export function canShowMerged<T>(
  merged: T | undefined,
  latest: T,
  savedSnapshot: T
): merged is T {
  return merged !== undefined && latest === savedSnapshot;
}
