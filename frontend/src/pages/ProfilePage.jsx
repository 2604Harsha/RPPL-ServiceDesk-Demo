import React from "react";

import { Navigate } from "react-router-dom";

import EmployeeProfile from "./EmployeeProfile";
import AgentProfile from "./AgentProfile";
import AdminProfile from "./AdminProfile";
import ManagerProfile from "./ManagerProfile";

export default function ProfilePage({
  user,
  onUserUpdate,
}) {
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const role = String(user.role || "")
    .trim()
    .toLowerCase();

  /* ADMIN PROFILE */

  if (role === "admin") {
    return (
      <AdminProfile
        key={user.id}
        user={user}
        onUserUpdate={onUserUpdate}
      />
    );
  }

  /* MANAGER PROFILE */

  if (
    role === "manager" ||
    role === "ho_admin"
  ) {
    return (
      <ManagerProfile
        key={user.id}
        user={user}
        onUserUpdate={onUserUpdate}
      />
    );
  }

  /* EXISTING AGENT PROFILE */

  if (role === "agent") {
    return (
      <AgentProfile
        key={user.id}
        user={user}
        onUserUpdate={onUserUpdate}
      />
    );
  }

  /* EXISTING EMPLOYEE PROFILE */

  if (role === "employee") {
    return (
      <EmployeeProfile
        key={user.id}
        user={user}
        onUserChange={onUserUpdate}
      />
    );
  }

  return <Navigate to="/dashboard" replace />;
}