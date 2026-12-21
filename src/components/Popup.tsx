import { Layers3, LayoutDashboard, PanelRight, Sparkles } from "lucide-react";
import { openDashboard, openSidePanelPage } from "../services/browser";

export function Popup() {
  return (
    <main className="popup-shell">
      <div className="brand-lockup">
        <div className="brand-mark"><Layers3 size={19} /></div>
        <div><strong>TabSpace</strong><span>Your browser, organised.</span></div>
      </div>
      <div className="popup-note"><Sparkles size={15} /> Pick up where you left off.</div>
      <button className="primary-button" onClick={() => void openDashboard()}>
        <LayoutDashboard size={17} /> Open dashboard
      </button>
      <button className="secondary-button" onClick={() => void openSidePanelPage()}>
        <PanelRight size={17} /> Open workspace panel
      </button>
      <p className="popup-footnote">Your workspaces stay on this device.</p>
    </main>
  );
}
