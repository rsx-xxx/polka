import dns from "node:dns";
import fs from "node:fs";
import https from "node:https";
import net from "node:net";
import path from "node:path";

const MAX_BYTES = 10 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 10_000;

const privateRanges = new net.BlockList();
for (const [prefix, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3],
] as const) {
  privateRanges.addSubnet(prefix, bits, "ipv4");
}

/** Only globally routable addresses, so a pasted link cannot reach this server's own network. */
export function isPublicAddress(address: string): boolean {
  if (net.isIPv4(address)) return !privateRanges.check(address, "ipv4");
  // 2000::/3 is all global unicast; 2002::/16 and 2001:0::/32 tunnel to IPv4 addresses
  return /^[23][0-9a-f]{3}:/i.test(address) && !/^(2002:|2001:0{0,4}:)/i.test(address);
}

// Checked when the socket connects, so DNS cannot change between the check and the request.
const publicLookup: net.LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 0);
    const list = addresses.filter((a) => isPublicAddress(a.address));
    if (list.length === 0) return callback(new Error("Address not allowed"), "", 0);
    if (options.all) return callback(null, list);
    callback(null, list[0].address, list[0].family);
  });
};

export function imageExtension(bytes: Buffer): string | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  if (bytes.subarray(0, 4).toString("latin1") === "\x89PNG") return "png";
  if (/^GIF8[79]a/.test(bytes.subarray(0, 6).toString("latin1"))) return "gif";
  if (bytes.subarray(0, 4).toString("latin1") === "RIFF" && bytes.subarray(8, 12).toString("latin1") === "WEBP") {
    return "webp";
  }
  if (/^ftypavi[fs]/.test(bytes.subarray(4, 12).toString("latin1"))) return "avif";
  return null;
}

function download(url: URL, redirects = 0): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const host = url.hostname.replace(/^\[|\]$/g, "");
    if (url.protocol !== "https:" || (net.isIP(host) && !isPublicAddress(host))) {
      return reject(new Error("Address not allowed"));
    }
    const req = https.get(
      url,
      {
        lookup: publicLookup,
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; PolkaShelf/1.0)",
          Accept: "image/webp,image/jpeg,image/png,image/*;q=0.5",
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          if (redirects >= MAX_REDIRECTS) return reject(new Error("Too many redirects"));
          let next: URL;
          try {
            next = new URL(res.headers.location, url);
          } catch (err) {
            return reject(err);
          }
          return resolve(download(next, redirects + 1));
        }
        if (status !== 200) {
          res.resume();
          return reject(new Error(`HTTP ${status}`));
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_BYTES) req.destroy(new Error("Image is too large"));
          else chunks.push(chunk);
        });
        res.on("end", () => resolve(Buffer.concat(chunks)));
        res.on("error", reject);
      }
    );
    req.on("error", reject);
  });
}

/** Saves a copy of an external image and returns its local URL, or null when it is not a usable image. */
export async function saveRemoteCover(url: string, gameId: number): Promise<string | null> {
  try {
    const bytes = await download(new URL(url));
    const ext = imageExtension(bytes);
    if (!ext) return null;
    const dir = path.resolve(/*turbopackIgnore: true*/ process.env.UPLOADS_DIR || "./data/uploads", "covers");
    fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
    const filename = `g-${gameId}-${Date.now()}.${ext}`;
    fs.writeFileSync(/*turbopackIgnore: true*/ path.join(dir, filename), bytes);
    return `/api/covers/${filename}`;
  } catch {
    return null;
  }
}
