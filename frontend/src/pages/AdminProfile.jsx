import React from "react";

import EmployeeProfile from "./EmployeeProfile";

/* =========================================
   ADMIN PROFILE
========================================= */

export default function AdminProfile({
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