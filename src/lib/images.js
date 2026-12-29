/** Shrink a chosen image in the browser before it is stored. */
export async function shrinkImage(file, maxW, maxH) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxW / bitmap.width, maxH / bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob =
    (await new Promise((r) => canvas.toBlob(r, "image/webp", 0.85))) ||
    (await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.88)));
  return new File([blob], blob.type === "image/webp" ? "image.webp" : "image.jpg", { type: blob.type });
}
