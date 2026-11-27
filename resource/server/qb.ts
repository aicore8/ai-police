import { nearestVehicleTo, onClientEvent } from "@aicore8/lib/server";
import { readId, readInt } from "@aicore8/lib/shared";
import type { Action } from "common/police";
import { act } from "./actions/act";

/**
 * qb-policejob server events (its client menus and scripts written for it) mapped onto the same officer actions,
 * with the same checks (on duty, 3 m, cuffed first). Event list from Kora's kora_police compat (GPL-3.0).
 */
const simple: Record<string, Action> = {
  "police:server:CuffPlayer": "cuff",
  "police:server:EscortPlayer": "escort",
  "police:server:SetPlayerOutVehicle": "unseat",
  "police:server:SearchPlayer": "search",
  "police:server:SeizeCash": "seize",
};
for (const [name, action] of Object.entries(simple))
  onClientEvent(
    name,
    { args: ([t]) => (readId(t) === null ? null : [t as number]), lock: true },
    (source, target) => void act(source, action, target, null),
  );

// qb-policejob names no vehicle: the one nearest the officer within 8 m.
onClientEvent(
  "police:server:PutPlayerInVehicle",
  { args: ([t]) => (readId(t) === null ? null : [t as number]), lock: true },
  (source, target) => {
    const vehicle = nearestVehicleTo(source, 8);
    if (vehicle)
      void act(source, "seat", target, NetworkGetNetworkIdFromEntity(vehicle));
  },
);

const withNumber = (raw: unknown[]) => {
  const target = readId(raw[0]);
  const value = readInt(raw[1], 1, 10_000_000);
  return target === null || value === null ? null : ([target, value] as const);
};
onClientEvent(
  "police:server:JailPlayer",
  { args: withNumber, lock: true },
  (source, target, minutes) => void act(source, "jail", target, minutes),
);
onClientEvent(
  "police:server:BillPlayer",
  { args: withNumber, lock: true },
  (source, target, amount) => void act(source, "fine", target, amount),
);
