import React from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/bricolage-grotesque/wdth.css";
import "@fontsource-variable/hanken-grotesk";
import { App } from "../../src/components/App";
import "../../src/styles/global.css";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode><App narrow /></React.StrictMode>,
);
