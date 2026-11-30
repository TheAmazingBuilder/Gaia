import "server-only";

const OLE_SIGNATURE = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const WEBP_SIGNATURE = Buffer.from("WEBP");
const EBML_SIGNATURE = Buffer.from([0x1a, 0x45, 0xdf, 0xa3]);

function startsWith(buffer: Buffer, signature: Buffer): boolean {
  return buffer.length >= signature.length && buffer.subarray(0, signature.length).equals(signature);
}

/** Compare browser-declared MIME against recognizable file signatures before Storage upload. */
export function fileContentMatchesMime(mimeType: string, buffer: Buffer): boolean {
  const mime = mimeType.toLowerCase().split(";")[0]?.trim() ?? "";
  if (!mime || mime === "application/octet-stream") return true;

  if (mime === "application/pdf") return buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  if (mime === "image/png") return startsWith(buffer, PNG_SIGNATURE);
  if (mime === "image/jpeg") return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mime === "image/gif") return ["GIF87a", "GIF89a"].some((signature) => buffer.subarray(0, 6).toString("ascii") === signature);
  if (mime === "image/webp") return buffer.length >= 12 && buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).equals(WEBP_SIGNATURE);
  if (mime === "image/avif") return buffer.length >= 12 && buffer.subarray(4, 8).toString("ascii") === "ftyp" && /avif|avis/.test(buffer.subarray(8, 16).toString("ascii"));

  if (mime === "audio/mpeg") return buffer.subarray(0, 3).toString("ascii") === "ID3" || (buffer.length >= 2 && buffer[0] === 0xff && (buffer[1]! & 0xe0) === 0xe0);
  if (mime === "audio/wav" || mime === "audio/x-wav") return buffer.length >= 12 && buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WAVE";
  if (mime === "audio/ogg") return buffer.subarray(0, 4).toString("ascii") === "OggS";
  if (mime === "video/webm") return startsWith(buffer, EBML_SIGNATURE);
  if (mime === "video/mp4" || mime === "video/quicktime" || mime === "audio/mp4") return buffer.length >= 12 && buffer.subarray(4, 8).toString("ascii") === "ftyp";

  if (mime.startsWith("image/") || mime.startsWith("audio/") || mime.startsWith("video/")) return false;
  if (mime.startsWith("text/")) {
    try {
      new TextDecoder("utf-8", { fatal: true }).decode(buffer);
      return !buffer.includes(0);
    } catch {
      return false;
    }
  }
  if (mime === "application/json") {
    try {
      JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(buffer));
      return true;
    } catch {
      return false;
    }
  }
  if (mime === "application/rtf") return buffer.subarray(0, 5).toString("ascii") === "{\\rtf";
  if (mime.startsWith("application/vnd.openxmlformats-officedocument.") || mime.startsWith("application/vnd.oasis.opendocument.")) {
    return buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
  }
  if (mime === "application/msword" || mime === "application/vnd.ms-excel" || mime === "application/vnd.ms-powerpoint") {
    return startsWith(buffer, OLE_SIGNATURE);
  }

  // Unknown non-active formats remain downloadable as attachments, never inline.
  return true;
}
