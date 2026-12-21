import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Dompet — Personal Money Tracker",
    short_name: "Dompet",
    description:
      "Catat keuangan harian, pantau budget, langganan, target tabungan, dan proyeksi arus kas pribadi.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0F0E0D",
    theme_color: "#047857",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
