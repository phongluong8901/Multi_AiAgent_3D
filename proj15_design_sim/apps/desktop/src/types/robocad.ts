export interface PhysicsInfo {
  mass_kg: number;
  volume_cm3?: number;
  surface_area_cm2?: number;
  com_mm: [number, number, number];
  bbox_min_mm?: [number, number, number];
  bbox_max_mm?: [number, number, number];
  dimensions_mm?: [number, number, number];
  mujoco_fullinertia: number[];
}

export interface FaceMetadata {
  face_id: number;
  area_mm2: number;
  center_mm: [number, number, number];
  normal: [number, number, number];
}

export interface CadMeshData {
  vertices: number[] | Float32Array;
  indices: number[] | Uint16Array | Uint32Array;
  face_ranges: [number, number, number][];
  face_metadata?: FaceMetadata[];
}

export interface HoleSpec {
  thread_size: string;
  hole_fit: string;
  nominal_hole_d_mm: number;
  compensation_mm: number;
  final_hole_d_mm: number;
  counterbore_d_mm?: number | null;
  counterbore_depth_mm?: number | null;
  countersink_d_mm?: number | null;
  heat_set_depth_mm?: number | null;
  callout: string;
}

export interface FastenerPlacement {
  id: string;
  kind: "shcs_bolt" | "hex_nut" | "heat_set_insert" | "flat_washer";
  label: string;
  thread_size: string;
  pos_mm: [number, number, number];
  normal: [number, number, number];
  head_d_mm: number;
  head_h_mm: number;
  shank_d_mm: number;
  shank_len_mm: number;
  color: string;
}

export interface FastenerBomItem {
  standard: string;
  qty: number;
  unit_mass_g: number;
  total_mass_g: number;
}

export interface FastenersBundle {
  placements: FastenerPlacement[];
  bom: FastenerBomItem[];
  total_fastener_mass_g: number;
}

export interface DfmCheck {
  rule: string;
  status: "PASS" | "WARN" | "FAIL";
  detail: string;
}

export interface DfmReport {
  overall: "PASS" | "WARN" | "FAIL";
  process: string;
  process_name: string;
  checks: DfmCheck[];
}

export interface Drawing2DProfile {
  bbox_mm: {
    min_x: number;
    max_x: number;
    min_y: number;
    max_y: number;
    width: number;
    height: number;
  };
  kerf_mm: number;
  outer_loops: [number, number][][];
  inner_loops: [number, number][][];
  holes: Array<{ x: number; y: number; radius: number; diameter: number }>;
}

export interface DrilledHoleInfo {
  pos_mm: [number, number, number];
  normal: [number, number, number];
  diameter_mm: number;
  thickness_mm: number;
  thread_size: string;
  hole_fit: string;
}

export interface LibraryAccessoryItem {
  id: string;
  name: string;
  category: "bolt" | "nut_washer" | "insert_standoff" | "bearing_motion" | "custom";
  shape:
    | "shcs_bolt"
    | "bhcs_bolt"
    | "fhcs_bolt"
    | "hex_nut"
    | "flat_washer"
    | "t_nut"
    | "heat_set_insert"
    | "hex_standoff"
    | "bearing"
    | "coupler"
    | "pulley";
  standard: string;
  thread_size: string;
  nominal_d_mm: number;
  length_mm: number;
  head_d_mm: number;
  head_h_mm: number;
  hole_clearance_mm: number;
  hole_tap_mm?: number | null;
  hole_counterbore_d_mm?: number | null;
  hole_counterbore_depth_mm?: number | null;
  mass_g: number;
  unit_price_usd: number;
  color: string;
  notes: string;
}

export interface PlacedAccessoryInstance {
  uid: string;
  item_id: string;
  name: string;
  shape: LibraryAccessoryItem["shape"];
  pos_mm: [number, number, number];
  rot_deg: [number, number, number];
  nominal_d_mm: number;
  length_mm: number;
  head_d_mm: number;
  head_h_mm: number;
  mass_g: number;
  unit_price_usd: number;
  color: string;
}

export interface SavedProjectSummary {
  id: string;
  name: string;
  drawing_code: string;
  kind: "project" | "single_part";
  part_count: number;
  assembly_count: number;
  unit: string;
  saved_at: string;
}

export interface CadPartDocument {
  id: string;
  name: string;
  color: string;
  sketches: CadSketch[];
  activeSketchId: string;
  features: CadFeature[];
  placedAccessories: PlacedAccessoryInstance[];
  materialId: string;
  process: "3d_print_fdm" | "laser_cut" | "cnc_2d" | "cnc_3axis";
  infill: number;
  orientation: string;
  applyTolerance: boolean;
  kerfMm: number;
  nozzleMm: number;
  toolDiameterMm: number;
  // Latest built OpenCascade result (or authentic imported STL mesh) for this part
  cadResponse?: CadResponse | null;
  importedMeshKey?: string;
  useImportedMesh?: boolean;
  originalStlResponse?: CadResponse | null;
}

