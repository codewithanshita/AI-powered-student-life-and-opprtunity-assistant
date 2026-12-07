import "dotenv/config";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const apiPort = process.env.PORT || "5000";

export default defineConfig({
  plugins: [react()],
  envDir: "..",
  envPrefix: ["VITE_", "CLERK_PUBLISHABLE_KEY"],
  server: {
    proxy: {
      "/api": `http://127.0.0.1:${apiPort}`,
    },
  },
  build: {
    outDir: "../dist/public",
    emptyOutDir: true,
  },
});
