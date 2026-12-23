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
  is_planar?: boolean;
  center_mm: [number, number, number];
  normal: [number, number, number];
  cad_center_mm?: [number, number, number];
  cad_normal?: [number, number, number];
}

export interface EdgeMetadata {
  edge_id: number;
  length_mm: number;
  geom_type: string;
  points: [number, number, number][];
}

export interface CadMeshData {
  vertices: number[] | Float32Array;
  indices: number[] | Uint16Array | Uint32Array;
  face_ranges: [number, number, number][];
  face_metadata?: FaceMetadata[];
  edge_metadata?: EdgeMetadata[];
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
  folder?: string;
  part_count: number;
  assembly_count: number;
  unit: string;
  saved_at: string;
}

export interface StlHoleCallout {
  id: string;
  view_id: "top_xy" | "front_xz" | "side_yz";
  view_label: string;
  u_mm: number;
  v_mm: number;
  diameter_mm: number;
  edge_u_mm: number;
  edge_v_mm: number;
  note: string;
}

export interface StlHolePitch {
  from_id: string;
  to_id: string;
  p1: [number, number];
  p2: [number, number];
  dist_mm: number;
  du_mm: number;
  dv_mm: number;
}

export interface StlSectionMetrics {
  offset_mm: number;
  min_wall_mm: number | null;
  nominal_wall_mm: number | null;
  cut_span_u: number;
  cut_span_v: number;
  segment_count: number;
}

export interface StlHoleGroup {
  diameter_mm: number;
  count: number;
  ids: string[];
  note: string;
}

export interface StlOrthoViewData {
  id: "top_xy" | "front_xz" | "side_yz";
  label: string;
  section_label: string;
  axes: [string, string];
  span_mm: [number, number];
  thickness_mm: number;
  outer: [number, number][];
  visible_edges?: [number, number, number, number][];
  hidden_edges?: [number, number, number, number][];
  step_dims?: { u_steps: number[]; v_steps: number[] };
  holes: Array<
    | { type: "circle"; x: number; y: number; radius: number }
    | { type: "polygon"; points: [number, number][] }
  >;
  hole_callouts?: StlHoleCallout[];
  hole_groups?: StlHoleGroup[];
  hole_pitches?: StlHolePitch[];
  section_segments: [number, number, number, number][];
  section_metrics?: StlSectionMetrics;
}

export interface StlIso3DData {
  label: string;
  span_mm: [number, number];
  visible_edges: [number, number, number, number][];
  hidden_edges: [number, number, number, number][];
}

export interface StlOrthoViewsBundle {
  dims_mm: [number, number, number];
  primary_view: "top_xy" | "front_xz" | "side_yz";
  hole_table?: StlHoleCallout[];
  iso_3d?: StlIso3DData;
  manufacturing?: {
    tolerance_class: string;
    tolerance_mm: number;
    min_wall_mm: number | null;
    nominal_wall_mm: number | null;
    hole_count: number;
    pitch_count: number;
  };
  views: {
    top_xy: StlOrthoViewData;
    front_xz: StlOrthoViewData;
    side_yz: StlOrthoViewData;
  };
}

export interface ImportedTemplateCatalogItem {
  id: string;
  slug: string;
  name: string;
  subtitle: string;
  badge: string;
  origin: "builtin" | "imported";
  folder: string;
  entry_xml: string;
  default_pose: string;
  available_poses: string[];
  source_url?: string;
  license?: string;
  description: string;
  stats?: { cadParts?: number; assemblyItems?: number; wires?: number };
}

export interface CadParameter {
  name: string;
  expr: string;
  value_mm: number;
  unit?: string;
  note?: string;
}

