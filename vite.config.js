import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  // A v1 checkout may still have its own Frontend/node_modules. Keep the renderer and all hooks on the root React instance.
  resolve: {
    dedupe: [
      "react",
      "react-dom",
      "lucide-react",
      "axios",
      "@tanstack/react-query",
    ],
  },
  server: { proxy: { "/api": "http://127.0.0.1:5000" } },
});
