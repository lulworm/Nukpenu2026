import type {
  Centre,
  CentreTurnout,
  FinalCountPayload,
} from "@/lib/types";

export type MonitorCentre = Centre & {
  cluster_label: string;
  turnout: CentreTurnout;
  approval: "approved" | "pending" | "none";
};

export type MonitorResult = {
  centre_id: string;
  payload: FinalCountPayload & { ballots_in_box?: number };
};

export type MonitorAlert = {
  id: string;
  centre: string;
  label: string;
  detail: string;
  tone: "red" | "amber";
};