export interface CadPartDocument {
  id: string;
  name: string;
  color: string;
  parameters?: CadParameter[];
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
  mjcfSourceTemplateId?: string;
  importedMeshKey?: string;
  useImportedMesh?: boolean;
  originalStlResponse?: CadResponse | null;
  stlOrthoViews?: StlOrthoViewsBundle | null;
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

export interface AssemblyMateConstraint {
  id: string;
  parentUid: string;
  childUid: string;
  kind: "rigid" | "revolute" | "coincident" | "concentric" | "distance";
  axis: "X" | "Y" | "Z";
  angleDeg: number;
  minDeg: number;
  maxDeg: number;
  baseRotDeg: [number, number, number];
  distanceMm?: number;
  offsetMm?: number;
}

export interface AssemblySceneItem {
  uid: string;
  source: "custom_part" | "hardware" | "accessory";
  ref_id: string;
  mjcfSourceTemplateId?: string;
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

export interface SolidBodyMeta {
  name: string;
  volume_cm3: number;
  bbox_min_mm: [number, number, number];
  bbox_max_mm: [number, number, number];
}

export interface SketchTopologySegment {
  id: string;
  points: [number, number][];
  midpoint: [number, number];
  length_mm: number;
  geom_type: string;
}

export interface SketchTopologyRegion {
  id: string;
  area_mm2: number;
  centroid: [number, number];
  outer_points: [number, number][];
  hole_points: [number, number][][];
}

export interface SketchTopologyData {
  ok: boolean;
  intersections: [number, number][];
  segments: SketchTopologySegment[];
  regions: SketchTopologyRegion[];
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
  bodies_metadata?: SolidBodyMeta[];
  feature_log?: Array<{
    id: string;
    type: string;
    status: "OK" | "WARN" | "ERROR" | "SUPPRESSED";
    message: string;
    datum_origin?: [number, number, number];
    datum_normal?: [number, number, number];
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
  | "ellipse"
  | "regular_polygon"
  | "slot"
  | "polygon"
  | "spline"
  | "curved_wall"
  | "line"
  | "arc"
  | "iso_hole";
export type SketchEntityOp = "add" | "cut";

export interface SketchEntity {
  id: string;
  type: SketchEntityType;
  op: SketchEntityOp;
  x?: number;
  y?: number;
  x2?: number;
  y2?: number;
  xm?: number;
  ym?: number;
  construction?: boolean;
  width?: number;
  height?: number;
  corner_radius?: number;
  radius?: number;
  rx?: number;
  ry?: number;
  sides?: number;
  length?: number;
  rotation_deg?: number;
  points?: [number, number][];
  thickness_mm?: number;
  thread_size?: string;
  hole_fit?: string;
  exprs?: Record<string, string>;
}

export interface CadSketch {
  id: string;
  name: string;
  entities: SketchEntity[];
  plane?: "XY" | "XZ" | "YZ" | "CUSTOM";
  plane_origin?: [number, number, number];
  plane_normal?: [number, number, number];
}

export interface LoftSectionSpec {
  shape: "rect" | "ellipse" | "circle" | "sketch";
  sketch_id?: string;
  z_mm: number;
  x_mm?: number;
  y_mm?: number;
  width_mm?: number;
  height_mm?: number;
  corner_radius_mm?: number;
}

export type CadFeatureType =
  | "extrude_boss"
  | "revolve_boss"
  | "loft_boss"
  | "sweep_boss"
  | "dome"
  | "extrude_cut"
  | "hole_wizard"
  | "fillet"
  | "chamfer"
  | "shell"
  | "mirror"
  | "pattern_3d"
  | "mounting_boss"
  | "split_body"
  | "rib"
  | "revolve_cut"
  | "gear_involute"
  | "boolean_combine"
  | "helix_sweep"
  | "datum_plane";

export interface CadFeature {
  id: string;
  name: string;
  type: CadFeatureType;
  suppressed?: boolean;
  sketch_id?: string;
  height_mm?: number;
  z_offset_mm?: number;
  symmetric?: boolean;
  draft_deg?: number;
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
  boolean_op?: "add" | "cut" | "intersect" | "xor" | "new_body";
  body_name?: string;
  combine_op?: "union" | "subtract" | "intersect" | "xor";
  target_body?: string;
  tool_body?: string;
  tool_part_id?: string;
  tool_offset_mm?: [number, number, number];
  tool_rot_deg?: [number, number, number];
  tool_part_payload?: {
    name?: string;
    sketches: CadSketch[];
    features: CadFeature[];
    offset_mm?: [number, number, number];
    rot_deg?: [number, number, number];
  };
  pitch_mm?: number;
  lefthand?: boolean;
  add_core_shaft?: boolean;
  base_plane?: "XY" | "XZ" | "YZ";
  offset_mm?: number;
  tilt_x_deg?: number;
  tilt_y_deg?: number;
  edges?: "vertical" | "top" | "bottom" | "all" | "selected";
  edge_ids?: number[];
  wall_thickness_mm?: number;
  opening?: "top" | "bottom" | "front" | "right";
  plane?: "XY" | "XZ" | "YZ" | "CUSTOM";
  custom_origin?: [number, number, number];
  custom_normal?: [number, number, number];
  // SolidWorks Curved Shell features (Loft / Sweep / Dome)
  loft_sections?: LoftSectionSpec[];
  loft_axis?: "Z" | "X" | "Y";
  ruled?: boolean;
  profile_shape?: "circle" | "ellipse" | "rect" | "sketch" | "trapezoidal" | "triangular";
  profile_w_mm?: number;
  profile_h_mm?: number;
  path_plane?: "XZ" | "YZ" | "XY";
  path_points?: [number, number][];
  dome_height_mm?: number;
  dome_face?: "top" | "bottom";
  width_mm?: number;
  depth_mm_dome?: number;
  // Phase 1 SolidWorks features (Pattern 3D / Mounting Boss / Split Body)
  pattern_mode?: "linear" | "circular";
  pattern_axis?: "Z" | "X" | "Y";
  count?: number;
  angle_span_deg?: number;
  count_x?: number;
  count_y?: number;
  spacing_x_mm?: number;
  spacing_y_mm?: number;
  outer_d_mm?: number;
  inner_d_mm?: number;
  z_base_mm?: number;
  keep?: "positive" | "negative";
  // v7.0 SolidWorks Pro features (Draft / Rib / Revolve Cut / Involute Gear)
  draft_angle_deg?: number;
  x1_mm?: number;
  y1_mm?: number;
  x2_mm?: number;
  y2_mm?: number;
  thickness_mm?: number;
  gusset?: boolean;
  module_mm?: number;
  teeth?: number;
  pressure_angle_deg?: number;
  bore_d_mm?: number;
  hub_d_mm?: number;
  hub_h_mm?: number;
  keyway_w_mm?: number;
  exprs?: Record<string, string>;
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

export interface SimWeightConfig {
  mass_scale: number;
  payload_kg: number;
  com_offset_mm: [number, number, number];
}

export interface SimActuatorConfig {
  torque_scale: number;
  speed_scale: number;
  efficiency_override: number | null;
  control_delay_ms_override: number | null;
  damping_scale: number;
  battery_id_override: string;
}

export interface SimSensorConfig {
  encoder_ppr: number;
  wheel_slip_ratio: number;
  imu_accel_noise_std: number;
  imu_gyro_noise_std: number;
  imu_gyro_bias_rps: number;
  enable_contact_sensor: boolean;
}

export interface SimControlConfig {
  target_linear_mps: number;
  target_lateral_mps: number;
  target_angular_rps: number;
  gait_freq_hz: number;
  stride_mm: number;
  step_height_mm: number;
  kp_scale: number;
}

export interface SimBodyCatalogItem {
  id: string;
  uid?: string;
  hardware_id?: string;
  name: string;
  role: string;
  shape?: "box" | "sphere";
  color: string;
  dims_mm: [number, number, number];
}

export type SimHazardKind = "falling_weight" | "falling_sphere" | "wall_obstacle" | "speed_bump";

export interface SimHazardObject {
  id: string;
  name: string;
  kind: SimHazardKind;
  pos_mm: [number, number, number];
  dims_mm: [number, number, number];
  mass_kg: number;
  color?: string;
}

export interface SimImpactAssessment {
  material_name: string;
  shell_wall_mm: number;
  peak_impact_force_n: number;
  peak_accel_g: number;
  impact_energy_j: number;
  effective_contact_area_mm2: number;
  estimated_impact_stress_mpa: number;
  yield_xy_mpa: number;
  yield_z_mpa: number;
  safety_factor_xy: number;
  safety_factor_z: number;
  damage_level: "SAFE" | "PLASTIC_DEFORMATION" | "CRACK_DELAMINATION" | "FRACTURE_DESTROYED";
  damaged_parts: Array<{
    body_id: string;
    name: string;
    peak_force_n: number;
    estimated_stress_mpa: number;
    status: "SAFE" | "WARN" | "CRACK" | "FRACTURE";
  }>;
  verdict_vi: string;
}

export interface SimContactForceVector {
  pos_mm: [number, number, number];
  force_n: [number, number, number];
  mag_n: number;
}

export interface SimJointForceItem {
  joint_name: string;
  pos_mm: [number, number, number];
  torque_nm: number;
  load_ratio: number;
}

export interface SimTrajectoryFrame {
  t_s: number;
  root_pos_mm: [number, number, number];
  root_quat: [number, number, number, number];
  contact_force_n: number;
  contact_vectors?: SimContactForceVector[];
  joint_forces?: SimJointForceItem[];
  bodies: Array<{
    id: string;
    pos_mm: [number, number, number];
    quat: [number, number, number, number];
    load_ratio?: number;
    force_n?: number;
  }>;
}

export interface SimSensorTelemetryPoint {
  t_s: number;
  imu_ax: number;
  imu_ay: number;
  imu_az: number;
  imu_gz: number;
  true_x_m: number;
  true_y_m: number;
  est_x_m: number;
  est_y_m: number;
  contact_force_n: number;
  encoder_rpm_avg: number;
}

export interface SimJointTrackingFrame {
  t_s: number;
  joints: Record<string, { actual: number; target: number }>;
}

export interface SimSummary {
  robot_name?: string;
  robot_id?: string;
  part_count?: number;
  total_mass_kg: number;
  payload_kg: number;
  actuator_count: number;
  avg_speed_mps: number;
  max_tilt_deg: number;
  odom_drift_mm: number;
  advisories: string[];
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
    hardware_id?: string;
    hardware_name: string;
    peak_torque_nm: number;
    rms_torque_nm: number;
    rated_stall_nm: number;
    utilization_pct: number;
    peak_rpm: number;
    rated_rpm?: number;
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
  body_catalog?: SimBodyCatalogItem[];
  trajectory_frames?: SimTrajectoryFrame[];
  sensor_telemetry?: SimSensorTelemetryPoint[];
  joint_tracking?: SimJointTrackingFrame[];
  sim_summary?: SimSummary;
  policy_runtime_info?: SimPolicyRuntimeInfo | null;
  impact_assessment?: SimImpactAssessment | null;
  mjcf_xml: string;
}

export interface UploadedPolicyInfo {
  id: string;
  name: string;
  filename: string;
  format: "onnx" | "npz" | "json";
  path: string;
  size_bytes: number;
  obs_dim: number | null;
  act_dim: number | null;
  runtime_ready: boolean;
  runtime_backend: string;
  action_scale: number;
  control_hz: number;
  obs_mode: string;
  recommended_template?: string;
  description?: string;
  builtin?: boolean;
  created_at: string;
  warning: string;
}

export interface SimPolicyRuntimeInfo {
  mode: string;
  model_path: string | null;
  obs_dim: number | null;
  act_dim: number | null;
  control_hz: number;
  action_scale: number;
  obs_mode: string;
  inferences_count?: number;
  avg_inference_ms?: number;
  last_action_preview?: number[];
  warning: string;
}

export interface FeaResult {
  solver_backend: string;
  fem_mesh_stats?: {
    node_count: number;
    tet_count: number;
    dof_count: number;
    fixed_node_count: number;
    loaded_node_count: number;
    solve_time_ms: number;
    bc_mode?: string;
    fixed_face_id?: number | null;
    element_type?: string;
    constitutive_model?: string;
  };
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
    displacement_mm?: number[];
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

export type AiProviderId = "gemini" | "openai_compat" | "ollama" | "offline";

export interface AiProviderPreset {
  label: string;
  default_base_url: string;
  default_model: string;
  suggested_models: string[];
  requires_key: boolean;
  requires_base_url: boolean;
  env_key: string;
}

export interface AiConfigPublic {
  provider: AiProviderId;
  model: string;
  base_url: string;
  has_api_key: boolean;
  api_key_preview: string;
  max_repair_attempts: number;
  presets: Record<AiProviderId, AiProviderPreset>;
}

export interface AiCompilePartReport {
  part_id: string;
  name: string;
  ok: boolean;
  dims_mm: [number, number, number];
  mass_g: number;
  volume_cm3: number;
  ok_features: number;
  failed_features: number;
  errors: string[];
  dfm_warnings: string[];
}

export interface AiDesignResponse {
  summary: string;
  design_notes: string[];
  target_tab: "cad_2d" | "solid_3d" | "assembly_3d";
  apply_mode: "replace_project" | "update_active_part" | "add_part";
  project_name: string;
  provider_used: string;
  model_used: string;
  parts: CadPartDocument[];
  assemblyItems: AssemblySceneItem[];
  assemblyWires: AssemblyWireRoute[];
  compile_report: {
    all_ok: boolean;
    attempts: number;
    repairs_performed: number;
    parts: AiCompilePartReport[];
    assembly_count: number;
    wire_count: number;
  };
}

export interface MathStateDef {
  name: string;
  label: string;
  unit: string;
  init: number;
  expr: string;
}

export interface MathPreset {
  id: string;
  name: string;
  category: string;
  description: string;
  target_controller_kind: string;
  equations_latex: string[];
  params: Record<string, number>;
  states: MathStateDef[];
  control_expr: string;
  aux_exprs: Record<string, string>;
  dt_s: number;
  duration_s: number;
  primary_state: string;
  ref_key: string;
  plot_y_keys: string[];
  phase_pair: [string, string];
}

export interface MathSimMetrics {
  stable: boolean;
  diverged: boolean;
  diverge_message: string;
  final_value: number;
  peak_value: number;
  ref_value: number | null;
  overshoot_pct: number;
  rise_time_s: number | null;
  settling_time_s: number | null;
  steady_state_error: number;
  peak_control: number;
  rms_control: number;
  sample_count: number;
  lqr_gains: Record<string, number> | null;
}

export interface MathSimResult {
  name: string;
  target_controller_kind: string;
  params: Record<string, number>;
  states: MathStateDef[];
  t: number[];
  series: Record<string, number[]>;
  primary_state: string;
  ref_key: string;
  plot_y_keys: string[];
  phase_pair: [string, string];
  metrics: MathSimMetrics;
  code: {
    matlab_m: string;
    cpp_h: string;
    python_py: string;
  };
}

export interface DeployedMathController {
  id: string;
  name: string;
  kind: string;
  params: Record<string, number>;
  control_expr: string;
  aux_exprs: Record<string, string>;
}

export interface AdvisorRequirementsInput {
  target_safety_factor: number;
  target_runtime_min: number;
  ambient_temp_c: number;
  process_filter: "all" | "3d_print_fdm" | "sheet_cut" | "metal_cnc";
  actuator_filter: "all" | "motor" | "actuator";
  manual_torque_nm?: number | null;
  manual_rpm?: number | null;
  manual_current_a?: number | null;
  manual_shock_n?: number | null;
  manual_voltage_v?: number | null;
  mission_profile?: "navigation_slam" | "obstacle_3d_vision" | "balance_imu" | "low_cost_edu";
}

export interface AdvisorRankedMotor {
  id: string;
  name: string;
  category: string;
  stall_torque_nm: number;
  no_load_rpm: number;
  nominal_voltage_v: number;
  gear_efficiency: number;
  control_delay_ms: number;
  stall_current_a: number;
  mass_g: number;
  unit_price_usd: number;
  torque_sf: number;
  speed_ratio: number;
  score: number;
  verdict: "RECOMMENDED" | "ACCEPTABLE" | "UNDERSIZED";
  reason: string;
}

export interface AdvisorRankedBattery {
  id: string;
  name: string;
  nominal_voltage_v: number;
  cutoff_voltage_v: number;
  capacity_mah: number;
  internal_resistance_ohm: number;
  max_continuous_a: number;
  min_voltage_v: number;
  voltage_sag_v: number;
  est_runtime_min: number;
  brownout_safe: boolean;
  mass_g: number;
  unit_price_usd: number;
  score: number;
  verdict: "RECOMMENDED" | "ACCEPTABLE" | "UNDERSIZED";
  reason: string;
}

export interface AdvisorRankedGeneric {
  id: string;
  name: string;
  mass_g: number;
  unit_price_usd: number;
  score: number;
  verdict: "RECOMMENDED" | "ACCEPTABLE" | "UNDERSIZED";
  reason: string;
  heat_w?: number;
  is_sbc?: boolean;
}

export interface AdvisorRankedMaterial {
  id: string;
  category: string;
  density_g_cm3: number;
  yield_xy_mpa: number;
  yield_z_mpa: number;
  tg_celsius: number;
  cost_per_kg_usd: number;
  sf_xy: number;
  sf_z: number;
  tg_margin_c: number;
  score: number;
  verdict: "RECOMMENDED" | "ACCEPTABLE" | "UNDERSIZED";
  reason: string;
}

export interface AdvisorResult {
  derived_requirements: {
    target_safety_factor: number;
    target_runtime_min: number;
    ambient_temp_c: number;
    req_torque_nm: number;
    design_torque_nm: number;
    req_rpm: number;
    design_rpm: number;
    req_voltage_v: number;
    req_peak_current_a: number;
    req_avg_current_a: number;
    req_shock_force_n: number;
    est_bending_stress_mpa: number;
    total_mass_kg: number;
    sources_used: {
      tab4_sim: boolean;
      tab5_mathlab: boolean;
      tab2_cad: boolean;
    };
  };
  control_tuning_notes: string[];
  motors_ranked: AdvisorRankedMotor[];
  batteries_ranked: AdvisorRankedBattery[];
  drivers_ranked: AdvisorRankedGeneric[];
  boards_ranked: AdvisorRankedGeneric[];
  sensors_ranked?: AdvisorRankedGeneric[];
  materials_ranked: AdvisorRankedMaterial[];
  recommended_bundle: {
    actuator_qty: number;
    motor: AdvisorRankedMotor | null;
    battery: AdvisorRankedBattery | null;
    driver: AdvisorRankedGeneric | null;
    board: AdvisorRankedGeneric | null;
    sensor?: AdvisorRankedGeneric | null;
    material: AdvisorRankedMaterial | null;
    estimated_bom_usd: number;
    total_hardware_mass_g: number;
    est_runtime_min: number;
    motor_torque_sf: number;
    material_sf_xy: number;
    summary: string;
  };
  pareto_frontier?: {
    total_evaluated: number;
    pareto_count: number;
    points: Array<{
      id: string;
      motor_id: string;
      motor_name: string;
      battery_id: string;
      battery_name: string;
      material_id: string;
      total_mass_g: number;
      total_cost_usd: number;
      est_runtime_min: number;
      safety_factor: number;
      pareto_optimal: boolean;
      tag: string;
    }>;
    highlights: {
      lightest: Record<string, unknown> | null;
      cheapest: Record<string, unknown> | null;
      longest_runtime: Record<string, unknown> | null;
      balanced: Record<string, unknown> | null;
    };
  };
}

export interface SlamObstacle {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SlamMapPreset {
  id: string;
  name: string;
  description: string;
  width_m: number;
  height_m: number;
  resolution_m: number;
  obstacles: SlamObstacle[];
  waypoints: [number, number][];
}

export interface SlamOcclusionSector {
  start_deg: number;
  end_deg: number;
  blocker_name: string;
  min_dist_mm: number;
}

export interface SlamOcclusionReport {
  lidar_found: boolean;
  lidar_name: string;
  lidar_mount_mm: [number, number, number];
  occluded_deg: number;
  occluded_pct: number;
  clear_pct: number;
  blocked_sectors: SlamOcclusionSector[];
  advisories: string[];
}

export interface SlamDynamicObstacle {
  id: string;
  label: string;
  x: number;
  y: number;
  radius_m: number;
}

export interface SlamDepthFrame {
  cols: number;
  rows: number;
  max_range_m: number;
  fov_h_deg: number;
  fov_v_deg: number;
  min_depth_m: number;
  matrix: number[][];
}

export interface SlamFrame {
  t_s: number;
  true_pose: [number, number, number];
  odom_pose: [number, number, number];
  slam_pose: [number, number, number];
  scan_ranges_m: number[];
  odom_err_m: number;
  slam_err_m: number;
  dynamic_obstacles?: SlamDynamicObstacle[];
  dwa_active?: boolean;
}

export interface SlamRunResult {
  preset_id: string;
  width_m: number;
  height_m: number;
  resolution_m: number;
  grid_w: number;
  grid_h: number;
  cells_b64: string;
  scan_rel_angles_rad: number[];
  obstacles: SlamObstacle[];
  waypoints: [number, number][];
  occlusion: SlamOcclusionReport;
  metrics: {
    ate_odom_rmse_m: number;
    ate_slam_rmse_m: number;
    ate_improvement_pct: number;
    max_odom_err_m: number;
    max_slam_err_m: number;
    map_coverage_pct: number;
    path_length_m: number;
    step_count: number;
  };
  frames: SlamFrame[];
  ros2_bridge_preview: {
    scan: Record<string, unknown>;
    odom: Record<string, unknown>;
    cmd_vel: Record<string, unknown>;
  };
  dwa_summary?: {
    enabled: boolean;
    evasions: number;
    min_clearance_m: number | null;
  };
  depth_frame?: SlamDepthFrame;
}

export interface AiPipelineStage {
  tab_index: number;
  tab_id: "cad_2d" | "solid_3d" | "assembly_3d" | "sim_4d" | "math_lab" | "advisor_6" | "slam_7";
  title: string;
  status: "PASS" | "WARN" | "ERROR";
  detail: string;
}

export interface AiPipelineResponse {
  project_name: string;
  robot_archetype: string;
  design_source: "official_mjcf" | "ai_generated";
  summary: string;
  notes: string[];
  stages: AiPipelineStage[];
  official_mjcf_payload: Record<string, unknown> | null;
  cad_design: AiDesignResponse | null;
  sim_result: SimulationResult;
  math_result: MathSimResult;
  deployed_controller: DeployedMathController;
  advisor_result: AdvisorResult;
  slam_result: SlamRunResult;
}
