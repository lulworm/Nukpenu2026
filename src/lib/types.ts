export type AppRole =
  | "admin"
  | "coordinator"
  | "cluster_agent"
  | "polling_agent"
  | "backup_agent"
  | "monitor"
  | "observer";

export type CentreStatus =
  | "not_open"
  | "voting"
  | "closed"
  | "count_submitted"
  | "approved"
  | "discrepancy";

export type SubmissionKind = "opening" | "turnout_snapshot" | "final_count";

export type SubmissionStatus =
  | "draft"
  | "submitted"
  | "returned"
  | "approved"
  | "locked";

export type BookletSize = "100" | "50" | "25";

export type TurnoutKind =
  | "male"
  | "female"
  | "spoilt"
  | "undo_male"
  | "undo_female"
  | "undo_spoilt";

export type IncidentCategory =
  | "late_opening"
  | "missing_materials"
  | "agent_absent"
  | "violence_intimidation"
  | "over_vote_suspicion"
  | "ballot_shortage"
  | "device_failure"
  | "other";

export type IncidentSeverity = "low" | "medium" | "high" | "critical";

export type IncidentStatus =
  | "open"
  | "acknowledged"
  | "escalated"
  | "resolved";

export type Election = {
  id: string;
  name: string;
  subtitle: string | null;
  description: string | null;
  is_locked: boolean;
  locked_at: string | null;
  locked_by: string | null;
  created_at: string;
};

export type CentreDuty = "main" | "backup";

export type Profile = {
  id: string;
  agent_code: string;
  full_name: string;
  role: AppRole;
  cluster_id: string | null;
  centre_id: string | null;
  /** Main or backup seat at the assigned centre. Null treated as main. */
  centre_duty?: CentreDuty | null;
  phone?: string | null;
  must_change_password: boolean;
  is_active: boolean;
  last_heartbeat_at: string | null;
  active_session_id?: string | null;
  created_at: string;
  updated_at: string;
};

export type Cluster = {
  id: string;
  election_id: string;
  number: number;
  label: string;
};

export type Centre = {
  id: string;
  election_id: string;
  cluster_id: string;
  code: string;
  name: string;
  region: string;
  sheet_label: string;
  constituencies: string[];
  constituency_count: number;
  delegate_count: number;
  spare_ballot_target: number;
  booklets_100: number;
  booklets_50: number;
  booklets_25: number;
  ballots_to_centre: number;
  status: CentreStatus;
  voting_started_at: string | null;
  voting_ended_at: string | null;
  /** When true, the backup agent may operate the centre. */
  main_on_break?: boolean;
};

export type CentreTurnout = {
  centre_id: string;
  male_count: number;
  female_count: number;
  spoilt_count: number;
  voted_count: number;
  last_event_at: string | null;
};

/** Contested election position (DB table remains ec_offices). */
export type Office = {
  id: string;
  election_id: string;
  name: string;
  sort_order: number;
};

export type Candidate = {
  id: string;
  office_id: string;
  full_name: string;
  sort_order: number;
  /** True when this is our slate candidate for the position. */
  is_ours: boolean;
  region: string | null;
  constituency: string | null;
  previous_position: string | null;
  previous_position_from_year: number | null;
  previous_position_to_year: number | null;
  photo_path: string | null;
  bio: string | null;
  created_at?: string;
  updated_at?: string;
};

export type Booklet = {
  id: string;
  centre_id: string;
  size: BookletSize;
  serial_number: string;
  confirmed_at: string | null;
  confirmed_by: string | null;
};

export type Submission = {
  id: string;
  centre_id: string;
  kind: SubmissionKind;
  status: SubmissionStatus;
  payload: Record<string, unknown>;
  submitted_by: string | null;
  submitted_at: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  return_note: string | null;
};

export type Incident = {
  id: string;
  centre_id: string;
  reported_by: string;
  category: IncidentCategory;
  severity: IncidentSeverity;
  status: IncidentStatus;
  description: string;
  photo_path: string | null;
  created_at: string;
};

export type FinalCountPayload = {
  unused_ballots: number;
  rejected_by_office: Record<string, number>;
  votes: Record<string, number>;
  notes?: string;
};

export const ROLE_HOME: Record<AppRole, string> = {
  admin: "/admin",
  coordinator: "/coordinator",
  // Legacy role — workspace removed; accounts keep personal settings only.
  cluster_agent: "/account",
  polling_agent: "/agent",
  backup_agent: "/agent",
  monitor: "/monitor",
  observer: "/monitor",
};

export const INCIDENT_CATEGORY_LABELS: Record<IncidentCategory, string> = {
  late_opening: "Late opening",
  missing_materials: "Missing materials",
  agent_absent: "Agent absent",
  violence_intimidation: "Violence / intimidation",
  over_vote_suspicion: "Over-vote suspicion",
  ballot_shortage: "Ballot shortage",
  device_failure: "Device failure",
  other: "Other",
};
