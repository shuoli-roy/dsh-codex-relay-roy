import { createHash } from "node:crypto";

// The attachment store owns bytes. A replay must not reopen a Codex path, mint
// new retry tokens, or depend on whether the source files still exist.
export function recordedHistoryMedia(events = []) {
  const users = new Map();
  const cards = new Map();
  for (const { type, data } of events) {
    if (type === "user/message" && String(data.id).startsWith("codex:")) {
      const images = imageRefs(data);
      if (images.length) users.set(String(data.id), images);
    }
    if (type !== "tool/result") continue;
    const meta = data.meta?.relayMedia;
    if (meta?.v !== 1 || !Array.isArray(meta.entries) || typeof meta.turnId !== "string") continue;
    const supplement = String(data.message?.id).startsWith("codex-media:");
    if (data.message?.id !== `${cardIdentity(meta.turnId, supplement)}:result`) continue;
    cards.set(meta.turnId, { supplement, linkRoot:meta.linkRoot, entries: meta.entries, images: imageRefs(data.message), threadId: meta.threadId });
  }
  return { users, cards };
}

function imageRefs(message) {
  return message.content.filter(block => block.type === "image").map(block => block.attachment);
}

function cardIdentity(id, supplement) {
  return supplement ? `codex-media:${id}` : `codex:${id}:media`;
}

export function historyMediaActivity(id, { supplement, entries, images, threadId, linkRoot }) {
  const identity = cardIdentity(id, supplement);
  const files = new Map();
  for (const entry of entries) {
    if (entry.kind !== "file" || entry.reason || !entry.path || files.has(entry.path)) continue;
    files.set(entry.path, { path: entry.path, ...(entry.description ? { description: entry.description } : {}) });
  }
  return {
    kind: "activity", sourceType: "relayMedia", toolName: "relay_codex_media",
    requestId: `${identity}:request`, resultId: `${identity}:result`, callId: `${identity}:call`,
    arguments: "{}", isError: false,
    resultContent: [
      ...images.map(attachment => ({ type: "image", attachment })),
      { type: "text", text: entries.map(e => e.reason ? `${e.name} [${e.reason}]` : e.name).join("\n") },
    ],
    meta: { relayMedia: { v: 1, threadId, turnId: id, entries, ...(linkRoot ? {linkRoot} : {}) } },
    files: [...files.values()],
  };
}

// Only pass native local attachments and data URLs. The shared importer still
// validates paths, MIME types, sizes and payloads; never fetch web URLs here.
export function userMediaItem(item) {
  if (!Array.isArray(item.content)) return null;
  let found = false;
  // Keep positions intact: retry fingerprints include the original contentIndex.
  const content = item.content.map(part => {
    if (part?.type !== "localImage") {
      if (!["image", "inputImage", "input_image"].includes(part?.type)) return part;
      const url = part.url ?? part.imageUrl ?? part.image_url;
      if (url != null && (typeof url !== "string" || !/^data:image\//i.test(url))) return null;
    }
    found = true;
    return part;
  });
  return found ? { ...item, content } : null;
}

function mayHaveOutputMedia(item) {
  switch (item?.type) {
    case "agentMessage": return item.phase !== "commentary" && typeof item.text === "string" && item.text.includes("](");
    case "mcpToolCall": return Array.isArray(item.result?.content);
    case "dynamicToolCall": return item.tool === "present" || Array.isArray(item.contentItems);
    case "imageView": case "imageGeneration": return true;
    default: return false;
  }
}

// A card belongs to a source turn, not to a path or to a transient attachment
// ID. Group the outputs together so adjacent views share a single gallery.
export async function collectHistoryMedia(media, context, plans, state, existing) {
  const projected = plans.map(plan => plan.timeline.some(entry => existing.has(entry.id ?? entry.requestId)));
  const lastProjected = projected.lastIndexOf(true);
  for (const [index, plan] of plans.entries()) {
    const turnId = plan.sourceId;
    if (state.cards.has(turnId) || plan.users.some(user => state.users.has(user.id))) continue;
    if (!plan.users.length && !plan.items.some(mayHaveOutputMedia)) continue;
    const ctx = { ...context, turnId, historical: true, seen: new Set() };
    // Never rewrite an old immutable prefix. Even an image-only turn omitted
    // by an older release can predate already imported text later in the log.
    const supplement = projected[index] || index < lastProjected;
    const items = [];
    const failures = [];
    for (const { id, item } of plan.users) {
      if (supplement) {
        items.push(item);
        continue;
      }
      const { entries, images } = await media.collect([item], ctx);
      if (images.length) state.users.set(id, images);
      failures.push(...entries.filter(entry => entry.reason));
    }
    for (const item of plan.items) {
      if (mayHaveOutputMedia(item)) items.push(item);
    }
    const batch = items.length ? await media.collect(items, ctx) : { entries: [], images: [] };
    if (!failures.length && !batch.entries.length && !batch.images.length) continue;
    state.cards.set(turnId, {
      supplement, threadId: context.threadId, images: batch.images, linkRoot:context.cwd,
      entries: [...failures, ...batch.entries],
    });
  }
}

// Keep the original MCP activity and its drift check, but don't duplicate
// embedded image bytes in run_code's text, the session cache, and the UI.
export function mcpHistoryText(value, fallback) {
  try {
    return JSON.stringify(value, function (key, field) {
      if (typeof field !== "string") return field;
      if ((["image", "inputImage", "input_image"].includes(this?.type)
        && ["data", "url", "imageUrl", "image_url"].includes(key)) || /^data:image\//i.test(field)) {
        return `[image sha256:${createHash("sha256").update(field).digest("hex")}]`;
      }
      return field;
    }, 2) ?? fallback;
  } catch {
    return fallback;
  }
}
