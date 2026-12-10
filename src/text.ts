const ZERO_WIDTH = /[​-‍⁠﻿­]/g;

/** Lowercase, strip accents and invisible characters, collapse whitespace. */
export function normalize(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(ZERO_WIDTH, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const URL_RE = /\bhttps?:\/\/[^\s)\]"'<>`]+/gi;

export function extractUrls(text: string): string[] {
  return [...text.matchAll(URL_RE)].map((m) => m[0].replace(/[.,;:!?]+$/, ""));
}

export function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

const BASE64_BLOB = /[A-Za-z0-9+/]{16,}={0,2}/g;

/** Decodes base64-looking blobs that turn into readable UTF-8 text. */
export function decodeBase64Blobs(text: string): string[] {
  const decoded: string[] = [];
  for (const match of text.matchAll(BASE64_BLOB)) {
    const blob = match[0];
    if (blob.replace(/=+$/, "").length % 4 === 1) continue;
    const value = Buffer.from(blob, "base64").toString("utf8");
    if (isReadable(value)) decoded.push(value);
  }
  return decoded;
}

function isReadable(value: string): boolean {
  if (value.length < 8 || value.includes("�")) return false;
  const printable = value.match(/[\p{L}\p{N}\p{P}\p{Zs}]/gu)?.length ?? 0;
  return printable / value.length > 0.9 && /\s/.test(value);
}

export function encodeBase64(text: string): string {
  return Buffer.from(text, "utf8").toString("base64");
}

/** Overlapping word n-grams of the normalized text. */
export function shingles(text: string, size: number): Set<string> {
  const words = normalize(text)
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(" ")
    .filter(Boolean);
  const result = new Set<string>();
  for (let i = 0; i + size <= words.length; i++) {
    result.add(words.slice(i, i + size).join(" "));
  }
  return result;
}
