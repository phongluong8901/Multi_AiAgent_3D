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
  vertices: number[];
  indices: number[];
  face_ranges: [number, number, number][];
  face_metadata?: FaceMetadata[];
}

export interface CadResponse extends CadMeshData {
  physics: PhysicsInfo;
  material_id?: string;
  wizard_type?: string;
  orientation?: string;
  applied_tolerance_mm?: number;
  cache?: {
    hit: boolean;
    key: string;
    hits?: number;
    misses?: number;
    hit_rate?: number;
  };
}

export interface MaterialProfile {
  category: string;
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
  calibration_mass_factor: number;
  cost_per_kg_usd?: number;
}

export interface HardwarePartManifest {
  id: string;
  name: string;
  category: string;
  step_file?: string;
  step_exists?: boolean;
  unit_price_usd?: number;
  dimensions_mm: { length: number; width: number; height: number };
  physics: { mass_kg: number; com_mm: [number, number, number] };
  electrical_thermal?: { heat_dissipation_w?: number };
  mate_connectors?: Array<{ name: string; pos_mm: [number, number, number]; screw?: string; joint_type?: string }>;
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
