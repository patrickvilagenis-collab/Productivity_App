import type { MetadataRoute } from "next";

// PWA manifest — makes the app installable on iOS/Android home screens.
// Drop icon-192.png and icon-512.png into /public to complete the install
// experience (any square PNGs work for the MVP).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Productivity",
    short_name: "Productivity",
    description: "Voice-first personal tracking & continuous improvement",
    start_url: "/",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#0f172a",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
