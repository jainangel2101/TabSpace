import { defineConfig } from "wxt";
import tailwindcss from "@tailwindcss/vite";

const SITES = ["https://*/*", "http://*/*"];

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  manifest: ({ manifestVersion }) => ({
    name: "TabSpace",
    description: "Give every part of your life its own browser windows, links and history.",
    permissions: ["tabs", "storage", "alarms", "idle", "contextMenus"],
    // Version 2 manifests list optional sites together with the permissions.
    optional_permissions: ["notifications", "bookmarks", ...(manifestVersion === 2 ? SITES : ["tabGroups" as const])],
    ...(manifestVersion === 3 && { optional_host_permissions: SITES }),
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
      // Browsers allow only a few preset keys. These are for people to set themselves.
      "take-snapshot": { description: "Take a snapshot of this space" },
      "new-space": { description: "Create a space" },
    },
    browser_specific_settings: {
      gecko: {
        id: "tabspace@angeljain.dev",
        strict_min_version: "128.0",
      },
    },
  }),
});
