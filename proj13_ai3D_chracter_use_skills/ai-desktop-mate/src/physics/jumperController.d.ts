export class WebFsm {
  constructor(
    config: string,
    contracts: string,
    robot: string,
    now_us: number,
    trajectories?: string
  );
  free(): void;
  set_state(
    q: Float32Array,
    qd: Float32Array,
    tau: Float32Array,
    quat: Float32Array,
    gyro: Float32Array,
    now_us: number
  ): void;
  set_command(lin_vel_x: number, lin_vel_y: number, yaw_rate: number, now_us: number): void;
  setAxis(axis: string, value: number): void;
  setPad(button: string, down: boolean): void;
  padFrame(now_us: number): void;
  tick(now_us: number): string | undefined;
  observation(): Float32Array;
  resume(action: Float32Array): void;
  positions(): Float32Array;
  kp(): Float32Array;
  kd(): Float32Array;
  mode(): string;
  is_running_policy(): boolean;
  bindings(): string;
  letGo(now_us: number): boolean;
}

export function initSync(module: BufferSource | WebAssembly.Module): unknown;
export default function __wbg_init(module_or_path?: string | URL | Request | Response | BufferSource | WebAssembly.Module): Promise<unknown>;
