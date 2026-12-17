import React from "react";
import Dashboard from "../components/Dashboard";

export default function SAPDashboard({ user }) {
  return (
    <Dashboard
      title="SAP Department"
      subtitle="Manage SAP department tickets and performance"
      departmentCode="SAP"
      user={user}
    />
  );
}