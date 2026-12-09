import json
from pathlib import Path
import numpy as np
import mujoco
import onnxruntime as ort


def _parse_meta_list(val):
    if not val:
        return None
    val = val.strip()
    try:
        parsed = json.loads(val)
        return parsed if isinstance(parsed, list) else [parsed]
    except Exception:
        return [x.strip() for x in val.split(",") if x.strip()]


class CommandSmoother:
    """Làm mượt lệnh (vx, vy, yaw_rate) để vịt 2 chân không bị giật ngã."""
    def __init__(self, alpha=0.35, max_dv=0.07, max_dw=0.28):
        self.alpha = alpha
        self.max_dv = max_dv
        self.max_dw = max_dw
        self.vx = self.vy = self.yaw = 0.0

    def update(self, tvx, tvy, tyaw):
        self.vx = float(self.vx + np.clip(self.alpha * (tvx - self.vx), -self.max_dv, self.max_dv))
        self.vy = float(self.vy + np.clip(self.alpha * (tvy - self.vy), -self.max_dv, self.max_dv))
        self.yaw = float(self.yaw + np.clip(self.alpha * (tyaw - self.yaw), -self.max_dw, self.max_dw))
        return self.vx, self.vy, self.yaw

    def reset(self):
        self.vx = self.vy = self.yaw = 0.0


class PushRecoveryController:
    """Chống đẩy ngã phản xạ: đọc IMU Roll/Pitch + vận tốc góc -> bơm lệnh bước ngang vy / vx."""
    def __init__(self, kp_roll=1.4, kd_roll=0.18, kp_pitch=1.2, kd_pitch=0.15, deadzone_deg=6.0):
        self.kp_roll = kp_roll
        self.kd_roll = kd_roll
        self.kp_pitch = kp_pitch
        self.kd_pitch = kd_pitch
        self.deadzone = np.deg2rad(deadzone_deg)

    def compute(self, roll_rad, pitch_rad, ang_vel_body):
        wx, wy = float(ang_vel_body[0]), float(ang_vel_body[1])
        dvx, dvy = 0.0, 0.0
        triggered = False

        if abs(roll_rad) > self.deadzone or abs(wx) > 1.2:
            dvy = float(np.clip(-self.kp_roll * roll_rad - self.kd_roll * wx, -0.35, 0.35))
            triggered = True
        if abs(pitch_rad) > self.deadzone or abs(wy) > 1.2:
            dvx = float(np.clip(self.kp_pitch * pitch_rad + self.kd_pitch * wy, -0.30, 0.30))
            triggered = True

        return dvx, dvy, triggered


class AdaptiveGaitController:
    """Chuyển đổi dáng đi thích ứng: đi khom (gầm bàn), bước bậc thang, ngồi chờ."""
    def __init__(self):
        self.body_z = 0.0
        self.body_pitch = 0.0

    def update(self, terrain_type="FLAT", status_tag="NAV"):
        target_z, target_pitch, speed_scale = 0.0, 0.0, 1.0
        policy_mode = "walk"

        if status_tag == "GOAL_SIT_WAIT":
            target_z, target_pitch, speed_scale = -0.035, 0.05, 0.0
            policy_mode = "sitstand"
        elif status_tag == "WAIT_PERSON":
            target_z, target_pitch, speed_scale = 0.0, 0.0, 0.0
            policy_mode = "stand"
        elif terrain_type == "UNDER_TABLE":
            target_z, target_pitch, speed_scale = -0.045, 0.08, 0.65
            policy_mode = "walk"
        elif terrain_type == "LOW_STEP":
            target_z, target_pitch, speed_scale = 0.015, -0.05, 0.75
            policy_mode = "walk"

        self.body_z = 0.8 * self.body_z + 0.2 * target_z
        self.body_pitch = 0.8 * self.body_pitch + 0.2 * target_pitch

        body_cmd = np.zeros(6, dtype=np.float32)
        body_cmd[2] = self.body_z
        body_cmd[4] = self.body_pitch
        return body_cmd, speed_scale, policy_mode


