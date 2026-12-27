import React from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/bricolage-grotesque/wdth.css";
import "@fontsource-variable/hanken-grotesk";
import { Popup } from "../../src/components/Popup";
import "../../src/styles/global.css";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode><Popup /></React.StrictMode>,
);
