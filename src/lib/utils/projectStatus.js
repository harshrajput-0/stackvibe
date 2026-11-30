// Was this project's AI build interrupted before it finished?
//
// The builder uses this when a project is opened again later (for example from
// the dashboard). If the build is unfinished, the builder shows the progress,
// "AI limit reached" or "failed" screen (with a Resume button) instead of a
// plain preview of a half-built site.
export function isBuildUnfinished(project) {
  if (!project) return false;

  const status = project.status;

  // Still being built, or stopped by the AI rate limit (partial progress is saved)
  if (status === "pending" || status === "generating" || status === "limit") {
    return true;
  }

  // "failed" can ALSO mean that a chat edit failed on a site that was built
  // fine. So only treat it as an unfinished build if files are still missing.
  if (status === "failed") {
    const planned = project.filesPlanned?.length || 0;
    const generated = project.filesGenerated?.length || 0;
    const hasApp = Boolean(project.files?.["/App.js"]);
    return generated < planned || !hasApp;
  }

  return false;
}
