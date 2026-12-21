import React from "react";
import { createRoot } from "react-dom/client";
import { WorkspaceApp } from "../../src/components/WorkspaceApp";
import "../../src/styles/global.css";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode><WorkspaceApp mode="dashboard" /></React.StrictMode>,
);
