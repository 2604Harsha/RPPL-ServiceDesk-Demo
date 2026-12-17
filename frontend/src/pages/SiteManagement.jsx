import React from "react";
import OrganizationManager from "./OrganizationManager.jsx";
import ORGANIZATION_CONFIG from "./OrganizationSettings.js";

export default function SiteManagement() {
  return (
    <OrganizationManager
      key="sites"
      config={ORGANIZATION_CONFIG.sites}
    />
  );
}