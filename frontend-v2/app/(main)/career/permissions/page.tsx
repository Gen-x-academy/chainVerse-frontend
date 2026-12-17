"use client";

import { CareerScreen } from "@/src/features/career/shared/CareerScreen";
import { config, ROLE_PERMISSIONS } from "@/src/features/career/permissions/permissions";

export default function Page() {
  return (
    <CareerScreen config={config}>
      {() => (
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Permissions per career role</caption>
          <thead><tr><th scope="col">Role</th><th scope="col">Allowed actions</th></tr></thead>
          <tbody>
            {Object.entries(ROLE_PERMISSIONS).map(([role, permissions]) => (
              <tr key={role} className="border-t border-gray-200">
                <th scope="row" className="py-1">{role}</th>
                <td>{permissions.join(", ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </CareerScreen>
  );
}
