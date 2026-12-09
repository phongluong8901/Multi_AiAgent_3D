import json
import xml.etree.ElementTree as ET
from pathlib import Path

WORKSPACE = Path("/content/drive/MyDrive/MicroDuck_Workspace")
ASSEMBLY_DIR = WORKSPACE / "assembly"
MAPS_DIR = WORKSPACE / "maps"

FLOOR_Z = 0.0
START_POS = (-3.2, -3.0)

# 1. Semantic Map: Toa do cac khu vuc / do vat (dung cho LLM/NLP Task Planner)
SEMANTIC_ZONES = {
    "cua_ra_vao":     {"pos": [-3.2, -3.0], "desc": "Cua ra vao van phong"},
    "ban_lam_viec_1": {"pos": [-2.0,  0.6], "desc": "Truoc ban lam viec 1 (goc trai tren)"},
    "ban_lam_viec_2": {"pos": [ 2.2, -1.0], "desc": "Truoc ban lam viec 2 (goc phai duoi)"},
    "sofa":           {"pos": [ 0.5,  2.8], "desc": "Khu tiep khach Sofa & ban tra"},
    "tu_ho_so":       {"pos": [-2.8,  0.2], "desc": "Truoc tu ho so"},
    "chau_cay":       {"pos": [-0.3, -1.6], "desc": "Gan chau cay trung tam"},
    "tram_sac":       {"pos": [-3.3,  2.4], "desc": "Tram sac pin tu dong (Auto-Docking)"},
}

# 2. Keep-Out Zones (Vung cam di vao: x_min, y_min, x_max, y_max)
KEEP_OUT_ZONES = [
    {"name": "day_dien_ban_2", "rect": [2.95, -2.65, 3.85, -1.75], "reason": "Khu vuc day dien"},
    {"name": "tham_uot",       "rect": [0.80, -3.85, 1.50, -3.15], "reason": "San uot de truot"},
]

# 3. Speed Zones (Vung han che toc do)
SPEED_ZONES = [
    {"name": "hanh_lang_kinh", "rect": [-1.60, -0.75, 1.90, 0.20], "max_v": 0.25},
]

# 4. Vung dia hinh dac biet (ho tro Adaptive Gait: di khom / bac thang)
UNDER_TABLE_ZONES = [
    {"name": "gam_ban_1", "rect": [-2.75, 1.40, -1.25, 2.20]},
    {"name": "gam_ban_2", "rect": [ 1.45, -2.60, 2.95, -1.80]},
]

LOW_STEP_ZONES = [
    {"name": "go_cua_phong", "rect": [-1.80, -2.80, -1.20, -1.40]},
]


