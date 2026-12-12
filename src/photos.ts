/** The longest side a saved photo keeps, so five photos per idea still fit in the phone's storage for the app. */
const MAX_PHOTO_SIDE = 1024;
const JPEG_QUALITY = 0.75;

/**
 * Reads a photo the user took or chose and shrinks it to a JPEG data URL small enough to save.
 * Rejects if the file isn't a picture the browser can open.
 */
export async function shrinkPhoto(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("That file isn't a picture. Choose a photo instead.");
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => {
      throw new Error("That photo couldn't be opened. Try another one.");
    });
    const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", JPEG_QUALITY);
  } finally {
    URL.revokeObjectURL(url);
  }
}
