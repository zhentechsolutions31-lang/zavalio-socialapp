import "server-only";
import crypto from "node:crypto";

// Cloudinary configuration + signing (docs/09 §1, docs/05 Uploads).
//
// We talk to Cloudinary's REST API directly (no SDK dependency):
//   1. Client asks POST /api/uploads/sign for a signature.
//   2. Client uploads the file straight to Cloudinary with that signature.
//   3. The signed URL host (res.cloudinary.com) is validated on every create
//      endpoint before persisting.

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export function getCloudinaryConfig(): CloudinaryConfig | null {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret };
}

/** Cloudinary signature = sha1(sorted params joined with & + api_secret). */
export function signUploadParams(
  params: Record<string, string | number>,
  apiSecret: string,
): string {
  const toSign = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
  return crypto
    .createHash("sha1")
    .update(toSign + apiSecret)
    .digest("hex");
}

/** Allowed upload folders (client sends the prefix; the API scopes it to the user). */
export const UPLOAD_FOLDERS = ["posts", "avatars", "stories", "chat"] as const;
export type UploadFolder = (typeof UPLOAD_FOLDERS)[number];

/** True only for https URLs hosted on res.cloudinary.com. */
export function isCloudinaryUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && parsed.hostname === "res.cloudinary.com";
  } catch {
    return false;
  }
}
