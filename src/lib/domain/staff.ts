export const STAFF_STATUSES = ["ACTIVE", "ON_LEAVE", "TRANSFERRED", "RETIRED"] as const;
export type StaffStatusValue = (typeof STAFF_STATUSES)[number];

export const STAFF_STATUS_LABELS: Record<StaffStatusValue, string> = {
  ACTIVE: "Active",
  ON_LEAVE: "On leave",
  TRANSFERRED: "Transferred",
  RETIRED: "Retired",
};

export const STAFF_STATUS_TONES: Record<
  StaffStatusValue,
  "success" | "info" | "warning" | "neutral"
> = {
  ACTIVE: "success",
  ON_LEAVE: "warning",
  TRANSFERRED: "info",
  RETIRED: "neutral",
};
