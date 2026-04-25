import type { JobType } from "../types";

export interface SummaryWindow {
  jobType: JobType;
  windowStart: string;
  windowEnd: string;
  label: string;
}

function formatShanghaiParts(date: Date) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  });

  const parts = formatter.formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value || "";

  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
    second: get("second")
  };
}

function isoWithShanghaiOffset(value: string): string {
  return `${value}+08:00`;
}

export function getWindowForJob(date: Date, jobType: JobType): SummaryWindow {
  const parts = formatShanghaiParts(date);
  const baseDate = `${parts.year}-${parts.month}-${parts.day}`;

  if (jobType === "afternoon") {
    return {
      jobType,
      windowStart: isoWithShanghaiOffset(`${baseDate}T00:00:00`),
      windowEnd: isoWithShanghaiOffset(`${baseDate}T14:59:59`),
      label: `${baseDate} 00:00-14:59`
    };
  }

  return {
    jobType,
    windowStart: isoWithShanghaiOffset(`${baseDate}T15:00:00`),
    windowEnd: isoWithShanghaiOffset(`${baseDate}T23:58:59`),
    label: `${baseDate} 15:00-23:58`
  };
}

export function inferScheduledJobType(date: Date): JobType {
  const { hour, minute } = formatShanghaiParts(date);
  if (hour === "15" && minute === "00") {
    return "afternoon";
  }
  return "night";
}

