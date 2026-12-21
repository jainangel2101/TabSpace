import React from "react";
import { createRoot } from "react-dom/client";
import { Popup } from "../../src/components/Popup";
import "../../src/styles/global.css";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode><Popup /></React.StrictMode>,
);