def build_office_scene():
    """Ghep XML MicroDuck tu Drive + Map Van Phong -> luu ra maps/scene_office_full.xml."""
    robot_info = json.loads((ASSEMBLY_DIR / "robot_info.json").read_text())
    duck_xml = robot_info["xml_path"]
    init_z = float(robot_info.get("init_height_z", 0.16))
    if init_z < 0.08 or init_z > 0.35:
        init_z = 0.16

    duck_dir = str(Path(duck_xml).parent.resolve())
    tree = ET.parse(duck_xml)
    root = tree.getroot()

    for inc in root.findall("include"):
        inc.set("file", str((Path(duck_dir) / inc.get("file", "")).resolve()))

    compiler = root.find("compiler")
    if compiler is None:
        compiler = ET.SubElement(root, "compiler")
    compiler.set("meshdir", str((Path(duck_dir) / compiler.get("meshdir", "")).resolve()))

    visual = root.find("visual")
    if visual is None:
        visual = ET.SubElement(root, "visual")
    g_vis = visual.find("global")
    if g_vis is None:
        g_vis = ET.SubElement(visual, "global")
    g_vis.set("offwidth", "320")
    g_vis.set("offheight", "240")

    worldbody = root.find("worldbody")
    if worldbody is None:
        worldbody = ET.SubElement(root, "worldbody")

    old_floor_names = set()
    for g in list(worldbody.findall("geom")):
        if g.get("type") == "plane" or "floor" in (g.get("name") or "").lower():
            if g.get("name"):
                old_floor_names.add(g.get("name"))
            worldbody.remove(g)

    start_pos_3d = (START_POS[0], START_POS[1], FLOOR_Z + init_z + 0.01)
    base_body = worldbody.find("body")
    base_body_name = base_body.get("name", "trunk_base") if base_body is not None else "trunk_base"
    if base_body is not None:
        base_body.set("pos", f"{start_pos_3d[0]} {start_pos_3d[1]} {start_pos_3d[2]}")

    cam_parent = base_body if base_body is not None else worldbody
    cam = ET.SubElement(cam_parent, "camera")
    cam.set("name", "head_cam")
    cam.set("pos", "0.14 0.0 0.14")
    cam.set("xyaxes", "0 -1 0 0.15 0 0.99")
    cam.set("fovy", "68")

    office_xml = """
    <arena>
      <light pos="0 0 6" dir="0 0 -1" diffuse="0.92 0.92 0.92"/>
      <geom name="office_floor" type="plane" size="6 6 0.05" rgba="0.88 0.85 0.80 1" group="0" contype="1" conaffinity="1"/>

      <!-- TUONG VAN PHONG 8m x 8m + CUA RA VAO -->
      <geom name="w_top"     type="box" pos="0.0   4.0 0.65" size="4.0  0.08 0.65" rgba="0.82 0.84 0.86 1" group="1"/>
      <geom name="w_right"   type="box" pos="4.0   0.0 0.65" size="0.08 4.0  0.65" rgba="0.82 0.84 0.86 1" group="1"/>
      <geom name="w_left"    type="box" pos="-4.0  0.0 0.65" size="0.08 4.0  0.65" rgba="0.82 0.84 0.86 1" group="1"/>
      <geom name="w_bot_r"   type="box" pos="0.8  -4.0 0.65" size="3.2  0.08 0.65" rgba="0.82 0.84 0.86 1" group="1"/>
      <geom name="door_leaf" type="box" pos="-2.4 -3.65 0.55" size="0.04 0.42 0.55" rgba="0.55 0.35 0.20 1" group="1"/>
      <geom name="door_mat"  type="box" pos="-3.2 -3.70 0.004" size="0.45 0.25 0.004" rgba="0.30 0.35 0.40 1" group="0" contype="0" conaffinity="0"/>

      <!-- VACH KINH NGAN -->
      <geom name="glass_div" type="box" pos="0.2 -0.3 0.50" size="1.6 0.05 0.50" rgba="0.65 0.82 0.90 0.65" group="1"/>

      <!-- GO BAC THANG THAP (cao 3.5cm -> test Adaptive Gait) -->
      <geom name="low_step_1" type="box" pos="-1.50 -2.10 0.0175" size="0.28 0.65 0.0175" rgba="0.95 0.82 0.25 1" group="0" contype="1" conaffinity="1"/>

      <!-- VUNG CAM KEEP-OUT (Ve phang tren san de quan sat) -->
      <geom name="keepout_wire" type="box" pos="3.40 -2.20 0.003" size="0.45 0.45 0.003" rgba="0.90 0.20 0.20 0.55" group="0" contype="0" conaffinity="0"/>
      <geom name="keepout_wet"  type="box" pos="1.15 -3.50 0.003" size="0.35 0.35 0.003" rgba="0.20 0.55 0.95 0.55" group="0" contype="0" conaffinity="0"/>

      <!-- CUM BAN LAM VIEC 1 (-2.0, 1.8) + MAY TINH + GHE -->
      <geom name="desk1_top"   type="box" pos="-2.0 1.8 0.56" size="0.75 0.40 0.03" rgba="0.72 0.55 0.38 1" group="0"/>
      <geom name="desk1_l1"    type="box" pos="-2.70 1.45 0.28" size="0.04 0.04 0.28" rgba="0.25 0.25 0.28 1" group="1"/>
      <geom name="desk1_l2"    type="box" pos="-1.30 1.45 0.28" size="0.04 0.04 0.28" rgba="0.25 0.25 0.28 1" group="1"/>
      <geom name="desk1_l3"    type="box" pos="-2.70 2.15 0.28" size="0.04 0.04 0.28" rgba="0.25 0.25 0.28 1" group="1"/>
      <geom name="desk1_l4"    type="box" pos="-1.30 2.15 0.28" size="0.04 0.04 0.28" rgba="0.25 0.25 0.28 1" group="1"/>
      <geom name="pc1_screen"  type="box" pos="-2.0 1.95 0.78" size="0.28 0.03 0.18" rgba="0.12 0.14 0.18 1" group="0"/>
      <geom name="chair1_base" type="cylinder" pos="-2.0 1.15 0.18" size="0.22 0.18" rgba="0.22 0.26 0.32 1" group="1"/>

      <!-- CUM BAN LAM VIEC 2 (2.2, -2.2) + MAY TINH + GHE -->
      <geom name="desk2_top"   type="box" pos="2.2 -2.2 0.56" size="0.75 0.40 0.03" rgba="0.72 0.55 0.38 1" group="0"/>
      <geom name="desk2_l1"    type="box" pos="1.50 -2.55 0.28" size="0.04 0.04 0.28" rgba="0.25 0.25 0.28 1" group="1"/>
      <geom name="desk2_l2"    type="box" pos="2.90 -2.55 0.28" size="0.04 0.04 0.28" rgba="0.25 0.25 0.28 1" group="1"/>
      <geom name="desk2_l3"    type="box" pos="1.50 -1.85 0.28" size="0.04 0.04 0.28" rgba="0.25 0.25 0.28 1" group="1"/>
      <geom name="desk2_l4"    type="box" pos="2.90 -1.85 0.28" size="0.04 0.04 0.28" rgba="0.25 0.25 0.28 1" group="1"/>
      <geom name="pc2_screen"  type="box" pos="2.2 -2.35 0.78" size="0.28 0.03 0.18" rgba="0.12 0.14 0.18 1" group="0"/>
      <geom name="chair2_base" type="cylinder" pos="2.2 -1.55 0.18" size="0.22 0.18" rgba="0.22 0.26 0.32 1" group="1"/>

      <!-- KHU TIEP KHACH: SOFA + BAN TRA -->
      <geom name="sofa_seat"  type="box" pos="2.2 3.30 0.20" size="1.10 0.38 0.20" rgba="0.25 0.42 0.62 1" group="1"/>
      <geom name="sofa_back"  type="box" pos="2.2 3.65 0.45" size="1.10 0.08 0.25" rgba="0.20 0.35 0.55 1" group="1"/>
      <geom name="coffee_tbl" type="box" pos="2.2 2.25 0.16" size="0.55 0.32 0.16" rgba="0.45 0.30 0.20 1" group="1"/>
      <geom name="sofa_pad"   type="cylinder" pos="0.50 2.80 0.004" size="0.28 0.004" rgba="0.10 0.88 0.25 1" group="0" contype="0" conaffinity="0"/>

      <!-- TRAM SAC PIN TU DONG (Auto-Docking tai -3.3, 2.4) -->
      <geom name="dock_pad"   type="box" pos="-3.30 2.40 0.005" size="0.30 0.30 0.005" rgba="0.10 0.85 0.85 1" group="0" contype="0" conaffinity="0"/>
      <geom name="dock_post"  type="box" pos="-3.85 2.40 0.22"  size="0.06 0.22 0.22"  rgba="0.10 0.65 0.75 1" group="1"/>

      <!-- 3 CHAU CAY VAN PHONG -->
      <geom name="pot_1"   type="cylinder" pos="-3.4  3.4 0.18" size="0.20 0.18" rgba="0.72 0.38 0.22 1" group="1"/>
      <geom name="plant_1" type="sphere"   pos="-3.4  3.4 0.55" size="0.34"      rgba="0.15 0.65 0.22 1" group="0"/>
      <geom name="pot_2"   type="cylinder" pos="-0.3 -2.2 0.18" size="0.20 0.18" rgba="0.72 0.38 0.22 1" group="1"/>
      <geom name="plant_2" type="sphere"   pos="-0.3 -2.2 0.55" size="0.32"      rgba="0.15 0.65 0.22 1" group="0"/>
      <geom name="pot_3"   type="cylinder" pos="3.4  -0.2 0.18" size="0.20 0.18" rgba="0.72 0.38 0.22 1" group="1"/>
      <geom name="plant_3" type="sphere"   pos="3.4  -0.2 0.55" size="0.34"      rgba="0.15 0.65 0.22 1" group="0"/>

      <!-- TU HO SO -->
      <geom name="cabinet" type="box" pos="-3.55 0.2 0.50" size="0.28 0.65 0.50" rgba="0.60 0.62 0.65 1" group="1"/>

      <!-- NHAN VIEN VAN PHONG DI LAI -->
      <body name="office_person" mocap="true" pos="0.0 1.0 0.45">
        <geom type="capsule" size="0.16 0.32" rgba="0.95 0.45 0.15 1" group="1"/>
      </body>
    </arena>
    """
    for elem in list(ET.fromstring(office_xml)):
        worldbody.append(elem)

    # Cap nhat cap tiep xuc san cho office_floor & low_step_1
    contact = root.find("contact")
    if contact is not None and old_floor_names:
        new_pairs = []
        for pair in list(contact.findall("pair")):
            g1, g2 = pair.get("geom1"), pair.get("geom2")
            if g1 in old_floor_names or g2 in old_floor_names:
                other = g2 if g1 in old_floor_names else g1
                contact.remove(pair)
                for nf in ["office_floor", "low_step_1"]:
                    p = ET.Element("pair", pair.attrib)
                    p.set("geom1", nf)
                    p.set("geom2", other)
                    new_pairs.append(p)
        for p in new_pairs:
            contact.append(p)

    MAPS_DIR.mkdir(parents=True, exist_ok=True)
    out_xml = MAPS_DIR / "scene_office_full.xml"
    tree.write(str(out_xml), encoding="utf-8", xml_declaration=True)

    meta = {
        "scene_xml": str(out_xml),
        "base_body_name": base_body_name,
        "init_duck_z": init_z,
        "floor_z": FLOOR_Z,
        "start_pos": list(start_pos_3d),
        "semantic_zones": SEMANTIC_ZONES,
        "keep_out_zones": KEEP_OUT_ZONES,
        "speed_zones": SPEED_ZONES,
        "under_table_zones": UNDER_TABLE_ZONES,
        "low_step_zones": LOW_STEP_ZONES,
    }
    (MAPS_DIR / "office_semantic.json").write_text(json.dumps(meta, indent=2))
    print(f"[OFFICE MAP] Da luu XML: {out_xml}")
    print(f"[OFFICE MAP] Da luu Semantic + Zones: {MAPS_DIR / 'office_semantic.json'}")
    return meta


if __name__ == "__main__":
    build_office_scene()
