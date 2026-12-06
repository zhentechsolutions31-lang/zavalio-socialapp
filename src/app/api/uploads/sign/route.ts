import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/src/lib/auth";
import {
  getCloudinaryConfig,
  signUploadParams,
  UPLOAD_FOLDERS,
  type UploadFolder,
} from "@/src/lib/cloudinary";

// POST /api/uploads/sign — returns a signed Cloudinary upload payload.
// The client then uploads the file directly to Cloudinary.
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const config = getCloudinaryConfig();
  if (!config) {
    return NextResponse.json(
      { error: "Uploads are not configured (missing Cloudinary env vars)" },
      { status: 500 },
    );
  }

  let body: { folder?: string } = {};
  try {
    body = (await req.json()) as { folder?: string };
  } catch {
    // empty body is fine — defaults to "posts"
  }

  const folderRoot: UploadFolder = UPLOAD_FOLDERS.includes(
    body.folder as UploadFolder,
  )
    ? (body.folder as UploadFolder)
    : "posts";

  // Scope every upload to the current user's own folder.
  const folder = `${folderRoot}/${session.user.id}`;
  const timestamp = Math.floor(Date.now() / 1000);

  const signature = signUploadParams(
    { folder, timestamp },
    config.apiSecret,
  );

  return NextResponse.json({
    cloudName: config.cloudName,
    apiKey: config.apiKey,
    timestamp,
    folder,
    signature,
  });
}