class ActiveGazeController:
    """Quay đầu chủ động: ưu tiên liếc theo người gần, hoặc nhìn trước về hướng khúc cua."""
    def __init__(self, max_yaw=0.65, max_pitch=0.35):
        self.max_yaw = max_yaw
        self.max_pitch = max_pitch
        self.cur_yaw = 0.0
        self.cur_pitch = 0.0

    def update(self, robot_pos, robot_yaw, lookahead_pt=None, person_pos=None, status_tag="NAV", t=0.0):
        target_yaw, target_pitch = 0.0, 0.0

        if status_tag == "GOAL_SIT_WAIT":
            target_yaw = 0.35 * np.sin(1.8 * t)
            target_pitch = -0.05
        elif person_pos is not None:
            dx, dy = person_pos[0] - robot_pos[0], person_pos[1] - robot_pos[1]
            if np.hypot(dx, dy) < 2.2:
                rel_ang = (np.arctan2(dy, dx) - robot_yaw + np.pi) % (2 * np.pi) - np.pi
                if abs(rel_ang) < np.deg2rad(75.0):
                    target_yaw = float(np.clip(rel_ang, -self.max_yaw, self.max_yaw))
                    target_pitch = -0.18
        elif lookahead_pt is not None:
            dx, dy = lookahead_pt[0] - robot_pos[0], lookahead_pt[1] - robot_pos[1]
            rel_ang = (np.arctan2(dy, dx) - robot_yaw + np.pi) % (2 * np.pi) - np.pi
            target_yaw = float(np.clip(rel_ang * 0.85, -self.max_yaw, self.max_yaw))
            target_pitch = 0.08

        self.cur_yaw = 0.75 * self.cur_yaw + 0.25 * target_yaw
        self.cur_pitch = 0.75 * self.cur_pitch + 0.25 * target_pitch
        return np.array([self.cur_pitch * 0.5, self.cur_pitch * 0.5, self.cur_yaw, 0.0], dtype=np.float32)


class StandUpController:
    """Chuỗi gập-duỗi chân vật lý bằng lực khớp XL330 để tự đứng dậy khi bị ngã."""
    def __init__(self, policy_mgr):
        self.mgr = policy_mgr
        self.timer = 0.0

    def reset(self):
        self.timer = 0.0

    def step(self, dt=0.02):
        self.timer += dt
        ctrl = self.mgr.default_ctrl.copy()
        if self.timer < 0.8:
            for i, name in enumerate(self.mgr.act_jnt_names):
                if "pitch" in name or "knee" in name:
                    ctrl[i] = self.mgr.default_ctrl[i] * 1.35
        else:
            alpha = min(1.0, (self.timer - 0.8) / 0.8)
            ctrl = self.mgr.default_ctrl * alpha
        return ctrl


