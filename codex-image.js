export class MediaError extends Error {
  constructor(code) {
    super(`Codex media unavailable: ${code}`);
    this.code = code;
  }
}

export function detectImageMediaType(data) {
  if (!data || data.length < 3) return null;
  if (hasBytes(data, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return "image/png";
  }
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "image/jpeg";
  if (hasBytes(data, 0, [0x47, 0x49, 0x46, 0x38, 0x37, 0x61])
    || hasBytes(data, 0, [0x47, 0x49, 0x46, 0x38, 0x39, 0x61])) {
    return "image/gif";
  }
  if (hasBytes(data, 0, [0x52, 0x49, 0x46, 0x46])
    && hasBytes(data, 8, [0x57, 0x45, 0x42, 0x50])) {
    return "image/webp";
  }
  return null;
}

function hasBytes(data, offset, expected) {
  return data.length >= offset + expected.length
    && expected.every((byte, index) => data[offset + index] === byte);
}

function normalizeType(value) {
  const type = typeof value === "string" && value.length < 32 && value.toLowerCase();
  if (type === "image/jpg") return "image/jpeg";
  if (!["image/png", "image/jpeg", "image/gif", "image/webp"].includes(type)) throw new MediaError("UNSUPPORTED");
  return type;
}

// Buffer.from(base64) alone silently skips non-alphabet characters and accepts
// truncated input. Check both the encoded bound and the exact decoded length.
function decode(value, limit) {
  const maxChars = Math.ceil(limit / 3) * 4;
  if (typeof value !== "string" || !value) throw new MediaError("INVALID_DATA");
  if (value.length > maxChars + Math.ceil(maxChars / 64) * 2) throw new MediaError("TOO_LARGE");
  const encoded = value.replace(/[\r\n]/g, "");
  if (encoded.length > maxChars) throw new MediaError("TOO_LARGE");
  const padding = encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0;
  const body = encoded.slice(0, encoded.length - padding);
  if (!body || body.length % 4 === 1 || (padding && encoded.length % 4 !== 0) || /[^A-Za-z0-9+/]/.test(body)) {
    throw new MediaError("INVALID_DATA");
  }
  if (Math.floor(body.length * 3 / 4) > limit) throw new MediaError("TOO_LARGE");
  const data = Buffer.from(encoded, "base64");
  if (data.length === 0 || data.length > limit) throw new MediaError("INVALID_DATA");
  if (body.length % 4 && !data.toString("base64", data.length - (data.length % 3)).startsWith(body.slice(-(body.length % 4)))) {
    throw new MediaError("INVALID_DATA"); // non-zero pad bits
  }
  return data;
}

export function decodeInlineImage(item, limit) {
  const mcp = item.type === "mcpImage";
  let declared = mcp ? normalizeType(item.mimeType ?? item.mediaType) : null;
  let value = mcp ? item.data : item.result;
  if (typeof value === "string" && /^data:/i.test(value)) {
    const header = /^data:([^;,]{1,32});base64,/i.exec(value);
    if (!header) throw new MediaError("INVALID_DATA");
    const type = normalizeType(header[1]);
    if (declared && type !== declared) throw new MediaError("INVALID_DATA");
    declared = type;
    value = value.slice(header[0].length);
  }
  const data = decode(value, limit);
  const mediaType = detectImageMediaType(data);
  if (!mediaType) throw new MediaError("UNSUPPORTED");
  if (declared && declared !== mediaType) throw new MediaError("INVALID_DATA");
  const label = typeof item.id === "string" && item.id.slice(0, 80).replace(/[^A-Za-z0-9_-]+/g, "-") || "result";
  const index = Number.isSafeInteger(item.contentIndex) && item.contentIndex >= 0 ? item.contentIndex : 0;
  const suffix = mediaType === "image/jpeg" ? "jpg" : mediaType.slice(6);
  const name = mcp ? `codex-mcp-${label}-${index + 1}.${suffix}` : `codex-${label}.${suffix}`;
  return { data, mediaType, name };
}
