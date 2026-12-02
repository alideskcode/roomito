import { del } from "@vercel/blob";
import { NextResponse } from "next/server";
import { query, transaction } from "@/lib/db";
import { errorResponse, requireAdmin, withApiErrorLogging } from "@/lib/http";
import { uploadRoomImage } from "@/lib/images";
import { logRuntimeError } from "@/lib/errors";
import { MAX_UPLOAD_IMAGE_BYTES, MAX_UPLOAD_IMAGES, MAX_UPLOAD_REQUEST_BYTES, MAX_UPLOAD_TOTAL_BYTES } from "@/lib/upload-limits";

export const runtime = "nodejs";

async function addAdminRoomImages(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_UPLOAD_REQUEST_BYTES) {
    return errorResponse("The photos are too large to send. Remove some photos and try again.", 413);
  }
  const { id } = await context.params;
  const form = await request.formData();
  const submitted = form.getAll("images");
  const files = submitted.filter((value): value is File => value instanceof File && value.size > 0);
  if (!files.length || files.length !== submitted.length) {
    return errorResponse("Choose one or more valid image files.");
  }
  if (files.length > MAX_UPLOAD_IMAGES) return errorResponse(`Choose no more than ${MAX_UPLOAD_IMAGES} photos at a time.`);
  if (files.some((file) => !file.type.startsWith("image/"))) return errorResponse("Please upload image files only.");
  if (files.some((file) => file.size >= MAX_UPLOAD_IMAGE_BYTES)) {
    return errorResponse("Each photo must be smaller than 500 KB. Please choose smaller images.");
  }
  if (files.reduce((total, file) => total + file.size, 0) > MAX_UPLOAD_TOTAL_BYTES) {
    return errorResponse("Photos exceed the 4 MB total upload limit. Remove some photos and try again.", 413);
  }

  const current = await query<{ status: string; image_count: number }>(
    `SELECT s.status, COUNT(i.id)::int AS image_count
     FROM owner_submissions s LEFT JOIN room_images i ON i.submission_id = s.id
     WHERE s.id = $1 GROUP BY s.id`,
    [id],
  );
  const room = current.rows[0];
  if (!room || !["Approved", "Booked"].includes(room.status)) return errorResponse("Approved room not found.", 404);
  if (room.image_count + files.length > MAX_UPLOAD_IMAGES) {
    return errorResponse(`This room can have up to ${MAX_UPLOAD_IMAGES} photos. It currently has ${room.image_count}.`);
  }

  const uploaded: { url: string; position: number }[] = [];
  try {
    for (const [index, file] of files.entries()) {
      uploaded.push({
        url: await uploadRoomImage(file, `room-${id}-${room.image_count + index}`),
        position: room.image_count + index,
      });
    }

    await transaction(async (client) => {
      const locked = await client.query<{ status: string }>(
        "SELECT status FROM owner_submissions WHERE id = $1 FOR UPDATE",
        [id],
      );
      if (!locked.rows[0] || !["Approved", "Booked"].includes(locked.rows[0].status)) {
        throw new Error("Approved room not found.");
      }
      const count = await client.query<{ image_count: number }>(
        "SELECT COUNT(*)::int AS image_count FROM room_images WHERE submission_id = $1",
        [id],
      );
      const imageCount = count.rows[0].image_count;
      if (imageCount + uploaded.length > MAX_UPLOAD_IMAGES) {
        throw new Error(`This room can have up to ${MAX_UPLOAD_IMAGES} photos. It currently has ${imageCount}.`);
      }
      for (const [index, image] of uploaded.entries()) {
        await client.query(
          "INSERT INTO room_images (submission_id, blob_url, label, position) VALUES ($1, $2, $3, $4)",
          [id, image.url, "Room photo", imageCount + index],
        );
      }
    });

    return NextResponse.json({ ok: true, message: `${uploaded.length} photo${uploaded.length === 1 ? "" : "s"} added.` });
  } catch (error) {
    await Promise.all(uploaded.map(async ({ url }) => {
      try {
        await del(url, { token: process.env.BLOB_READ_WRITE_TOKEN });
      } catch (cleanupError) {
        logRuntimeError("Could not clean up an incomplete room photo upload", cleanupError);
      }
    }));
    logRuntimeError("Could not add photos to room", error);
    if (error instanceof Error && error.message === "Approved room not found.") {
      return errorResponse(error.message, 404);
    }
    if (error instanceof Error && error.message.startsWith("This room can have up to")) {
      return errorResponse(error.message, 409);
    }
    return errorResponse("Photos could not be uploaded. Please try again.", 500);
  }
}

export const POST = withApiErrorLogging(
  "Could not add photos to admin room",
  "Photos could not be uploaded. Please try again.",
  addAdminRoomImages,
);
