export type View = "front" | "back" | "left" | "right" | "three_quarter" | "top" | "other";
export const VIEWS: { value: View; label: string }[] = [
  { value: "front", label: "Front" }, { value: "back", label: "Back" },
  { value: "left", label: "Left" }, { value: "right", label: "Right" },
  { value: "three_quarter", label: "Three-quarter" }, { value: "top", label: "Top" },
  { value: "other", label: "Other" },
];
export interface ImageInfo {
  id: string; filename: string; stored: string; view: View; width: number; height: number;
  size_bytes: number; sha256: string;
  analysis: { dominant_colors?: { hex: string; share: number }[]; warnings?: string[] };
}
export interface GenSettings {
  provider: "meshy" | "hf_space"; quality_profile: "high" | "balanced" | "realtime"; enable_pbr: boolean;
  texture_resolution: "2k" | "4k" | "8k"; geometry_resolution: "standard" | "2k";
  target_formats: ("glb" | "obj" | "fbx" | "usdz")[];
}
export type TaskStatus = "pending" | "running" | "succeeded" | "failed" | "canceled" | "simulated";
export interface Task {
  id: string; provider: string; status: TaskStatus; progress: number; error: string | null;
  consumed_credits: number | null; simulated: boolean; created_at: number; finished_at: number | null;
  settings: GenSettings; models: Record<string, string>; textures: Record<string, string>[]; thumbnail: string | null;
}
export interface Project { id: string; name: string; created_at: number; images: ImageInfo[]; settings: GenSettings; tasks: Task[] }
export interface Health { provider: string | null; simulation: boolean; ready: boolean; message: string | null; limits: { max_images: number; max_upload_mb: number } }
export const DEFAULT_SETTINGS: GenSettings = {
  provider: "meshy", quality_profile: "balanced", enable_pbr: true, texture_resolution: "2k",
  geometry_resolution: "standard", target_formats: ["glb"],
};
