import {
  coordsOf,
  hands,
  inventory,
  isNear,
  notify,
  onClientCallback,
  online,
  playersNear,
} from "@aicore8/lib/server";
import { fail } from "@aicore8/lib/shared";
import { Locale } from "common";
import { EVENTS } from "common/police";
import { cuffed, setCuffed } from "./actions/restraints";

/**
 * The handcuffs item (anyone may use it) and escaping a soft cuff, from kora_police's cuff.lua (GPL-3.0). The item
 * takes the one free player within reach (the use carries no target), or frees the one its user cuffed. A soft-cuffed
 * player gets three escape tries, each a skill check on their client; the server keeps the count, the cooldown and a
 * minimum time per try, so a cheat that skips the check still has only those tries.
 */
const ITEM = "handcuffs";
const REACH = 2.5;
const TRIES = 3;
const COOLDOWN_MS = 60_000;
/** A skill check takes at least this long: a faster "won" is a skipped one. */
const MIN_TRY_MS = 1500;
const DIFFICULTY = ["medium", "hard", "medium"] as const;

const onFoot = (source: number) =>
  GetVehiclePedIsIn(GetPlayerPed(String(source)), false) === 0;

inventory.registerUsableItem(ITEM, (source: number) => {
  if (!hands.free(source) || !onFoot(source))
    return notify(source, Locale("POLICE_ERR_HANDS"), "error");
  const near = playersNear(source, REACH).filter(
    (p) =>
      p !== source &&
      online.character(p) &&
      onFoot(p) &&
      isNear(source, coordsOf(p), REACH),
  );
  const free = near.filter((p) => !cuffed.has(p));
  if (free.length > 1)
    return notify(source, Locale("POLICE_ERR_TOO_MANY"), "error");
  if (free.length === 1) {
    const [target] = free as [number];
    setCuffed(target, true, true, source);
    notify(target, Locale("POLICE_CUFFED_SOFT"), "info");
    return;
  }
  // Nobody free in reach: the item takes off a soft cuff its user put on.
  const mine = near.find((p) => {
    const c = cuffed.get(p);
    return c?.soft === true && c.cuffer === source;
  });
  if (mine === undefined)
    return notify(source, Locale("POLICE_ERR_NOBODY"), "error");
  setCuffed(mine, false);
});

onClientCallback(EVENTS.breakBegin, (source) => {
  const c = cuffed.get(source);
  if (!c?.soft) return fail("POLICE_ERR_NOT_SOFT");
  if (c.attempts >= TRIES) return fail("POLICE_ERR_NO_TRIES");
  if (GetGameTimer() < c.cooldownUntil) return fail("POLICE_ERR_BREAK_WAIT");
  if (c.breakingSince !== null) return fail("POLICE_ERR_BREAK_WAIT");
  c.breakingSince = GetGameTimer();
  return { ok: true, difficulty: DIFFICULTY[c.attempts] ?? "medium" };
});

onClientCallback(
  EVENTS.breakResult,
  { args: ([won]) => [won === true] as const, lock: true },
  (source, won) => {
    const c = cuffed.get(source);
    if (!c?.soft || c.breakingSince === null)
      return fail("POLICE_ERR_NOT_SOFT");
    const fair = GetGameTimer() - c.breakingSince >= MIN_TRY_MS;
    c.breakingSince = null;
    c.attempts++;
    if (won && fair) {
      setCuffed(source, false);
      return { ok: true, free: true };
    }
    c.cooldownUntil = GetGameTimer() + COOLDOWN_MS;
    return { ok: true, free: false };
  },
);
