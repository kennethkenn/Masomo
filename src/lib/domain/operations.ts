export type BadgeTone = "success" | "danger" | "warning" | "neutral" | "info" | "brand";

export const DISCIPLINE_SEVERITIES = ["MINOR", "MODERATE", "SERIOUS"] as const;
export type DisciplineSeverityValue = (typeof DISCIPLINE_SEVERITIES)[number];
export const DISCIPLINE_SEVERITY_LABELS: Record<DisciplineSeverityValue, string> = {
  MINOR: "Minor",
  MODERATE: "Moderate",
  SERIOUS: "Serious",
};
export const DISCIPLINE_SEVERITY_TONES: Record<DisciplineSeverityValue, BadgeTone> = {
  MINOR: "neutral",
  MODERATE: "warning",
  SERIOUS: "danger",
};

export const DISCIPLINE_STATUSES = ["OPEN", "RESOLVED"] as const;
export type DisciplineStatusValue = (typeof DISCIPLINE_STATUSES)[number];
export const DISCIPLINE_STATUS_LABELS: Record<DisciplineStatusValue, string> = {
  OPEN: "Open",
  RESOLVED: "Resolved",
};
export const DISCIPLINE_STATUS_TONES: Record<DisciplineStatusValue, BadgeTone> = {
  OPEN: "warning",
  RESOLVED: "success",
};
export const DISCIPLINE_CATEGORIES = [
  "Minor misconduct",
  "Latecoming",
  "Uniform & grooming",
  "Disruption in class",
  "Bullying or harassment",
  "Property damage",
  "Theft",
  "Safety concern",
  "Other",
] as const;

export const LESSON_PLAN_STATUSES = ["DRAFT", "SUBMITTED", "APPROVED"] as const;
export type LessonPlanStatusValue = (typeof LESSON_PLAN_STATUSES)[number];
export const LESSON_PLAN_STATUS_LABELS: Record<LessonPlanStatusValue, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  APPROVED: "Approved",
};
export const LESSON_PLAN_STATUS_TONES: Record<LessonPlanStatusValue, BadgeTone> = {
  DRAFT: "neutral",
  SUBMITTED: "warning",
  APPROVED: "success",
};

export const INVENTORY_CONDITIONS = ["NEW", "GOOD", "FAIR", "POOR", "DAMAGED"] as const;
export type InventoryConditionValue = (typeof INVENTORY_CONDITIONS)[number];
export const INVENTORY_CONDITION_LABELS: Record<InventoryConditionValue, string> = {
  NEW: "New",
  GOOD: "Good",
  FAIR: "Fair",
  POOR: "Poor",
  DAMAGED: "Damaged",
};
export const INVENTORY_CONDITION_TONES: Record<InventoryConditionValue, BadgeTone> = {
  NEW: "info",
  GOOD: "success",
  FAIR: "warning",
  POOR: "warning",
  DAMAGED: "danger",
};
export const INVENTORY_CATEGORIES = [
  "Textbooks",
  "Furniture",
  "Lab Equipment",
  "ICT Equipment",
  "Sports Equipment",
  "Stationery",
  "Cleaning Supplies",
  "Kitchen",
  "General",
] as const;

export const COMMUNICATION_AUDIENCES = ["ALL", "CLASS", "STUDENT"] as const;
export type CommunicationAudienceValue = (typeof COMMUNICATION_AUDIENCES)[number];
export const COMMUNICATION_AUDIENCE_LABELS: Record<CommunicationAudienceValue, string> = {
  ALL: "All parents",
  CLASS: "Class parents",
  STUDENT: "Individual guardian",
};
export const COMMUNICATION_CHANNELS = ["SMS", "EMAIL", "CALL", "IN_APP"] as const;
export type CommunicationChannelValue = (typeof COMMUNICATION_CHANNELS)[number];
export const COMMUNICATION_CHANNEL_LABELS: Record<CommunicationChannelValue, string> = {
  SMS: "SMS",
  EMAIL: "Email",
  CALL: "Phone call",
  IN_APP: "In-app notice",
};
export const COMMUNICATION_STATUSES = ["DRAFT", "SENT"] as const;
export type CommunicationStatusValue = (typeof COMMUNICATION_STATUSES)[number];
export const COMMUNICATION_STATUS_LABELS: Record<CommunicationStatusValue, string> = {
  DRAFT: "Draft",
  SENT: "Sent",
};
export const COMMUNICATION_STATUS_TONES: Record<CommunicationStatusValue, BadgeTone> = {
  DRAFT: "neutral",
  SENT: "success",
};
