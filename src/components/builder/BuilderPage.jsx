"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

// Builder UI
import { BuilderTopBar } from "./BuilderTopBar";
import { ChatPanel } from "./ChatPanel";
import { GeneratingView } from "./GeneratingView";
import { LimitReachedView } from "./LimitReachedView";
import { GenerationErrorView } from "./GenerationErrorView";
import { FileFailedView } from "./FileFailedView";
import { PreviewView } from "./PreviewView";
import { CodeView } from "./CodeView";
import { PublishModal } from "./PublishModal";
import { SaveChangesModal } from "./SaveChangesModal";

// Custom hooks
import { useGeneration } from "@/hooks/useGeneration";
import { useChat, toDisplayErrorMessage } from "@/hooks/useChat";
import { useBuilderView } from "@/hooks/useBuilderView";
import { usePublishModal } from "@/hooks/usePublishModal";
import { useFileEditor } from "@/hooks/useFileEditor";
import { useSaveBeforeAction } from "@/hooks/useSaveBeforeAction";

// API for loading function from backend
import { getProjectBySlug, publishProject } from "@/api-client/projectService";
import { retryProjectFile } from "@/api-client/generationService";
import { PUBLIC_HOST } from "@/lib/constants";
import { publicPath } from "@/lib/utils/publicUrl";
import { withViewTransition } from "@/lib/utils/navigate";
import { isBuildUnfinished } from "@/lib/utils/projectStatus";

