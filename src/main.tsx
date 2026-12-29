import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";

import { MOBILE_SITE_URL, shouldOpenMobileSite } from "./versionNavigation";

const browser = navigator as Navigator & { userAgentData?: { mobile: boolean } };

if (shouldOpenMobileSite(new URL(window.location.href), navigator.userAgent, browser.userAgentData?.mobile)) {
  window.location.replace(MOBILE_SITE_URL);
} else {
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}
