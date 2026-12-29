use rapier3d::prelude::Real;

#[derive(Clone, Debug)]
pub struct MaterialSpec {
    pub name: &'static str,
    pub density: Real,
    pub restitution: Real,
    pub friction: Real,
    pub drag_coeff: Real,
    pub fracture_force: Real,
}

impl MaterialSpec {
    pub fn rubber() -> Self {
        Self {
            name: "Cao su",
            density: 1100.0,
            restitution: 0.82,
            friction: 0.7,
            drag_coeff: 0.47,
            fracture_force: 5000.0,
        }
    }

    pub fn glass() -> Self {
        Self {
            name: "Thuy tinh",
            density: 2500.0,
            restitution: 0.55,
            friction: 0.2,
            drag_coeff: 0.47,
            fracture_force: 150.0,
        }
    }
}
