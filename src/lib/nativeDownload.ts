import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function isNativeAndroidApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function saveAndShareBlobNative(
  blob: Blob,
  filename: string,
  title?: string
): Promise<void> {
  const buffer = await blob.arrayBuffer();
  const base64 = uint8ToBase64(new Uint8Array(buffer));

  const saved = await Filesystem.writeFile({
    path: filename,
    data: base64,
    directory: Directory.Cache,
    recursive: true,
  });

  await Share.share({
    title: title || filename,
    url: saved.uri,
    dialogTitle: `Save or share ${filename}`,
  });
}

export async function saveAndShareTextNative(
  content: string,
  filename: string,
  mimeType: string
): Promise<void> {
  const blob = new Blob([content], { type: mimeType });
  await saveAndShareBlobNative(blob, filename, filename);
}
