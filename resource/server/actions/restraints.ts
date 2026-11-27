import { PlayerMap, PlayerState, stateBoolean } from "@aicore8/lib/server";
import { PLAYER_BAGS } from "@aicore8/shared";
import { EVENTS } from "common/police";

/**
 * A cuff: `soft` = put on with the handcuffs item by anyone (the cuffed player may try to break it, the one who put it
 * on may take it off); `attempts` / `cooldownUntil` / `breakingSince` track the escape tries (kora_police, GPL-3.0).
 */
export interface Cuff {
  soft: boolean;
  cuffer: number | null;
  attempts: number;
  cooldownUntil: number;
  breakingSince: number | null;
}

/** Who is cuffed and who escorts whom (server truth; clients only play it). */
export const cuffed = new PlayerMap<Cuff>({
  // A dropped target frees the officer escorting it (escorted players are always cuffed).
  onDrop: (source) => {
    for (const [officer, target] of escorting)
      if (target === source) escorting.delete(officer);
  },
});
export const cuffedState = new PlayerState(PLAYER_BAGS.cuffed, stateBoolean);
export const deadState = new PlayerState(PLAYER_BAGS.dead, stateBoolean);
/** officer -> escorted player; a dropped officer lets go of the target. */
export const escorting = new PlayerMap<number>({
  onDrop: (_officer, target) => emitNet(EVENTS.escort, target, null),
});

/**
 * Cuffs or frees a player. An officer's cuff (`soft` false) hardens a soft one; a soft cuff never softens a hard one.
 * Freeing also lets go of an officer escorting them.
 */
export function setCuffed(
  target: number,
  on: boolean,
  soft = false,
  cuffer: number | null = null,
): void {
  if (on) {
    const before = cuffed.get(target);
    const keepSoft = before ? before.soft && soft : soft;
    cuffed.set(target, {
      soft: keepSoft,
      cuffer: keepSoft ? (before?.cuffer ?? cuffer) : null,
      attempts: before?.attempts ?? 0,
      cooldownUntil: before?.cooldownUntil ?? 0,
      breakingSince: null,
    });
  } else {
    cuffed.delete(target);
    for (const [officer, escorted] of escorting)
      if (escorted === target) {
        escorting.delete(officer);
        emitNet(EVENTS.escort, target, null);
      }
  }
  cuffedState.set(target, on);
  emitNet(EVENTS.cuffed, target, on, cuffed.get(target)?.soft === true);
}
