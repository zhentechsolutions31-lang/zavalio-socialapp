// Client-side Cloudinary upload helper.
// 1. Ask our API for a signed payload, 2. upload the file straight to Cloudinary.

export interface UploadedMedia {
  url: string;
  type: "IMAGE" | "VIDEO";
  width?: number;
  height?: number;
  duration?: number;
}

export type UploadFolder = "posts" | "avatars" | "stories" | "chat";

export async function uploadToCloudinary(
  file: File,
  folder: UploadFolder = "posts",
  onProgress?: (percent: number) => void,
): Promise<UploadedMedia> {
  const signRes = await fetch("/api/uploads/sign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ folder }),
  });

  if (!signRes.ok) {
    const data = (await signRes.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error ?? "Upload is not configured");
  }

  const { cloudName, apiKey, timestamp, folder: signedFolder, signature } =
    (await signRes.json()) as {
      cloudName: string;
      apiKey: string;
      timestamp: number;
      folder: string;
      signature: string;
    };

  const formData = new FormData();
  formData.append("file", file);
  formData.append("api_key", apiKey);
  formData.append("timestamp", String(timestamp));
  formData.append("folder", signedFolder);
  formData.append("signature", signature);

  return new Promise<UploadedMedia>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(
      "POST",
      `https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`,
    );

    xhr.upload.onprogress = (event) => {
      if (onProgress && event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        const data = JSON.parse(xhr.responseText) as {
          secure_url: string;
          resource_type: string;
          width?: number;
          height?: number;
          duration?: number;
        };
        resolve({
          url: data.secure_url,
          type: data.resource_type === "video" ? "VIDEO" : "IMAGE",
          width: data.width,
          height: data.height,
          duration: data.duration ? Math.round(data.duration) : undefined,
        });
      } else {
        reject(new Error("Upload failed. Please try again."));
      }
    };

    xhr.onerror = () => reject(new Error("Upload failed. Please try again."));
    xhr.send(formData);
  });
}