export interface AssemblyWireRoute {
  uid: string;
  name: string;
  wire_type: "power_pos" | "power_gnd" | "servo_bus" | "signal_i2c" | "camera_csi";
  from_uid: string;
  to_uid: string;
  color: string;
  diameter_mm: number;
  slack_mm: number;
}

export interface AssemblySceneItem {
  uid: string;
  source: "custom_part" | "hardware" | "accessory";
  ref_id: string;
  mesh_key?: string;
  body_name?: string;
  name: string;
  category: string;
  pos_mm: [number, number, number];
  rot_deg: [number, number, number];
  dimensions_mm: { length: number; width: number; height: number };
  mass_g: number;
  heat_w: number;
  unit_price_usd: number;
  color: string;
  meshData?: CadMeshData | null;
  locked?: boolean;
  hidden?: boolean;
  transparent?: boolean;
}

export interface CadResponse extends CadMeshData {
  empty?: boolean;
  physics: PhysicsInfo | null;
  material_id?: string;
  wizard_type?: string;
  orientation?: string;
  process?: string;
  applied_tolerance_mm?: number;
  hole_spec?: HoleSpec | null;
  drilled_holes?: DrilledHoleInfo[];
  fasteners?: FastenersBundle;
  dfm_report?: DfmReport | null;
  drawing_2d?: Drawing2DProfile | null;
  feature_log?: Array<{
    id: string;
    type: string;
    status: "OK" | "WARN" | "ERROR" | "SUPPRESSED";
    message: string;
  }>;
  cache?: {
    hit: boolean;
    key: string;
    hits?: number;
    misses?: number;
    hit_rate?: number;
  };
}

export type SketchEntityType =
  | "rect"
  | "circle"
  | "regular_polygon"
  | "slot"
  | "polygon"
  | "iso_hole";
export type SketchEntityOp = "add" | "cut";

export interface SketchEntity {
  id: string;
  type: SketchEntityType;
  op: SketchEntityOp;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  corner_radius?: number;
  radius?: number;
  sides?: number;
  length?: number;
  rotation_deg?: number;
  points?: [number, number][];
  thread_size?: string;
  hole_fit?: string;
}

export interface CadSketch {
  id: string;
  name: string;
  entities: SketchEntity[];
}

export type CadFeatureType =
  | "extrude_boss"
  | "revolve_boss"
  | "extrude_cut"
  | "hole_wizard"
  | "fillet"
  | "chamfer"
  | "shell"
  | "mirror";

export interface CadFeature {
  id: string;
  name: string;
  type: CadFeatureType;
  suppressed?: boolean;
  sketch_id?: string;
  height_mm?: number;
  z_offset_mm?: number;
  symmetric?: boolean;
  apply_sketch_cuts?: boolean;
  angle_deg?: number;
  revolve_axis?: "Z" | "X";
  through_all?: boolean;
  depth_mm?: number;
  thread_size?: string;
  hole_fit?: string;
  face?: "top" | "front" | "right";
  points?: [number, number][];
  radius_mm?: number;
  distance_mm?: number;
  edges?: "vertical" | "top" | "bottom" | "all";
  wall_thickness_mm?: number;
  opening?: "top" | "bottom" | "front" | "right";
  plane?: "XY" | "XZ" | "YZ";
}

export interface MaterialProfile {
  category: string;
  processes?: string[];
  density_g_cm3: number;
  E_xy_mpa: number;
  E_z_mpa: number;
  yield_xy_mpa: number;
  yield_z_mpa: number;
  fatigue_limit_mpa: number;
  tg_celsius: number;
  thermal_conductivity_w_mk?: number;
  friction_sliding: number;
  tolerance_hole_mm: number;
  kerf_mm?: number;
  calibration_mass_factor: number;
  cost_per_kg_usd?: number;
}

export interface CadStandardsResponse {
  iso_metric_fasteners: Record<string, Record<string, number>>;
  manufacturing_processes: Record<
    string,
    {
      name: string;
      supported_categories: string[];
      default_tolerance_mm: number;
      default_kerf_mm: number;
      default_tool_d_mm?: number;
      min_wall_mm: number;
      preferred_exports: string[];
    }
  >;
  hole_fits: Array<{ id: string; label: string }>;
}

export interface HardwarePartManifest {
  id: string;
  name: string;
  category: string;
  source_type?: "datasheet_parametric" | "imported_cad";
  datasheet_source?: string;
  step_file?: string;
  step_exists?: boolean;
  unit_price_usd?: number;
  dimensions_mm: { length: number; width: number; height: number };
  physics: { mass_kg: number; com_mm: [number, number, number] };
  electrical_thermal?: { heat_dissipation_w?: number };
  mate_connectors?: Array<{
    name: string;
    pos_mm: [number, number, number];
    normal?: [number, number, number];
    screw?: string;
    joint_type?: string;
  }>;
}

