// One source of truth for the settings that every test run must put back (V3 R1-A.1).
// Before this file, restore-defaults parsed migration 0003, whose approvals were still ON for
// incident / correction / material_request, so every e2e run silently turned approvals back on.
const off = (approver, role_key = null) => ({ required: false, approver, role_key });

export const DEFAULT_APPROVALS = {
  ops: {
    transfer: off("manager"),
    return: off("manager"),
    incident: off("manager"),
    correction: off("admin"),
    maintenance: off("role", "mgr_maintenance"),
    material_request: off("role", "mgr_projects"),
  },
  material_requests: { approver: "role", role_key: "mgr_projects", green_auto: true },
};

export const DEFAULT_CUSTODY = { block_over_balance: false };
