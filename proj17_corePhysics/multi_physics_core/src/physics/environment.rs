use rapier3d::prelude::*;

pub struct Environment {
    pub gravity: Vector<Real>,
    pub air_density: Real,
    pub wind_velocity: Vector<Real>,
}

impl Environment {
    pub fn earth_with_wind(wind_x: Real, wind_z: Real) -> Self {
        Self {
            gravity: vector![0.0, -9.81, 0.0],
            air_density: 1.225,
            wind_velocity: vector![wind_x, 0.0, wind_z],
        }
    }
}
