// Shared by the admin panel (browser) and the upload routes. Videos are sent in pieces small
// enough for every hop: Next buffers at most 10 MB per request through proxy.ts, IIS refuses
// more than 30 MB and Cloudflare more than 100 MB.
export const CHUNK_BYTES = 8 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 4 * 1024 * 1024 * 1024; // 4 GB
export const VIDEO_EXTENSIONS = ["mp4", "m4v", "mov", "webm"] as const;
export const VIDEO_ACCEPT = "video/mp4,video/quicktime,video/webm,.mp4,.m4v,.mov,.webm";