class MicroDuckPolicyManager:
    """Quản lý & chuyển đổi nóng nhiều file .onnx (walk, stand, sitstand) chung chuẩn 61-obs/14-act."""
    def __init__(self, models_dir, model):
        self.model = model
        self.n_act = model.nu
        self.sessions = {}
        self.active_mode = "walk"
        self.prev_ctrl = None

        self.free_qpos_adr = 0
        self.free_dof_adr = 0
        for j in range(model.njnt):
            if model.jnt_type[j] == mujoco.mjtJoint.mjJNT_FREE:
                self.free_qpos_adr = int(model.jnt_qposadr[j])
                self.free_dof_adr = int(model.jnt_dofadr[j])
                break

        self.act_jnt_ids = [int(model.actuator_trnid[i, 0]) for i in range(self.n_act)]
        self.act_jnt_names = [
            mujoco.mj_id2name(model, mujoco.mjtObj.mjOBJ_JOINT, jid) or f"jnt_{i}"
            for i, jid in enumerate(self.act_jnt_ids)
        ]
        self.act_qpos_adr = [int(model.jnt_qposadr[jid]) for jid in self.act_jnt_ids]
        self.act_dof_adr = [int(model.jnt_dofadr[jid]) for jid in self.act_jnt_ids]

        # Tự nâng độ cứng khớp XL330 nếu XML để kp quá yếu
        if model.actuator_gainprm[:, 0].max() < 2.5:
            for i in range(self.n_act):
                model.actuator_gainprm[i, 0] = 6.5
                model.actuator_biasprm[i, 1] = -6.5
                model.actuator_biasprm[i, 2] = -0.18
                model.actuator_forcerange[i] = [-0.96, 0.96]

        self.default_ctrl = np.zeros(self.n_act, dtype=np.float32)
        self.action_scale = np.ones(self.n_act, dtype=np.float32)
        self.policy_to_act_idx = list(range(min(14, self.n_act)))
        self.obs_dim = 61
        self.act_dim = 14
        self.last_action = np.zeros(self.act_dim, dtype=np.float32)

        # Nạp các policy chính từ Drive
        models_dir = Path(models_dir)
        policy_files = {
            "walk": "alpha_walking.onnx",
            "stand": "alpha_stand.onnx",
            "sitstand": "alpha_sitstand.onnx",
        }
        for mode, fname in policy_files.items():
            fpath = models_dir / fname
            if fpath.exists():
                sess = ort.InferenceSession(str(fpath), providers=["CPUExecutionProvider"])
                self.sessions[mode] = (sess, sess.get_inputs()[0].name)
                if mode == "walk":
                    self._parse_metadata(sess)

        self.enabled = "walk" in self.sessions
        print(f"[PolicyManager] Đã nạp {list(self.sessions.keys())} | obs={self.obs_dim}, act={self.act_dim}/{self.n_act}")

    def _parse_metadata(self, sess):
        meta = sess.get_modelmeta().custom_metadata_map or {}
        meta_joints = _parse_meta_list(meta.get("joint_names") or meta.get("actuator_names"))
        if meta_joints and len(meta_joints) == self.act_dim:
            mapped = [self.act_jnt_names.index(n) for n in meta_joints if n in self.act_jnt_names]
            if len(mapped) == self.act_dim:
                self.policy_to_act_idx = mapped
        meta_def = _parse_meta_list(meta.get("default_joint_pos"))
        if meta_def and len(meta_def) == self.act_dim:
            for p_i, a_i in enumerate(self.policy_to_act_idx):
                self.default_ctrl[a_i] = float(meta_def[p_i])
        meta_scale = _parse_meta_list(meta.get("action_scale"))
        if meta_scale:
            if len(meta_scale) == 1:
                self.action_scale[:] = float(meta_scale[0])
            elif len(meta_scale) == self.act_dim:
                for p_i, a_i in enumerate(self.policy_to_act_idx):
                    self.action_scale[a_i] = float(meta_scale[p_i])

    def _quat_rotate_inverse(self, q, v):
        w, x, y, z = q
        q_vec = np.array([x, y, z])
        return v * (2.0 * w * w - 1.0) - np.cross(q_vec, v) * w * 2.0 + q_vec * np.dot(q_vec, v) * 2.0

    def step(self, data, vx, vy, yaw_rate, head_cmd=None, body_cmd=None, mode="walk"):
        if not self.enabled:
            return None
        use_mode = mode if mode in self.sessions else "walk"
        sess, in_name = self.sessions[use_mode]

        quat = data.qpos[self.free_qpos_adr + 3 : self.free_qpos_adr + 7]
        ang_vel = data.qvel[self.free_dof_adr + 3 : self.free_dof_adr + 6]
        proj_grav = self._quat_rotate_inverse(quat, np.array([0.0, 0.0, -1.0]))

        q_rel = np.array([data.qpos[self.act_qpos_adr[a_i]] - self.default_ctrl[a_i] for a_i in self.policy_to_act_idx], dtype=np.float32)
        qd = np.array([data.qvel[self.act_dof_adr[a_i]] for a_i in self.policy_to_act_idx], dtype=np.float32)

        twist_cmd = np.array([vx, vy, yaw_rate], dtype=np.float32)
        h_cmd = np.zeros(4, dtype=np.float32) if head_cmd is None else np.asarray(head_cmd, dtype=np.float32)
        b_cmd = np.zeros(6, dtype=np.float32) if body_cmd is None else np.asarray(body_cmd, dtype=np.float32)

        obs = np.concatenate([ang_vel, proj_grav, q_rel, qd, self.last_action, twist_cmd, h_cmd, b_cmd]).astype(np.float32)[:self.obs_dim]
        action = sess.run(None, {in_name: obs[None, :]})[0][0]
        self.last_action = action[:self.act_dim].astype(np.float32)

        target_q = self.default_ctrl.copy()
        for p_i, a_i in enumerate(self.policy_to_act_idx):
            target_q[a_i] = self.default_ctrl[a_i] + self.last_action[p_i] * self.action_scale[a_i]

        # Làm mượt nhẹ khi vừa chuyển giữa walk / stand / sitstand
        if self.prev_ctrl is not None and use_mode != self.active_mode:
            target_q = 0.6 * self.prev_ctrl + 0.4 * target_q
        self.active_mode = use_mode
        self.prev_ctrl = target_q.copy()
        return target_q
