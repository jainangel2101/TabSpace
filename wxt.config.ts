import { defineConfig } from "wxt";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  manifest: {
    name: "TabSpace",
    description: "Give every part of your life its own browser windows, links and history.",
    permissions: ["tabs", "storage", "alarms"],
    optional_permissions: ["notifications", "bookmarks"],
    commands: {
      "open-palette": {
        suggested_key: { default: "Alt+Shift+K" },
        description: "Search everything in TabSpace",
      },
      "quick-capture": {
        suggested_key: { default: "Alt+Shift+S" },
        description: "Keep the current page",
      },
      "open-dashboard": {
        suggested_key: { default: "Alt+Shift+D" },
        description: "Open TabSpace",
      },
    },
    browser_specific_settings: {
      gecko: {
        id: "tabspace@angeljain.dev",
        strict_min_version: "128.0",
      },
    },
  },
});
