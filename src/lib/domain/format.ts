export function formatKES(amount: number, options?: { compact?: boolean }) {
  if (options?.compact && Math.abs(amount) >= 1000) {
    return `KES ${(amount / 1000).toLocaleString("en-KE", {
      maximumFractionDigits: 1,
    })}K`;
  }
  return `KES ${Math.round(amount).toLocaleString("en-KE")}`;
}

export function formatDate(value: string | Date | null | undefined, style: "short" | "long" = "short") {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-KE", {
    day: "numeric",
    month: style === "long" ? "long" : "short",
    year: "numeric",
    timeZone: "Africa/Nairobi",
  }).format(date);
}

export function formatDateTime(value: string | Date | null | undefined) {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Africa/Nairobi",
  }).format(date);
}

export function dateInputValue(value: string | Date | null | undefined) {
  if (!value) return "";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "";
  // Calendar dates are stored at midnight in Nairobi; format in that timezone so
  // date inputs do not drift to the previous day when the server runs in UTC+3.
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Africa/Nairobi",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function monthDay(value: string | Date | null | undefined) {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-KE", {
    day: "numeric",
    month: "short",
    timeZone: "Africa/Nairobi",
  }).format(date);
}

export function amountInWords(amount: number): string {
  const ones = [
    "",
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
    "seven",
    "eight",
    "nine",
    "ten",
    "eleven",
    "twelve",
    "thirteen",
    "fourteen",
    "fifteen",
    "sixteen",
    "seventeen",
    "eighteen",
    "nineteen",
  ];
  const tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

  function belowThousand(value: number): string {
    if (value === 0) return "";
    if (value < 20) return ones[value];
    if (value < 100) {
      return `${tens[Math.floor(value / 10)]}${value % 10 ? `-${ones[value % 10]}` : ""}`;
    }
    return `${ones[Math.floor(value / 100)]} hundred${
      value % 100 ? ` and ${belowThousand(value % 100)}` : ""
    }`;
  }

  function words(value: number): string {
    if (value === 0) return "zero";
    const parts: string[] = [];
    const millions = Math.floor(value / 1_000_000);
    const thousands = Math.floor((value % 1_000_000) / 1000);
    const remainder = value % 1000;
    if (millions) parts.push(`${words(millions)} million`);
    if (thousands) parts.push(`${belowThousand(thousands)} thousand`);
    if (remainder) parts.push(belowThousand(remainder));
    return parts.join(" ").replace(/\s+/g, " ").trim();
  }

  const shillings = Math.floor(Math.abs(amount));
  const cents = Math.round((Math.abs(amount) - shillings) * 100);
  const sentence = `${words(shillings)} shilling${shillings === 1 ? "" : "s"}${
    cents ? ` and ${words(cents)} cent${cents === 1 ? "" : "s"}` : ""
  } only`;
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}
