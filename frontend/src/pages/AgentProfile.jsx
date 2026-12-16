import React from "react";

import EmployeeProfile from "../pages/EmployeeProfile";

/* =========================================
   AGENT PROFILE
========================================= */

export default function AgentProfile({
  user,
  onUserUpdate,
  onUserChange,
}) {
  if (!user) {
    return (
      <div className="agent-loading">
        Loading agent profile...
      </div>
    );
  }

  return (
    <EmployeeProfile
      key={
        user.id ||
        user.employee_id ||
        user.email
      }
      user={user}
      onUserChange={
        onUserChange || onUserUpdate
      }
    />
  );
}