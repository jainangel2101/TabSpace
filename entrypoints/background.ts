export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(() => {
    // Keep installation side effects minimal. Workspace data is initialized
    // lazily by the database layer when the UI first opens.
  });

  browser.commands?.onCommand.addListener((command) => {
    if (command === "open-dashboard") {
      void browser.tabs.create({ url: browser.runtime.getURL("/dashboard.html") });
    }
  });
});
