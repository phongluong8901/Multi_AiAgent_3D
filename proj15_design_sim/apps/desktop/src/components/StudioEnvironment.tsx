import { useEffect } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

interface StudioEnvironmentProps {
  isLightBg?: boolean;
  shadowExtent?: number;
  shadowMapSize?: number;
}

/**
 * Offline procedural PBR studio lighting using Three.js RoomEnvironment + PMREMGenerator.
 * Zero external HDR downloads required.
 */
export function StudioEnvironment({
  isLightBg = false,
  shadowExtent = 350,
  shadowMapSize = 1024,
}: StudioEnvironmentProps) {
  const { gl, scene } = useThree();

  useEffect(() => {
    const prevEnv = scene.environment;
    const prevToneMapping = gl.toneMapping;
    const prevExposure = gl.toneMappingExposure;

    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = isLightBg ? 1.04 : 1.12;

    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const envRT = pmrem.fromScene(room, 0.04);
    scene.environment = envRT.texture;

    return () => {
      scene.environment = prevEnv;
      gl.toneMapping = prevToneMapping;
      gl.toneMappingExposure = prevExposure;
      envRT.dispose();
      room.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, isLightBg]);

  return (
    <>
      <hemisphereLight
        args={[
          isLightBg ? "#f8fafc" : "#dbeafe",
          isLightBg ? "#cbd5e1" : "#0f172a",
          isLightBg ? 0.65 : 0.45,
        ]}
      />
      <directionalLight
        position={[shadowExtent * 0.9, -shadowExtent * 0.75, shadowExtent * 1.4]}
        intensity={isLightBg ? 1.25 : 1.35}
        castShadow
        shadow-mapSize-width={shadowMapSize}
        shadow-mapSize-height={shadowMapSize}
        shadow-bias={-0.0004}
        shadow-camera-left={-shadowExtent}
        shadow-camera-right={shadowExtent}
        shadow-camera-top={shadowExtent}
        shadow-camera-bottom={-shadowExtent}
        shadow-camera-near={10}
        shadow-camera-far={shadowExtent * 4}
      />
      <directionalLight
        position={[-shadowExtent * 0.85, shadowExtent * 0.9, shadowExtent * 0.55]}
        intensity={isLightBg ? 0.5 : 0.72}
        color="#a5c8ff"
      />
      {/* Crisp back-rim light for metallic chamfer & edge separation */}
      <directionalLight
        position={[0, shadowExtent * 1.15, shadowExtent * 0.45]}
        intensity={isLightBg ? 0.35 : 0.58}
        color="#e2e8f0"
      />
    </>
  );
}
