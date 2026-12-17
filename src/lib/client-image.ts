/**
 * 원본: E2P.AI/lib/client-image.ts (웹에서 바뀌면 같이 고칠 것)
 * 업로드 전 브라우저에서 이미지 줄이기: EXIF 방향 적용 → 긴 변 maxSide 이하 → JPEG.
 * 캔버스로 다시 그리므로 EXIF(위치 정보 등)는 남지 않는다. 서버에서도 한 번 더 제거한다.
 */
export class ImageReadError extends Error {}

export async function resizeForUpload(file: Blob, maxSide: number, quality = 0.85): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new ImageReadError("decode failed");
  }
  try {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new ImageReadError("no canvas");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (!blob) throw new ImageReadError("encode failed");
    const name = file instanceof File ? file.name.replace(/\.[^.]+$/, "") || "image" : "image";
    return new File([blob], `${name}.jpg`, { type: "image/jpeg" });
  } finally {
    bitmap.close();
  }
}
