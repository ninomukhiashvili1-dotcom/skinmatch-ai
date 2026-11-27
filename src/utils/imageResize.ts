export interface ProcessedImageResult {
  base64: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  previewUrl: string;
  fileName: string;
}

const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_DIMENSION = 1800;

export async function processUploadedLabelImage(
  file: File
): Promise<ProcessedImageResult> {
  if (!ACCEPTED_TYPES.has(file.type)) {
    throw new Error('გთხოვთ ატვირთოთ მხოლოდ JPEG, PNG ან WebP ფორმატის ფოტო.');
  }

  if (file.size > 15 * 1024 * 1024) {
    throw new Error('ფაილის ზომა ძალიან დიდია (მაქსიმუმ 15MB).');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('ფაილის წაკითხვა ვერ მოხერხდა.'));
      }
    };
    reader.onerror = () => reject(new Error('ფაილის წაკითხვა ვერ მოხერხდა.'));
    reader.readAsDataURL(file);
  });

  // Resize only if very large so mobile camera photos stay fast while keeping OCR text sharp
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('სურათის გახსნა ვერ მოხერხდა.'));
    image.src = dataUrl;
  });

  const needsResize =
    img.width > MAX_DIMENSION || img.height > MAX_DIMENSION || file.size > 2.5 * 1024 * 1024;

  if (!needsResize) {
    const base64 = dataUrl.split(',')[1] ?? '';
    return {
      base64,
      mimeType: file.type as ProcessedImageResult['mimeType'],
      previewUrl: dataUrl,
      fileName: file.name,
    };
  }

  const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
  const targetWidth = Math.max(1, Math.round(img.width * scale));
  const targetHeight = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const base64 = dataUrl.split(',')[1] ?? '';
    return {
      base64,
      mimeType: file.type as ProcessedImageResult['mimeType'],
      previewUrl: dataUrl,
      fileName: file.name,
    };
  }

  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
  const outputMime: 'image/jpeg' | 'image/png' | 'image/webp' =
    file.type === 'image/png' && file.size <= 3 * 1024 * 1024 ? 'image/png' : 'image/jpeg';
  const compressedDataUrl = canvas.toDataURL(outputMime, 0.9);
  const base64 = compressedDataUrl.split(',')[1] ?? '';

  return {
    base64,
    mimeType: outputMime,
    previewUrl: compressedDataUrl,
    fileName: file.name,
  };
}
