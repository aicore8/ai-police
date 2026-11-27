import {
  cache,
  callAction,
  controls,
  gestures,
  Keybind,
  keyHints,
  notify,
  onServerEvent,
  player,
  skillCheck,
  waitForEntity,
} from "@aicore8/lib/client";
import type { SkillDifficulty } from "@aicore8/shared";
import { Locale } from "common";
import { readId } from "@aicore8/lib/shared";
import { EVENTS } from "common/police";

/** Controls a cuffed player cannot use: attack, aim, sprint, jump, cover, weapon wheel, enter / leave vehicle, melee. */
const BLOCKED = [
  24, 25, 21, 22, 44, 37, 23, 75, 140, 141, 142, 143, 257, 263, 264,
];

/**
 * What an officer does to this player, applied on this client: the cuffed animation and blocked controls (a tick only
 * while cuffed), being escorted (attached to the officer's ped), being seated in or taken out of a vehicle.
 */
class Restraints {
  isCuffed = false;
  /** Cuffed with the handcuffs item: the player may try to break free (the server counts the tries). */
  isSoft = false;
  private hold: { stop(): void } | null = null;
  /** An escape try is running (one at a time). */
  breaking = false;

  async setCuffed(on: boolean, soft = false): Promise<void> {
    this.isCuffed = on;
    this.isSoft = on && soft;
    if (this.isSoft)
      keyHints.show("police_break", {
        label: Locale("POLICE_HINT_BREAK"),
        keybind: "police_breakcuffs",
        icon: "handcuffs",
      });
    else keyHints.hide("police_break");
    if (on) controls.disable("cuffed", BLOCKED);
    else controls.enable("cuffed");
    this.hold?.stop();
    this.hold = null;
    const ped = cache.ped;
    if (!on) {
      ClearPedTasks(ped);
      return;
    }
    SetCurrentPedWeapon(ped, GetHashKey("WEAPON_UNARMED"), true);
    // An emote of the emote script (a prop in hand, a dance) would fight the cuffed animation.
    gestures.cancelEmote();
    this.hold = player.holdAnim("mp_arresting", "idle", { flag: 49 });
  }

  async escort(officerNetId: number | null): Promise<void> {
    const ped = cache.ped;
    if (officerNetId === null) return DetachEntity(ped, true, false);
    const officer = await waitForEntity(officerNetId, 3000);
    if (officer)
      AttachEntityToEntity(
        ped,
        officer,
        11816,
        0.45,
        0.45,
        0,
        0,
        0,
        0,
        false,
        false,
        false,
        false,
        2,
        true,
      );
  }

  async seat(vehicleNetId: number | null): Promise<void> {
    const ped = cache.ped;
    if (vehicleNetId === null) {
      if (cache.vehicle !== false) TaskLeaveVehicle(ped, cache.vehicle, 16);
      return;
    }
    const vehicle = await waitForEntity(vehicleNetId, 3000);
    if (!vehicle) return;
    DetachEntity(ped, true, false);
    const seat = [1, 2, 0].find((s) => IsVehicleSeatFree(vehicle, s));
    if (seat !== undefined) TaskWarpPedIntoVehicle(ped, vehicle, seat);
  }
}

export const restraints = new Restraints();

/** One escape try from a soft cuff: the server opens it and picks the difficulty, the skill check runs here. */
async function breakFree(): Promise<void> {
  if (!restraints.isSoft || restraints.breaking) return;
  restraints.breaking = true;
  try {
    const begun = await callAction(EVENTS.breakBegin, [], {
      fallback: "POLICE_ERR_NOT_SOFT",
    });
    if (!begun) return;
    const won = await skillCheck(begun.difficulty as SkillDifficulty);
    const result = await callAction(EVENTS.breakResult, [won], {
      fallback: "POLICE_ERR_NOT_SOFT",
    });
    if (result && result.free !== true)
      notify(Locale("POLICE_BREAK_FAILED"), "error");
  } finally {
    restraints.breaking = false;
  }
}

new Keybind({
  name: "police_breakcuffs",
  description: Locale("KEYBIND_BREAK"),
  defaultKey: "Z",
  onPressed: () => void breakFree(),
});

onServerEvent(
  EVENTS.cuffed,
  { args: ([on, soft]) => [on === true, soft === true] as const },
  (on, soft) => void restraints.setCuffed(on, soft),
);
onServerEvent(
  EVENTS.escort,
  { args: ([id]) => [readId(id)] as const },
  (id) => void restraints.escort(id),
);
onServerEvent(
  EVENTS.seat,
  { args: ([id]) => [readId(id)] as const },
  (id) => void restraints.seat(id),
);
