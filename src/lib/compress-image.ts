import { MAX_UPLOAD_IMAGE_BYTES } from "@/lib/upload-limits";

export async function compressImageUpload(file: File): Promise<File> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new window.Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("This photo could not be opened."));
      image.src = objectUrl;
    });

    const scale = Math.min(1, 1600 / image.naturalWidth, 1600 / image.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Photo compression is unavailable in this browser.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    for (const quality of [0.72, 0.65, 0.58, 0.5, 0.42]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (blob && blob.size < MAX_UPLOAD_IMAGE_BYTES) {
        const name = file.name.replace(/\.[^.]+$/, "") || "room-photo";
        return new File([blob], `${name}.jpg`, { type: "image/jpeg" });
      }
    }
    throw new Error("This photo could not be compressed below 500 KB. Please choose a smaller image.");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
