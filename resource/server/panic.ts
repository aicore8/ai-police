import {
  coordsOf,
  dispatch,
  KeyedCooldowns,
  onClientCallback,
  online,
} from "@aicore8/lib/server";
import { fail } from "@aicore8/lib/shared";
import { Locale } from "common";
import { EVENTS } from "common/police";
import { callsignOf } from "./callsign";
import { onDutyOfficer, settings } from "./content";

/**
 * Panic (10-99, urgent) and backup (10-78) calls from an on-duty officer to every police job, at the officer's
 * position read on the server, with the officer's name. One of each per officer every 30 s (by character, so a
 * reconnect keeps it). Idea from kora_police's `server/dispatch.lua` (GPL-3.0).
 */
const COOLDOWN_MS = 30_000;
const panicCooldown = new KeyedCooldowns<number>();
const backupCooldown = new KeyedCooldowns<number>();

function call(source: number, urgent: boolean) {
  if (!onDutyOfficer(source)) return fail("POLICE_ERR_DUTY");
  const charId = online.charId(source);
  if (charId === null || charId === undefined) return fail("POLICE_ERR_DUTY");
  const cooldowns = urgent ? panicCooldown : backupCooldown;
  if (!cooldowns.take(charId, COOLDOWN_MS)) return fail("POLICE_ERR_CALL_WAIT");
  const callsign = callsignOf(source);
  const name = callsign
    ? `[${callsign}] ${online.name(source)}`
    : online.name(source);
  dispatch.alert({
    code: urgent ? "10-99" : "10-78",
    title: Locale(urgent ? "POLICE_ALERT_PANIC" : "POLICE_ALERT_BACKUP"),
    message: name,
    coords: coordsOf(source),
    jobs: settings.value.jobs,
    icon: urgent ? "triangle-exclamation" : "people-group",
    blip: { sprite: urgent ? 526 : 56, color: urgent ? 1 : 3 },
    priority: urgent ? "high" : "normal",
  });
  return { ok: true };
}

onClientCallback(EVENTS.panic, (source) => call(source, true));
onClientCallback(EVENTS.backup, (source) => call(source, false));
