import { onClientCallback, online } from "@aicore8/lib/server";
import { fail } from "@aicore8/lib/shared";
import { EVENTS } from "common/police";
import { core, settings } from "./content";

/**
 * An officer's callsign (kora_police / qb-policejob): character metadata `callsign`, the key QB scripts read from
 * `PlayerData.metadata.callsign`. Letters, digits and dashes, up to 8.
 */
const CALLSIGN = /^[A-Z0-9-]{1,8}$/;

export function callsignOf(source: number): string | null {
  const value: unknown = core.GetMeta(source, "callsign");
  return typeof value === "string" && CALLSIGN.test(value) ? value : null;
}

onClientCallback(
  EVENTS.callsign,
  {
    args: ([text]) => {
      if (typeof text !== "string") return null;
      const value = text.trim().toUpperCase();
      return value === "" || CALLSIGN.test(value) ? [value] : null;
    },
    rate: { count: 2, windowMs: 5000 },
  },
  (source, value) => {
    // Any member of a police job, on duty or not.
    if (
      !settings.value.jobs.some((job) => online.jobGrade(source, job) !== null)
    )
      return fail("POLICE_ERR_DUTY");
    core.SetMeta(source, "callsign", value === "" ? null : value);
    return { ok: true };
  },
);
