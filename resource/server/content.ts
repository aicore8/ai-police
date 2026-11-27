import { AdminPanel, online, resourceExport } from "@aicore8/lib/server";
import { readSettings, readStation } from "common/police";
import { policeSchema } from "./schema";
import { readSightings } from "./sightings/settings";

export const core = resourceExport("ai-core");
const panel = new AdminPanel(policeSchema);
/** Panel content, kept current by the panel. */
export const settings = panel.view("settings", readSettings);
export const stations = panel.records("stations", readStation);
export const sightings = panel.view("sightings", readSightings);
export const onDutyOfficer = (source: number): boolean =>
  online.onDutyIn(source, settings.value.jobs);

/**
 * Police jobs go on duty only at a station while there is one: ai-core's duty menu and qb's `QBCore:ToggleDuty` can
 * only take them off. Without stations the claim is dropped so officers can still go on duty.
 */
const claimDuty = () =>
  core.SetDutyStationJobs(stations.size > 0 ? settings.value.jobs : []);
claimDuty();
panel.onChange("settings", claimDuty);
panel.onChange("stations", claimDuty);
