use bevy::input::mouse::{MouseMotion, MouseWheel};
use bevy::prelude::*;

#[derive(Component)]
pub struct OrbitCamera {
    pub focus: Vec3,
    pub distance: f32,
    pub yaw: f32,
    pub pitch: f32,
}

pub fn orbit_camera_system(
    mouse_buttons: Res<ButtonInput<MouseButton>>,
    mut motion_evr: EventReader<MouseMotion>,
    mut scroll_evr: EventReader<MouseWheel>,
    mut query: Query<(&mut OrbitCamera, &mut Transform)>,
) {
    let Ok((mut orbit, mut transform)) = query.get_single_mut() else {
        return;
    };

    // Giữ chuột phải để xoay quanh cảnh 3D
    if mouse_buttons.pressed(MouseButton::Right) {
        for ev in motion_evr.read() {
            orbit.yaw -= ev.delta.x * 0.005;
            orbit.pitch = (orbit.pitch + ev.delta.y * 0.005).clamp(0.05, 1.45);
        }
    } else {
        motion_evr.clear();
    }

    // Cuộn chuột để phóng to / thu nhỏ
    for ev in scroll_evr.read() {
        orbit.distance = (orbit.distance - ev.y * 0.8).clamp(3.0, 40.0);
    }

    let rot = Quat::from_euler(EulerRot::YXZ, orbit.yaw, -orbit.pitch, 0.0);
    transform.translation = orbit.focus + rot * Vec3::new(0.0, 0.0, orbit.distance);
    transform.look_at(orbit.focus, Vec3::Y);
}
