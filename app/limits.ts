export const PART = 8 * 1024 * 1024,
  MAX = 500 * 1024 * 1024;
export const WARN = 7e9,
  HIGH = 8e9,
  STOP = 9e9;
const types: Record<string, string> = {
  zip: "application/zip application/x-zip-compressed",
  rar: "application/vnd.rar application/x-rar-compressed",
  "7z": "application/x-7z-compressed",
  elf: "application/x-elf",
  pkg: "application/vnd.apple.installer+xml application/x-newton-compatible-pkg",
  bin: "application/macbinary",
  pdf: "application/pdf",
  txt: "text/plain",
  json: "application/json text/json",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  self: "",
  prx: "",
  sprx: "",
  iso: "application/x-iso9660-image",
  gz: "application/gzip",
  tar: "application/x-tar",
  exfat: "",
};
export function valid(name: string, size: number, type: string) {
  if (
    typeof name !== "string" ||
    typeof type !== "string" ||
    !Number.isSafeInteger(size) ||
    size < 1 ||
    size > MAX ||
    !/^[-a-zA-Z0-9_][\w .()-]{0,149}\.[a-zA-Z0-9]+$/.test(name) ||
    name.includes("..")
  )
    return false;
  const ext = name.split(".").pop()!.toLowerCase();
  return (
    Object.hasOwn(types, ext) &&
    (!type ||
      type === "application/octet-stream" ||
      types[ext].split(" ").includes(type.toLowerCase()))
  );
}
export function partLength(size: number, n: number) {
  return Math.min(PART, size - (n - 1) * PART);
}
