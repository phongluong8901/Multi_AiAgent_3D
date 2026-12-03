# ===== CELL 1 =====
import os, json, shutil, datetime
import mujoco
from google.colab import drive

drive.mount("/content/drive")

OUT_DIR = globals().get("OUT_DIR", "orion_mujoco")
SCENE_XML = globals().get("SCENE_XML", os.path.join(OUT_DIR, "orion_scene.xml"))
init_z = float(globals().get("init_z", 0.0975))

if "joint_names" not in globals():
    _m = mujoco.MjModel.from_xml_path(SCENE_XML)
    joint_names = [
        mujoco.mj_id2name(_m, mujoco.mjtObj.mjOBJ_JOINT, i)
        for i in range(_m.njnt)
        if _m.jnt_type[i] == mujoco.mjtJoint.mjJNT_HINGE
    ]

# Luu manifest.json va toan bo code da chay tinh den hien tai
manifest = {
    "robot": "orion_quadruped",
    "xml": "orion_scene.xml",
    "policy": "orion_walk_best.onnx",
    "control_hz": 50,
    "target_height": init_z,
    "forward_axis": "+Y",
    "obs_size": 3 + 3 + 3 + len(joint_names) * 3,
    "obs_order": [
        "gyro(3)",
        "projected_gravity(3)",
        "cmd_vfwd_vleft_wz(3)",
        "qpos_err(12)",
        "qvel_x0.1(12)",
        "last_action(12)"
    ],
    "action_size": len(joint_names),
    "action_scale": 0.35,
    "joint_names": joint_names,
    "default_joint_pos": [0.0] * len(joint_names),
}
with open(os.path.join(OUT_DIR, "manifest.json"), "w", encoding="utf-8") as f:
    json.dump(manifest, f, indent=2)

with open(os.path.join(OUT_DIR, "session_code.py"), "w", encoding="utf-8") as f:
    for idx, cell_code in enumerate(In):
        if cell_code.strip():
            f.write(f"# ===== CELL {idx} =====\n{cell_code}\n\n")

# Tao thu muc luu tru vinh vien tren Google Drive
stamp = datetime.datetime.now().strftime("%Y%m%d_%H%M")
DRIVE_RUN_DIR = f"/content/drive/MyDrive/Orion_RL_Backup/run_{stamp}"
os.makedirs(DRIVE_RUN_DIR, exist_ok=True)

shutil.copytree(OUT_DIR, os.path.join(DRIVE_RUN_DIR, "orion_mujoco"), dirs_exist_ok=True)
get_ipython().system('zip -rq "{DRIVE_RUN_DIR}/orion_converted_only.zip" "{OUT_DIR}"')

print(f"DA LUU AN TOAN FILE CONVERT LEN DRIVE: {DRIVE_RUN_DIR}")

