import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
  plugins: [tailwind(), viteSingleFile()],
  build: { target: "es2022" },
  server: { host: "127.0.0.1", strictPort: true },
});
