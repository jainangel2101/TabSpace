import { defineConfig } from "wxt";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  manifest: {
    name: "TabSpace",
    description: "A cross-browser workspace and tab manager.",
    permissions: ["tabs", "storage"],
    action: {
      default_title: "Open TabSpace",
      default_popup: "popup.html",
    },
    browser_specific_settings: {
      gecko: {
        id: "tabspace@angeljain.dev",
        strict_min_version: "115.0",
      },
    },
  },
});
