"use client";

import { useCallback, useState } from "react";
import { saveProjectFiles } from "@/api-client/projectService";

/**
 * Manages the Code tab's editable files.
 *
 * Two copies of the file map are kept:
 *  - `files`  — what's shown on screen right now (edited or not). Preview,
 *               the file tree, and Download all read from this, so typing
 *               in the editor shows up there immediately, with nothing
 *               sent to the server yet.
 *  - `saved`  — the last content actually confirmed on the backend. Used
 *               to work out which paths are dirty, and what "Discard"
 *               reverts a file to.
 *
 * Whenever the server is the source of truth for a fresh set of files
 * (loading the project, finishing a generation, a chat revision), call
 * `setFromServer` so both copies move together and nothing is left
 * marked dirty by content the user never typed.
 */
export function useFileEditor() {
  const [files, setFiles] = useState({});
  const [saved, setSaved] = useState({});
  const [dirtyPaths, setDirtyPaths] = useState(() => new Set());

  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  // Server is the source of truth for this file set (initial load,
  // generation finishing, a chat revision) — nothing here is "unsaved",
  // since the backend already has it.
  const setFromServer = useCallback((nextFiles = {}) => {
    setFiles(nextFiles);
    setSaved(nextFiles);
    setDirtyPaths(new Set());
  }, []);

  // The user typed in the editor for `path`. Updates the in-memory copy
  // immediately (so Preview can reflect it) and tracks whether that file
  // now differs from what's saved on the backend.
  const editFile = useCallback(
    (path, content) => {
      setFiles((prev) => ({ ...prev, [path]: content }));
      setDirtyPaths((prev) => {
        const next = new Set(prev);
        if (content === saved[path]) next.delete(path);
        else next.add(path);
        return next;
      });
    },
    [saved],
  );

  // Revert one file back to its last-saved content.
  const discardFile = useCallback(
    (path) => {
      setFiles((prev) => ({ ...prev, [path]: saved[path] ?? "" }));
      setDirtyPaths((prev) => {
        const next = new Set(prev);
        next.delete(path);
        return next;
      });
    },
    [saved],
  );

  const openSaveModal = useCallback(() => {
    setSaveError("");
    setIsSaveModalOpen(true);
  }, []);

  const closeSaveModal = useCallback(() => {
    if (isSaving) return; // don't let the backdrop close it mid-request
    setIsSaveModalOpen(false);
  }, [isSaving]);

  // Persist the edits. Only the files that were actually changed are sent
  // (PATCH /api/projects/:id/files), and the server changes only those. Files
  // you did not touch can never be overwritten by an out-of-date copy here.
  const save = useCallback(
    async (projectId) => {
      // Collect just the edited files
      const changedFiles = {};
      for (const path of dirtyPaths) {
        changedFiles[path] = files[path];
      }

      // Nothing to save, so there is nothing to send
      if (Object.keys(changedFiles).length === 0) {
        setIsSaveModalOpen(false);
        return true;
      }

      setIsSaving(true);
      setSaveError("");

      try {
        await saveProjectFiles(projectId, changedFiles);
        // These files are now saved on the server
        setSaved((previous) => ({ ...previous, ...changedFiles }));
        setDirtyPaths(new Set());
        setIsSaveModalOpen(false);
        return true;
      } catch (err) {
        setSaveError(err.message || "Failed to save changes");
        return false;
      } finally {
        setIsSaving(false);
      }
    },
    [files, dirtyPaths],
  );

  return {
    files,
    dirtyPaths,
    setFromServer,
    editFile,
    discardFile,
    isSaveModalOpen,
    openSaveModal,
    closeSaveModal,
    isSaving,
    saveError,
    save,
  };
}
