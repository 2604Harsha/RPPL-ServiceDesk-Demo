import React from "react";

import EmployeeProfile from "./EmployeeProfile";

/* =========================================
   MANAGER PROFILE
========================================= */

export default function ManagerProfile({
  user,
  onUserUpdate,
}) {
  return (
    <EmployeeProfile
      key={user?.id}
      user={user}
      onUserChange={onUserUpdate}
    />
  );
}