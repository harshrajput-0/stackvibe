import { auth } from "@clerk/nextjs/server";
import { connectDB } from "@/lib/db.js";
import { saveProjectFileEdits } from "@/controllers/project.controller.js";
import { HttpError } from "@/lib/httpErrors.js";

// Save edits to SOME of a project's files. Send { files: { "/App.js": "new code" } }
// and only those files are changed; every other file is left alone.
export async function PATCH(req, { params }) {
  try {
    await connectDB();
    const { id } = await params;
    const { userId } = await auth();
    const { files } = await req.json();
    const result = await saveProjectFileEdits(id, userId, files);
    return Response.json(result);
  } catch (err) {
    if (err instanceof HttpError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    console.error("[PATCH /api/projects/:id/files]", err);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}
