import { ALERT_DAYS, DEADLINE_TIME } from "../config";
import { formatDay } from "./dates";

const DAY = 24 * 60 * 60 * 1000;

/**
 * While testing on your own computer you can pretend the deadline is close: add ?alertDaysLeft=3 to any address
 * (for example http://localhost:5173/apply?alertDaysLeft=3). It is remembered for the browser tab, only works when
 * running locally, and ?alertDaysLeft=off turns it off again. The live site ignores it.
 */
function previewDaysLeft(): number | null {
  if (!import.meta.env.DEV) return null;
  try {
    const fromUrl = new URLSearchParams(window.location.search).get("alertDaysLeft");
    if (fromUrl === "off") sessionStorage.removeItem("alertDaysLeft");
    else if (fromUrl !== null && !Number.isNaN(Number(fromUrl))) sessionStorage.setItem("alertDaysLeft", fromUrl);
    const kept = sessionStorage.getItem("alertDaysLeft");
    return kept !== null && !Number.isNaN(Number(kept)) ? Number(kept) : null;
  } catch {
    return null;
  }
}

/** The headline for the red bar, or null when it is too early (or too late) for one. */
export function deadlineHeadline(deadlineIso: string, fixEndsIso: string | null): string | null {
  const deadline = new Date(deadlineIso).getTime();
  const preview = previewDaysLeft();
  const now = preview === null ? Date.now() : deadline - preview * DAY;
  const left = deadline - now;
  if (left > ALERT_DAYS * DAY) return null;
  if (left > 0) {
    const due = `Due ${formatDay(deadlineIso)} at ${DEADLINE_TIME}.`;
    if (left < DAY) return `Due in less than a day. ${due}`;
    const days = Math.ceil(left / DAY);
    return `${days} ${days === 1 ? "day" : "days"} left. ${due}`;
  }
  if (fixEndsIso && now < new Date(fixEndsIso).getTime()) {
    return `The deadline has passed. You can still fix what is listed below until ${formatDay(fixEndsIso)}.`;
  }
  return null;
}