export function BuilderPage({ projectSlug }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isGenerating = searchParams.get("mode") === "generate";
  const fallbackName = searchParams.get("name") || toTitleCase(projectSlug);

  const view = useBuilderView(isGenerating ? "generating" : "preview");
  const generation = useGeneration();                                                             // Manage website generation process
  const chat = useChat([]);                                                                       // Manage chat message and revision prompt
  const publishModal = usePublishModal();                                                         // Manage publish modal's open and close state

  const [project, setProject] = useState(null);
  const fileEditor = useFileEditor();                                                              // Manage Code tab edits, dirty tracking, and saving to the backend
  const saveFirst = useSaveBeforeAction(fileEditor, project?._id);                                 // Ask to save unsaved edits before actions that would replace them
  const [loadError, setLoadError] = useState("");
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishError, setPublishError] = useState("");
  const [retryingPath, setRetryingPath] = useState(null);
  const [isRetryingAll, setIsRetryingAll] = useState(false);
  const [retryError, setRetryError] = useState("");
  const hasStartedGeneration = useRef(false);
  const chatPollRef = useRef(null);

  // Update builder with latest project data
  const applyProject = useCallback(
    (data) => {
      setProject(data);
      fileEditor.setFromServer(data.files || {});
      chat.resetMessages(toChatMessages(data.messages));
    },
    // chat identity is stable (useCallback/useState setters), safe to omit
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // Load the real project from backend when slug changes
  useEffect(() => {
    // prevent state updates after component is unmounted
    let cancelled = false;

    async function load() {
      try {
        const data = await getProjectBySlug(projectSlug);

        // Update UI only if the request is still active
        if (!cancelled) {
          applyProject(data);
          resumeScreenIfUnfinished(data);
        }
      } catch (err) {
        if (!cancelled) setLoadError(err.message || "Failed to load project");
      }
    }

    load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectSlug]);

  // A project that is opened again later (for example from the dashboard) has no
  // "?mode=generate" in the URL. If its build was interrupted (still running, hit
  // the AI limit, or failed), start checking its progress again. The right screen
  // then appears by itself: "building...", "AI limit reached", or "failed" with a
  // Resume button.
  function resumeScreenIfUnfinished(data) {
    // A brand-new project (?mode=generate) is already handled by the effect below
    if (isGenerating || hasStartedGeneration.current) return;
    if (!isBuildUnfinished(data)) return;

    hasStartedGeneration.current = true;
    view.showGenerating();
    generation.start(projectSlug, handleGenerationComplete);
  }

  // Handle completed generation; show failed files if any instead of opening the code view.
  function handleGenerationComplete(finishedProject) {
    applyProject(finishedProject);

    if (finishedProject.filesFailed?.length > 0) {
      chat.appendMessage({
        id: "generation-complete",
        role: "ai",
        text: `Built ${(finishedProject.filesPlanned?.length || 0) - finishedProject.filesFailed.length} of ${finishedProject.filesPlanned?.length || 0} files. A few couldn't be generated — you can retry them individually.`,
      });
      view.showFailed();
    } else {
      chat.appendMessage({
        id: "generation-complete",
        role: "ai",
        text: "Website generation complete! Take a look at the preview — tell me what to change.",
      });
      view.showPreview();
    }
  }

  // Monitor generation when URL contains "mode=generate"
  useEffect(() => {
    if (!isGenerating || hasStartedGeneration.current) return;
    hasStartedGeneration.current = true;

    // Check backend for generation process
    generation.start(projectSlug, handleGenerationComplete);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGenerating, projectSlug]);

  // The AI's rate limit stopped generation partway through — switch to the
  // "AI limit reached" card as soon as the poller notices.
  useEffect(() => {
    if (generation.isLimited) {
      view.showLimit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [generation.isLimited]);

  // Generation failed outright (not just rate-limited) — previously there
  // was no handling for this at all, so the UI stayed stuck on the
  // "generating" spinner forever with no way to retry. Resume now also
  // accepts a "failed" project server-side, so the same action works here.
  useEffect(() => {
    if (generation.error && !generation.isLimited && !generation.isComplete) {
      view.showGenerationError();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [generation.error]);

  const projectName = project?.name || fallbackName;
  // The live address is always built from the project's CURRENT slug and
  // its owner prefix, so it can never go stale after a slug change.
  // Before the project has loaded, fall back to the slug from the page URL.
  const sitePath = project ? publicPath(project) : `/${projectSlug}`;
  const chromeUrl = `${PUBLIC_HOST}${sitePath}`;

  // Update files after with one returned form chat — the backend already
  // has these, so they aren't "unsaved" the way a manual code edit is.
  function handleFilesUpdated(updatedFiles) {
    if (updatedFiles) fileEditor.setFromServer(updatedFiles);
  }

  function stopChatPoll() {
    if (chatPollRef.current) {
      clearInterval(chatPollRef.current);
      chatPollRef.current = null;
    }
  }

  // Revisions run as one long request with no progress updates, unlike
  // initial generation (which polls). If a network/proxy in between
  // silently drops a connection left open that long, the fetch in
  // chat.sendMessage never resolves or rejects, and the chat is stuck on
  // "Revising..." forever even though the server finished — the only fix
  // was refreshing the page. While a send is in flight, poll the project
  // in the background so the UI catches up on its own:
  //  - version increases  -> the revision applied; sync files/messages.
  //  - status is "failed" -> the revision errored; show that in the chat.
  // Either way we stop waiting on the original request via
  // chat.resolveExternally(), so a late response can't undo this.
  function handleSendMessage() {
    // Mirrors chat.sendMessage's own guard — if it's going to no-op, don't
    // start a poll loop for nothing.
    if (!chat.inputValue.trim() || chat.isSending || !projectSlug) return;

    // The AI works from the SAVED files, and its answer replaces the files on
    // screen. So if there are unsaved edits, save them first or they would be lost.
    saveFirst.runAfterSaving(
      sendMessageNow,
      saveFirstOptions(
        "Save and send",
        "The AI works from the saved version of your project, and its changes replace what is on screen.",
      ),
    );
  }

  // Wording for the "save first" dialog
  function saveFirstOptions(confirmLabel, whatHappensNext) {
    const count = fileEditor.dirtyPaths.size;
    return {
      title: "Save your changes first?",
      description: `You have unsaved edits in ${count === 1 ? "1 file" : `${count} files`}. ${whatHappensNext} Save them first so nothing is lost.`,
      confirmLabel,
    };
  }

  // Send the chat message to the AI (everything is saved by now)
  function sendMessageNow() {
    const baselineVersion = project?.version ?? 0;

    chat.sendMessage(projectSlug, handleFilesUpdated);

    stopChatPoll();
    chatPollRef.current = setInterval(async () => {
      try {
        const data = await getProjectBySlug(projectSlug);

        if (data.version > baselineVersion) {
          stopChatPoll();
          applyProject(data);
          chat.resolveExternally();
        } else if (data.status === "failed") {
          stopChatPoll();
          applyProject(data);
          chat.appendMessage({
            id: `revision-failed-${Date.now()}`,
            role: "ai",
            text: toDisplayErrorMessage({ message: data.error }),
          });
          chat.resolveExternally();
        }
      } catch {
        // Transient poll failure — try again next tick, or let the
        // original request (if it ever does return) catch this up.
      }
    }, 4000);
  }

  // Stop polling once nothing is waiting on it anymore (normal completion,
  // the fallback resolving it, or an error) — and always on unmount.
  useEffect(() => {
    if (!chat.isSending) stopChatPoll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chat.isSending]);

  useEffect(() => stopChatPoll, []);

  // Mark the project published (or re-publish after edits).
  async function handlePublish() {
    if (!project?._id || isPublishing) return;

    try {
      setIsPublishing(true);
      setPublishError("");
      const updated = await publishProject(project._id);
      setProject((current) => ({ ...current, ...updated }));
    } catch (err) {
      setPublishError(err.message || "Failed to publish the project");
    } finally {
      setIsPublishing(false);
    }
  }

  // Resume a generation that stopped on the AI limit. The hook flips the
  // project back to an active status server-side and starts polling again.
  function handleResume() {
    view.showGenerating();
    generation.resume().then(() => {
      // If resuming errors out synchronously (e.g. network), stay put —
      // useGeneration surfaces the error via generation.error.
    });
    // Once polling reports completion, handleGenerationComplete runs again
    // (same callback passed to generation.start on the initial mount).
  }

  function handleBackToProjects() {
    withViewTransition(() => router.push("/dashboard"));
  }

  // Retry a single file that fell back to a placeholder. Runs synchronously
  // server-side (one file), so we just swap in the updated project.
  function handleRetryFile(path) {
    if (!project?.slug || retryingPath || isRetryingAll) return;

    // Retrying replaces the files on screen, so save unsaved edits first
    saveFirst.runAfterSaving(
      () => retryFileNow(path),
      saveFirstOptions(
        "Save and retry",
        "Retrying replaces the files on screen with the saved version.",
      ),
    );
  }

  async function retryFileNow(path) {
    setRetryingPath(path);
    setRetryError("");
    try {
      const updated = await retryProjectFile(project.slug, path);
      applyProject(updated);
      if (!updated.filesFailed || updated.filesFailed.length === 0) {
        view.showCode();
      }
    } catch (err) {
      setRetryError(err.message || `Failed to retry ${path}`);
    } finally {
      setRetryingPath(null);
    }
  }

  // Retry every failed file, one at a time (keeps the single-file retry
  // endpoint simple and gives the person a live "Retrying…" row per file).
  function handleRetryAllFailed() {
    if (!project?.slug || isRetryingAll || retryingPath) return;

    // Retrying replaces the files on screen, so save unsaved edits first
    saveFirst.runAfterSaving(
      retryAllFailedNow,
      saveFirstOptions(
        "Save and retry",
        "Retrying replaces the files on screen with the saved version.",
      ),
    );
  }

  async function retryAllFailedNow() {
    setIsRetryingAll(true);
    setRetryError("");
    let latestProject = project;

    for (const path of latestProject.filesFailed || []) {
      setRetryingPath(path);
      try {
        latestProject = await retryProjectFile(project.slug, path);
        applyProject(latestProject);
      } catch (err) {
        setRetryError(err.message || `Failed to retry ${path}`);
        break;
      }
    }

    setRetryingPath(null);
    setIsRetryingAll(false);

    if (!latestProject.filesFailed || latestProject.filesFailed.length === 0) {
      view.showCode();
    }
  }

  return (
    <div className="flex h-screen flex-col">
      {/* Top bar with project name, view controls, and publish actions. */}
      <BuilderTopBar
        projectName={projectName}
        mainView={view.mainView}
        onShowCode={view.showCode}
        onShowPreview={view.showPreview}
        onPublish={publishModal.open}
        files={fileEditor.files}
      />

      <div className="flex min-h-0 flex-1">
        {/* Chat panel for sending prompts and viewing generated files. */}
        <ChatPanel
          sideTab={view.sideTab}
          onSideTabChange={view.setSideTab}
          messages={chat.messages}
          inputValue={chat.inputValue}
          onInputChange={chat.setInputValue}
          onSend={handleSendMessage}
          files={fileEditor.files}
          disabled={
            view.mainView === "limit" ||
            view.mainView === "generation-error" ||
            chat.isSending
          }
          isWaiting={chat.isSending}
        />

        {/* Main area for generation progress, preview, or code. */}
        <div className="flex min-w-0 flex-1 flex-col bg-gray-100">
          {/* Display a project loading error when one exists. */}
          {loadError && (
            <div className="m-4 rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-600">
              {loadError}
            </div>
          )}
          {retryError && (
            <div className="m-4 rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-600">
              {retryError}
            </div>
          )}

          {/* Show generation progress while the website is being created. */}
          {view.mainView === "generating" && (
            <GeneratingView
              projectName={projectName}
              percent={generation.percent}
              doneCount={generation.doneCount}
              total={generation.total}
              fileStatuses={generation.fileStatuses}
              plannedFiles={generation.plannedFiles}
            />
          )}

          {/* AI's free-model rate limit stopped generation partway through. */}
          {view.mainView === "limit" && (
            <LimitReachedView
              doneCount={generation.doneCount}
              total={generation.total}
              isResuming={generation.isResuming}
              onResume={handleResume}
              onBackToProjects={handleBackToProjects}
            />
          )}

          {/* Generation failed outright, before anything was produced. */}
          {view.mainView === "generation-error" && (
            <GenerationErrorView
              error={generation.error}
              isResuming={generation.isResuming}
              onResume={handleResume}
              onBackToProjects={handleBackToProjects}
            />
          )}

          {/* Generation finished, but one or more files needed a placeholder. */}
          {view.mainView === "failed" && (
            <FileFailedView
              plannedFiles={project?.filesPlanned || []}
              filesFailed={project?.filesFailed || []}
              retryingPath={retryingPath}
              isRetryingAll={isRetryingAll}
              onRetryFile={handleRetryFile}
              onRetryAllFailed={handleRetryAllFailed}
              onOpenPreview={view.showPreview}
            />
          )}

          {/* Show the live website preview — reads fileEditor.files, so
              unsaved edits made in the Code tab show up here too. */}
          {view.mainView === "preview" && (
            <PreviewView
              chromeUrl={chromeUrl}
              sitePath={sitePath}
              siteName={projectName}
              files={fileEditor.files}
              isPublished={Boolean(project?.published)}
            />
          )}

          {/* Show the generated source code, editable. */}
          {view.mainView === "code" && (
            <CodeView
              files={fileEditor.files}
              dirtyPaths={fileEditor.dirtyPaths}
              onChange={fileEditor.editFile}
              onDiscard={fileEditor.discardFile}
              onSaveClick={fileEditor.openSaveModal}
              isSaving={fileEditor.isSaving}
            />
          )}
        </div>
      </div>

      {/* Modal for publishing the generated website. */}
      <PublishModal
        isOpen={publishModal.isOpen}
        onClose={publishModal.close}
        publishUrl={chromeUrl}
        isPublished={Boolean(project?.published)}
        isPublishing={isPublishing}
        publishError={publishError}
        onPublish={handlePublish}
      />

      {/* Modal confirming a save of edited files back to the backend. */}
      <SaveChangesModal
        isOpen={fileEditor.isSaveModalOpen}
        dirtyCount={fileEditor.dirtyPaths.size}
        isSaving={fileEditor.isSaving}
        saveError={fileEditor.saveError}
        onConfirm={saveFirst.confirmSave}
        onClose={saveFirst.cancel}
        title={saveFirst.pending?.title}
        description={saveFirst.pending?.description}
        confirmLabel={saveFirst.pending?.confirmLabel}
      />
    </div>
  );
}

// Matches the backend's per-file log entries, e.g. `Created file "/App.js"`.
const CREATED_FILE_RE = /^Created file "(.+)"$/;

// Convert backend messages into the format expected by the chat UI.
// Backend logs one "Created file" entry per file, which would otherwise
// render as a separate "StackVibe" bubble for every single file. Collapse
// ALL of those into a single bubble with a checklist (statusLines), placed
// at the position of the LAST "Created file" entry — not just consecutive
// runs — so a backend race that splits one run into two (or more) still
// shows as exactly one "Created N files" bubble, in the right spot.
function toChatMessages(messages = []) {
  const result = [];
  let fileGroup = null; // the single collapsed group, created lazily

  messages.forEach((message, index) => {
    const match = message.role !== "user" && CREATED_FILE_RE.exec(message.content);

    if (match) {
      if (!fileGroup) {
        fileGroup = {
          id: `${index}-files`,
          role: "ai",
          isFileGroup: true,
          statusLines: [],
        };
        result.push(fileGroup);
      } else {
        // Move the existing group to come after whatever's been added
        // since, so it always renders at the position of the latest
        // "Created file" entry rather than the first.
        result.splice(result.indexOf(fileGroup), 1);
        result.push(fileGroup);
      }
      fileGroup.statusLines.push(match[1]);
      return;
    }

    result.push({
      id: `${index}-${message.role}`,                                         // Unique ID for each message
      role: message.role === "user" ? "user" : "ai",                          // convert backend role into user or AI
      text: message.content,                                                  // Message content as displayed text
    });
  });

  // Now that the group's final file count is known, give it a summary line.
  if (fileGroup) {
    const count = fileGroup.statusLines.length;
    fileGroup.text = `Created ${count} file${count === 1 ? "" : "s"}`;
  }

  return result;
}


// Convert URL slug into a readable project name
function toTitleCase(slug) {
  if (!slug) return "Untitled";                                                // Return default name if slug is missing

  return slug                                                                  // Splitting slug into words and capatalize each word
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}