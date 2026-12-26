// Public tracking ID issued by Amazon Associates; this is not a secret.
export const AMAZON_ASSOCIATE_ID = "goldengamesne-20";
export const AMAZON_DISCLOSURE = "As an Amazon Associate I earn from qualifying purchases.";

// Amazon permits Special Links to relevant search-result pages. Use a fixed list
// of queries, not user-provided URLs, redirects or visitor-level tracking tags.
export function gearSearchUrl(query: string) {
  const url = new URL("https://www.amazon.com/s");
  url.searchParams.set("k", query);
  url.searchParams.set("tag", AMAZON_ASSOCIATE_ID);
  return url.toString();
}

export const gearCategories = [
  { id: "storage", name: "PS5 M.2 SSD storage", label: "STORAGE", query: "PS5 compatible M.2 NVMe SSD heatsink", detail: "For more room for your installed games. Check the PS5's official size, speed and heatsink requirements before buying." },
  { id: "controllers", name: "Controllers & charging", label: "CONTROLS", query: "PS5 DualSense wireless controller charging station", detail: "Look for PS5-compatible controllers and charging docks; verify platform compatibility and what is included." },
  { id: "headsets", name: "Gaming headsets", label: "AUDIO", query: "PS5 gaming headset microphone", detail: "Consider microphone quality, comfort and console compatibility. Not every Bluetooth headset works directly with PS5." },
  { id: "capture", name: "Capture cards for creators", label: "RECORDING", query: "HDMI capture card PS5 OBS", detail: "For recording console gameplay with OBS. Compare capture resolution, passthrough refresh rate and USB bandwidth." },
  { id: "external", name: "External game storage", label: "BACKUP & STORAGE", query: "external USB SSD PS5 compatible storage", detail: "Useful for archiving PS5 games and playing compatible PS4 games. PS5 games must be moved back to compatible internal storage to play." },
  { id: "display", name: "Display & HDMI accessories", label: "DISPLAY", query: "certified ultra high speed HDMI cable PS5", detail: "For a clean setup, check your display's input capabilities and choose a certified cable suitable for the resolution and refresh rate." },
] as const;
