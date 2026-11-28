export interface ProcessedImageResult {
  base64: string;
  mimeType: 'image/jpeg';
  previewUrl: string;
  fileName: string;
}

const ACCEPTED_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const MAX_WIDTH = 1024;
const JPEG_QUALITY = 0.75;
const MAX_RAW_FILE_BYTES = 25 * 1024 * 1024;

export async function processUploadedLabelImage(
  file: File
): Promise<ProcessedImageResult> {
  const mime = (file.type || '').toLowerCase();
  if (mime && !ACCEPTED_TYPES.has(mime) && !mime.startsWith('image/')) {
    throw new Error('გთხოვთ ატვირთოთ მხოლოდ სურათის ფაილი (JPEG, PNG ან WebP).');
  }

  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('ფაილის ზომა ძალიან დიდია (მაქსიმუმ 25MB).');
  }

  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () =>
        reject(new Error('სურათის გახსნა ვერ მოხერხდა. სცადეთ JPEG ან PNG ფორმატი.'));
      image.src = objectUrl;
    });

    const sourceWidth = img.naturalWidth || img.width;
    const sourceHeight = img.naturalHeight || img.height;

    if (!sourceWidth || !sourceHeight) {
      throw new Error('სურათის ზომების წაკითხვა ვერ მოხერხდა.');
    }

    const scale = Math.min(1, MAX_WIDTH / Math.max(sourceWidth, sourceHeight));
    const targetWidth = Math.max(1, Math.round(sourceWidth * scale));
    const targetHeight = Math.max(1, Math.round(sourceHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('ბრაუზერში სურათის შეკუმშვა ვერ მოხერხდა.');
    }

    // Fill white background so transparent PNGs convert cleanly to JPEG
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const compressedDataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    const base64 = compressedDataUrl.split(',')[1] ?? '';

    if (!base64) {
      throw new Error('შეკუმშული ფოტოს base64 კონვერტაცია ვერ მოხერხდა.');
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'label';
    return {
      base64,
      mimeType: 'image/jpeg',
      previewUrl: compressedDataUrl,
      fileName: `${baseName}.jpg`,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
