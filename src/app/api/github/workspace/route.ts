import { NextResponse } from "next/server";
import { requireNeonEditor } from "@/lib/neon/auth";
import {
  getRepositoriesActivity,
  getRepositoryFile,
  getRepositoryWorkspace,
  GitHubWorkspaceError,
  listWorkspaceRepositories,
} from "@/lib/github";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(error: unknown, isAdmin: boolean) {
  console.error("[github/workspace]", error);
  if (error instanceof GitHubWorkspaceError) {
    const message = isAdmin && error.hint ? `${error.message} · ${error.hint}` : error.message;
    return NextResponse.json({ error: message }, { status: error.status });
  }
  return NextResponse.json({ error: "เชื่อม GitHub ไม่สำเร็จ ลองอีกครั้ง" }, { status: 500 });
}

export async function GET(request: Request) {
  let isAdmin = false;
  try {
    const auth = await requireNeonEditor();
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    isAdmin = auth.context.profile.role === "admin";

    const url = new URL(request.url);
    const fresh = url.searchParams.get("fresh") === "1";
    const repository = url.searchParams.get("repo")?.trim();
    const path = url.searchParams.get("path")?.trim();
    const ref = url.searchParams.get("ref")?.trim();

    if (url.searchParams.get("view") === "activity") {
      const { activity, more } = await getRepositoriesActivity(fresh);
      return NextResponse.json({ more, activity: activity.map((item) => (isAdmin ? item : { ...item, hint: null })) });
    }
    if (!repository) {
      return NextResponse.json({ repositories: await listWorkspaceRepositories() });
    }
    if (path) {
      return NextResponse.json({ file: await getRepositoryFile(repository, path, ref) });
    }
    return NextResponse.json(await getRepositoryWorkspace(repository, fresh));
  } catch (error) {
    return fail(error, isAdmin);
  }
}
