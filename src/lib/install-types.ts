/** Install step — matches the Rust InstallStep enum. */
export type InstallStep =
  | "CheckAdb"
  | "CheckCompatibility"
  | "CheckTermux"
  | "DownloadTermux"
  | "InstallTermux"
  | "SetupProot"
  | "InstallNode"
  | "InstallOpenClaw"
  | "RunOnboarding"
  | "Done";

/** Install progress event — matches the Rust InstallProgress struct. */
export interface InstallProgress {
  serial: string;
  step: InstallStep;
  label: string;
  percent: number;
  log: string;
  done: boolean;
  error: string | null;
}
