"use client";

import { useCallback, useState } from "react";

/**
 * "Save your edits first" guard.
 *
 * Some actions (asking the AI to change the site, retrying failed files) replace
 * the files on screen with the server's version. An edit that is not saved yet
 * would be lost, and the AI cannot see it either. So when there are unsaved
 * edits, we open the save dialog first and run the action only after the save
 * worked.
 *
 * Usage:
 *   const saveFirst = useSaveBeforeAction(fileEditor, project?._id);
 *   saveFirst.runAfterSaving(() => sendTheMessage(), { confirmLabel: "Save and send" });
 *
 * The dialog then uses saveFirst.confirmSave, saveFirst.cancel and saveFirst.pending.
 */
export function useSaveBeforeAction(fileEditor, projectId) {
  // The action that is waiting for the save (null when nothing is waiting)
  const [pending, setPending] = useState(null);

  const { dirtyPaths, openSaveModal, closeSaveModal, save, isSaving } = fileEditor;

  // Run `action` now if everything is saved. Otherwise ask to save first.
  const runAfterSaving = useCallback(
    (action, options = {}) => {
      if (dirtyPaths.size === 0) {
        action();
        return;
      }
      setPending({ action, ...options });
      openSaveModal();
    },
    [dirtyPaths, openSaveModal],
  );

  // The dialog's main button: save, and then continue with the waiting action.
  const confirmSave = useCallback(async () => {
    if (!projectId) return;

    const saved = await save(projectId);

    // If saving failed, the dialog shows the error and the action keeps waiting.
    if (saved && pending) {
      setPending(null);
      pending.action();
    }
  }, [projectId, save, pending]);

  // The dialog's Cancel / close button: forget the waiting action.
  const cancel = useCallback(() => {
    if (isSaving) return; // don't cancel in the middle of a save
    setPending(null);
    closeSaveModal();
  }, [isSaving, closeSaveModal]);

  return { pending, runAfterSaving, confirmSave, cancel };
}