export interface AssemblyPart {
  id: string;
  name: string;
  hardware_id?: string;
  role: string;
  color?: string;
  pos_mm: [number, number, number];
  dimensions_mm: { length: number; width: number; height: number };
  mass_kg: number;
  world_com_mm?: [number, number, number];
  ground_contact?: boolean;
}

export interface AssemblyAnalysis {
  name: string;
  robot_type: string;
  total_mass_kg: number;
  total_mass_g: number;
  total_com_mm: [number, number, number];
  com_ground_projection_mm: [number, number, number];
  support_polygon_mm: [number, number][];
  static_stability: { is_stable: boolean; margin_mm: number };
  total_heat_dissipation_w: number;
  interference_count: number;
  interferences: Array<{
    part_a: string;
    part_b: string;
    overlap_mm: [number, number, number];
    overlap_volume_mm3: number;
  }>;
  parts: AssemblyPart[];
  mates: Array<{
    id: string;
    parent: string;
    child: string;
    joint_type: string;
    axis?: [number, number, number];
    limit_min_deg?: number;
    limit_max_deg?: number;
  }>;
}

export interface RobotTemplate {
  id: string;
  name: string;
  robot_type: string;
  default_controller: string;
  description: string;
  parts: AssemblyPart[];
  mates: AssemblyAnalysis["mates"];
}

export interface SimulationResult {
  solver_backend: string;
  controller: string;
  duration_s: number;
  drop_height_m: number;
  displacement_m: number;
  peak_shock_force_n: number;
  battery: {
    battery_id: string;
    nominal_voltage_v: number;
    min_voltage_v: number;
    voltage_sag_v: number;
    cutoff_voltage_v: number;
    brownout_risk: boolean;
    avg_current_a: number;
    peak_current_a: number;
    avg_power_w: number;
    peak_power_w: number;
    estimated_runtime_min: number;
  };
  actuators: Array<{
    joint_name: string;
    hardware_name: string;
    peak_torque_nm: number;
    rms_torque_nm: number;
    rated_stall_nm: number;
    utilization_pct: number;
    peak_rpm: number;
    status: string;
  }>;
  bom: {
    items: Array<{
      id: string;
      name: string;
      category: string;
      qty: number;
      unit_mass_g: number;
      unit_price_usd: number;
      subtotal_usd: number;
    }>;
    total_estimated_usd: number;
  };
  time_series: Array<{
    t_s: number;
    voltage_v: number;
    current_a: number;
    power_w: number;
    peak_torque_nm: number;
    chassis_z_mm: number;
  }>;
  mjcf_xml: string;
}

export interface FeaResult {
  solver_backend: string;
  material_id: string;
  target_face_id: number | null;
  loads: {
    gravity_n: number;
    joint_force_n: number;
    shock_force_n: number;
    pressure_force_n: number;
    total_equivalent_force_n: number;
  };
  structural: {
    peak_von_mises_mpa: number;
    effective_yield_mpa: number;
    safety_factor: number;
    max_deflection_mm: number;
    status: string;
  };
  orientation_advisor: {
    selected: string;
    recommended: string;
    evaluations: Array<{
      orientation: string;
      effective_yield_mpa: number;
      safety_factor: number;
      max_deflection_mm: number;
      delamination_risk: string;
      note: string;
    }>;
  };
  fatigue: {
    fatigue_limit_mpa: number;
    target_cycles: number;
    estimated_cycles: number;
    status: string;
  };
  thermal: {
    heat_load_w: number;
    ambient_temp_c: number;
    max_temp_c: number;
    min_temp_c: number;
    tg_celsius: number;
    tg_margin_c: number;
    status: string;
  };
  heatmaps: {
    stress_mpa: number[];
    temperature_c: number[];
  };
  calculix_deck_preview: string;
}

export interface SlicerResult {
  backend: string;
  filament_mass_g: number;
  filament_mass_kg: number;
  filament_length_m: number;
  estimated_print_time_min: number;
  estimated_cost_usd: number;
  layer_count: number;
}

export interface DesignSnapshot {
  id: string;
  label: string;
  created_at: string;
  material_id: string;
  wizard_type: string;
  mass_g: number;
  safety_factor: number;
  peak_torque_nm: number;
  max_temp_c: number;
  print_time_min: number;
  estimated_cost_usd: number;
}

export interface SnapshotComparison {
  snapshot_a: DesignSnapshot;
  snapshot_b: DesignSnapshot;
  comparison: Array<{
    metric: string;
    key: string;
    a: number;
    b: number;
    delta: number;
    delta_pct: number;
    winner: string;
  }>;
}
