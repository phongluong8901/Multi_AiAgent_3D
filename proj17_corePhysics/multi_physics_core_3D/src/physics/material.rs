use rapier3d::prelude::Real;

#[derive(Clone, Debug)]
pub struct MaterialSpec {
    pub name: &'static str,
    /// Khoi luong qua bong (kg)
    pub mass: Real,
    /// Bong rong (I = 2/3 m r^2) hay bong dac (I = 2/5 m r^2)
    pub is_hollow: bool,
    /// He so nay tai van toc thap e0 (0..1)
    pub restitution: Real,
    /// He so suy giam do nay theo van toc va cham (Hunt-Crossley / Viscoelastic): e(vn) = e0 * exp(-alpha * vn)
    pub viscoelastic_alpha: Real,
    pub friction: Real,
    /// He so ma sat lan C_rr chi tac dung khi tiep xuc san
    pub rolling_resistance: Real,
    /// Do nham be mat tuong doi k_s / D (0 = tron, ~0.01 = lo lom kieu bong golf lam giam drag crisis)
    pub surface_roughness: Real,
    /// Mo-dun dan hoi Young E (Pa)
    pub youngs_modulus: Real,
    /// He so Poisson nu
    pub poisson_ratio: Real,
    /// Gioi han ben keo UTS (Pa)
    pub tensile_strength: Real,
    /// Mo-dun Weibull (vat lieu gion ~ 6-10) cho xac suat vo & tich luy ton thuong moi
    pub weibull_modulus: Real,
    /// Nang luong be mat nut vo Griffith gamma_s (J/m^2)
    pub fracture_surface_energy: Real,
}

impl MaterialSpec {
    /// Bong cao su rong (E = 20 MPa, nu = 0.48, UTS = 25 MPa)
    pub fn rubber() -> Self {
        Self {
            name: "Cao su",
            mass: 0.8,
            is_hollow: true,
            restitution: 0.76,
            viscoelastic_alpha: 0.035,
            friction: 0.75,
            rolling_resistance: 0.018,
            surface_roughness: 0.002,
            youngs_modulus: 20.0e6,
            poisson_ratio: 0.48,
            tensile_strength: 25.0e6,
            weibull_modulus: 12.0,
            fracture_surface_energy: 1500.0,
        }
    }

    /// Bong thuy tinh cuong luc / borosilicate (E = 70 GPa, nu = 0.22, UTS = 160 MPa)
    pub fn glass() -> Self {
        Self {
            name: "Thuy tinh",
            mass: 1.6,
            is_hollow: true,
            restitution: 0.55,
            viscoelastic_alpha: 0.025,
            friction: 0.25,
            rolling_resistance: 0.004,
            surface_roughness: 0.0,
            youngs_modulus: 70.0e9,
            poisson_ratio: 0.22,
            tensile_strength: 160.0e6,
            weibull_modulus: 6.0,
            fracture_surface_energy: 4.5,
        }
    }

    /// Tinh he so nay thuc e(vn) theo mo hinh nhot-dan hoi (Hunt-Crossley)
    pub fn effective_restitution(&self, impact_speed: Real) -> Real {
        let vn = impact_speed.abs();
        if vn < 0.14 {
            return 0.0;
        }
        (self.restitution * (-self.viscoelastic_alpha * vn).exp()).clamp(0.0, 0.98)
    }
}
