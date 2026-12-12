import { defineConfig } from "astro/config";

export default defineConfig({
  output: "static",
  build: { format: "directory" },
  server: { host: "127.0.0.1", port: 4310, strictPort: true },
  preview: { host: "127.0.0.1", port: 4310, strictPort: true },
});
