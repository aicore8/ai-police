import {
  every,
  PlayerState,
  requestModel,
  stateBoolean,
} from "@aicore8/lib/client";
import { PLAYER_BAGS } from "@aicore8/shared";

/**
 * Handcuffs on the wrists of every cuffed player this client sees, itself included (kora_police client/cuff_prop.lua,
 * GPL-3.0). Each client makes its own local copy from the replicated `cuffed` player bag: a networked object made by
 * a client is refused under entity lockdown, and a local one cannot be left behind by a crash or a disconnect. A check
 * runs once a second only while someone is cuffed: players coming into view, or respawned (a new ped), get theirs.
 */
const MODEL = "p_cs_cuffs_02_s";
/** PH_L_Hand: the left wrist. */
const BONE = 60309;

const cuffedState = new PlayerState(PLAYER_BAGS.cuffed, stateBoolean);
const cuffed = new Set<number>();
const props = new Map<number, { prop: number; ped: number }>();

function remove(serverId: number): void {
  const entry = props.get(serverId);
  if (!entry) return;
  props.delete(serverId);
  if (DoesEntityExist(entry.prop)) DeleteObject(entry.prop);
}

async function attach(serverId: number, ped: number): Promise<void> {
  if (!(await requestModel(MODEL))) return;
  // Freed, gone or attached while the model loaded.
  if (!cuffed.has(serverId) || props.get(serverId)?.ped === ped) return;
  remove(serverId);
  const [x = 0, y = 0, z = 0] = GetEntityCoords(ped, false);
  const prop = CreateObject(GetHashKey(MODEL), x, y, z, false, false, false);
  SetEntityCollision(prop, false, false);
  AttachEntityToEntity(
    prop,
    ped,
    GetPedBoneIndex(ped, BONE),
    -0.055,
    0.06,
    0.04,
    265.0,
    155.0,
    80.0,
    true,
    false,
    false,
    false,
    0,
    true,
  );
  SetModelAsNoLongerNeeded(GetHashKey(MODEL));
  props.set(serverId, { prop, ped });
}

function check(): void {
  for (const serverId of cuffed) {
    const player = GetPlayerFromServerId(serverId);
    const ped = player === -1 ? 0 : GetPlayerPed(player);
    if (!ped || !DoesEntityExist(ped)) {
      remove(serverId);
      continue;
    }
    const entry = props.get(serverId);
    if (!entry || entry.ped !== ped || !DoesEntityExist(entry.prop))
      void attach(serverId, ped);
  }
}

const job = every(1000, check, { active: false, name: "cuff props" });

function set(serverId: number, on: boolean): void {
  if (on) cuffed.add(serverId);
  else {
    cuffed.delete(serverId);
    remove(serverId);
  }
  job.set(cuffed.size > 0);
  if (on) check();
}

cuffedState.onChange((serverId, on) => set(serverId, on === true));
// Players already cuffed when this resource starts.
for (const player of GetActivePlayers()) {
  const serverId = GetPlayerServerId(player);
  if (cuffedState.get(serverId) === true) set(serverId, true);
}

on("onResourceStop", (resource: string) => {
  if (resource !== GetCurrentResourceName()) return;
  for (const serverId of props.keys()) remove(serverId);
});
