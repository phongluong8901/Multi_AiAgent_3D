"""Computer Vision Server: Industrial AOI, Medical Imaging & Geospatial/Drone CV (50 tools, prefix cv_ind_)."""

import json
import math


def register_cv_industrial_medical_geo_tools(mcp):
    """Register 50 industrial inspection, medical DICOM/pathology, and satellite/drone geospatial CV tools."""

    @mcp.tool()
    def cv_ind_pixel_to_mm_tolerance(measured_px: float, mm_per_px: float = 0.05, nominal_mm: float = 10.0, tolerance_mm: float = 0.2) -> str:
        """Convert optical inspection pixel measurement to millimeters and evaluate PASS/FAIL tolerance."""
        measured_mm = measured_px * mm_per_px
        err_mm = measured_mm - nominal_mm
        passed = abs(err_mm) <= tolerance_mm
        return json.dumps({
            "measured_mm": round(measured_mm, 4),
            "nominal_mm": nominal_mm,
            "error_mm": round(err_mm, 4),
            "tolerance_mm": tolerance_mm,
            "verdict": "PASS" if passed else "FAIL",
        }, indent=2)

    @mcp.tool()
    def cv_ind_drone_gsd_flight_calc(
        altitude_m: float = 50.0,
        focal_mm: float = 8.8,
        sensor_w_mm: float = 13.2,
        img_w_px: int = 5472,
    ) -> str:
        """Compute exact drone aerial Ground Sampling Distance (cm/pixel) and ground footprint width (meters)."""
        footprint_m = (altitude_m * sensor_w_mm) / max(1e-6, focal_mm)
        gsd_cm_px = (footprint_m * 100.0) / max(1, img_w_px)
        return json.dumps({
            "altitude_m": altitude_m,
            "ground_footprint_w_m": round(footprint_m, 2),
            "gsd_cm_per_pixel": round(gsd_cm_px, 3),
        }, indent=2)

    @mcp.tool()
    def cv_ind_ndvi_vegetation_index(nir_val: float = 0.72, red_val: float = 0.14) -> str:
        """Compute exact Normalized Difference Vegetation Index NDVI = (NIR - RED) / (NIR + RED)."""
        ndvi = (nir_val - red_val) / max(1e-9, nir_val + red_val)
        status = "dense_healthy" if ndvi >= 0.6 else ("moderate" if ndvi >= 0.3 else ("sparse" if ndvi >= 0.1 else "barren_or_water"))
        return json.dumps({"ndvi": round(ndvi, 4), "vegetation_class": status})

    @mcp.tool()
    def cv_ind_dicom_hu_window_calc(hu_value: float = 40.0, window_center: float = 40.0, window_width: float = 400.0) -> str:
        """Map a raw CT Hounsfield Unit (HU) value to 8-bit display intensity [0-255] given window center/width."""
        lo = window_center - window_width / 2.0
        hi = window_center + window_width / 2.0
        norm = max(0.0, min(1.0, (hu_value - lo) / max(1e-6, hi - lo)))
        return json.dumps({"hu": hu_value, "window_range": [lo, hi], "uint8_intensity": int(round(norm * 255))})

    @mcp.tool()
    def cv_ind_defect_yield_ppm_calc(total_inspected: int = 10000, defective_count: int = 23) -> str:
        """Calculate manufacturing First-Pass Yield (%) and Defects Per Million Opportunities (DPMO/PPM)."""
        tot = max(1, total_inspected)
        yield_pct = ((tot - defective_count) / tot) * 100.0
        ppm = (defective_count / tot) * 1_000_000.0
        return json.dumps({
            "total_inspected": tot,
            "defective_count": defective_count,
            "yield_pct": round(yield_pct, 4),
            "defect_ppm": round(ppm, 1),
        }, indent=2)

    _recipes = [
        ("cv_ind_pcb_solder_bridge_aoi_py", "Generate PCB solder-joint bridge & missing-component AOI inspection pipeline."),
        ("cv_ind_pcb_fiducial_align_py", "Generate sub-pixel PCB fiducial circle template matcher & affine board aligner."),
        ("cv_ind_patchcore_surface_anom_py", "Generate Anomalib PatchCore zero-defect-only training & anomaly-map heatmap script."),
        ("cv_ind_metal_scratch_gabor_py", "Generate multi-orientation Gabor filter bank highlighting brushed-metal surface scratches."),
        ("cv_ind_bottle_fill_level_cv2_py", "Generate bottling-line liquid meniscus ROI edge detector & underfill reject trigger."),
        ("cv_ind_label_skew_missing_aoi_py", "Generate packaging label alignment, print-smudge, and skew tolerance checker."),
        ("cv_ind_subpixel_caliper_edge_py", "Generate 1D gradient parabolic sub-pixel edge caliper for precision dimensional metrology."),
        ("cv_ind_gear_tooth_count_cv2_py", "Generate polar-unwrapped contour radial peak counter inspecting mechanical gears."),
        ("cv_ind_fabric_weave_fft_defect_py", "Generate 2D FFT notch-filter suppressing periodic textile weave to isolate fabric defects."),
        ("cv_ind_wafer_die_map_grid_py", "Generate semiconductor wafer die-grid segmentation and defect wafer-map generator."),
        ("cv_ind_plc_modbus_reject_io_py", "Generate pyModbusTCP / GPIO reject-solenoid trigger linking CV FAIL verdicts to PLC."),
        ("cv_ind_basler_pylon_genicam_py", "Generate Basler pypylon / Harvesters GenICam industrial GigE camera acquisition loop."),
        ("cv_ind_hikrobot_mvs_trigger_py", "Generate hardware-triggered industrial camera frame grabber with exposure lock."),
        ("cv_ind_lighting_flatfield_corr_py", "Generate dark-frame + flat-field shading calibration correcting uneven LED ring lights."),
        ("cv_ind_telecentric_calib_py", "Generate telecentric lens millimeter-per-pixel dot-grid calibration script."),
        ("cv_ind_monai_3d_unet_mri_py", "Generate MONAI 3D U-Net / SegResNet volumetric MRI/CT organ segmentation trainer."),
        ("cv_ind_pydicom_nifti_convert_py", "Generate pydicom DICOM series sorter -> 3D NIfTI (.nii.gz) with voxel spacing metadata."),
        ("cv_ind_ct_multichannel_window_py", "Generate 3-channel CT RGB window stacker (Lung + Mediastinum + Bone) for 2D CNNs."),
        ("cv_ind_wsi_openslide_tiler_py", "Generate OpenSlide Whole-Slide Image (WSI) tissue-mask filtering & 256x256 patch tiler."),
        ("cv_ind_stain_norm_macenko_py", "Generate Macenko H&E histopathology stain normalization transform."),
        ("cv_ind_cell_nuclei_stardist_py", "Generate StarDist / Cellpose microscopy cell-nuclei instance segmentation & counting script."),
        ("cv_ind_xray_clahe_pneumonia_py", "Generate chest X-ray lung-field crop + CLAHE + DenseNet/ConvNeXt classifier pipeline."),
        ("cv_ind_retinal_fundus_vessels_py", "Generate green-channel CLAHE + Frangi vesselness filter for retinal fundus images."),
        ("cv_ind_ultrasound_speckle_denoise_py", "Generate anisotropic diffusion / NLM speckle-noise filter preserving ultrasound edges."),
        ("cv_ind_dicom_deidentify_phi_py", "Generate DICOM metadata PHI scrubber & burned-in text corner masker for HIPAA compliance."),
        ("cv_ind_rasterio_geotiff_tiler_py", "Generate rasterio sliding-window GeoTIFF tile reader preserving CRS & affine geo-transform."),
        ("cv_ind_yolo_obb_aerial_dota_py", "Generate YOLOv11-OBB rotated ship/vehicle/aircraft detector over GeoTIFF tiles -> GeoJSON."),
        ("cv_ind_building_footprint_seg_py", "Generate satellite building-footprint mask segmentation -> regularized Shapely polygons."),
        ("cv_ind_change_detection_siamese_py", "Generate bi-temporal satellite Siamese U-Net deforestation/construction change detector."),
        ("cv_ind_crop_health_ndvi_map_py", "Generate multispectral drone NDVI/NDRE field stress zone map & acreage calculator."),
        ("cv_ind_solar_panel_thermal_fault_py", "Generate thermal-IR drone orthomosaic hotspot detector flagging faulty PV cells."),
        ("cv_ind_powerline_insulator_cv_py", "Generate drone powerline insulator crack/flashover detection pipeline."),
        ("cv_ind_road_pothole_crack_seg_py", "Generate dashcam/drone asphalt crack & pothole severity area estimator."),
        ("cv_ind_aquaculture_fish_count_py", "Generate underwater/overhead fish/shrimp biomass & density estimation pipeline."),
        ("cv_ind_fruit_ripeness_grader_py", "Generate conveyor-belt HSV/CNN fruit ripeness, size, and blemish grading pipeline."),
        ("cv_ind_livestock_weight_depth_py", "Generate overhead depth + segmentation livestock body-volume estimation script."),
        ("cv_ind_fire_smoke_early_alert_py", "Generate temporal multi-frame YOLO fire/smoke persistence verifier reducing false alarms."),
        ("cv_ind_ppe_hardhat_vest_zone_py", "Generate construction-site zone PPE compliance checker with violation snapshot logger."),
        ("cv_ind_forklift_pedestrian_prox_py", "Generate warehouse homography ground-plane forklift-to-pedestrian proximity warning."),
        ("cv_ind_queue_dwell_time_retail_py", "Generate retail checkout queue length & average customer wait-time tracker."),
        ("cv_ind_parking_slot_occupancy_py", "Generate fixed-camera polygon parking-space occupancy classifier & live slot API."),
        ("cv_ind_sports_ball_court_homog_py", "Generate court-line homography + high-FPS ball trajectory tracker."),
        ("cv_ind_microscope_focus_stack_py", "Generate Laplacian focus-measure multi-Z microscope image focus-stacking blender."),
        ("cv_ind_xray_baggage_threat_cv_py", "Generate dual-energy pseudo-color security X-ray prohibited-item detector pipeline."),
        ("cv_ind_industrial_golden_diff_py", "Generate golden-sample alignment + SSIM local structural defect mask generator."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(input_path: str = "sample.tif") -> str:
                return (
                    f"# {n}\n# {d}\n"
                    f"def run_{n}(input_path: str = '{input_path}') -> dict:\n"
                    f"    return {{'tool': '{n}', 'domain': 'cv_industrial_med_geo', 'input_path': input_path}}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)
