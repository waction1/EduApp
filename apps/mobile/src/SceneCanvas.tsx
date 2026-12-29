import type { Camera } from "@danesh/shared";
import { Canvas, useThree } from "@react-three/fiber/native";
import { useLayoutEffect, type ReactNode } from "react";

function Rig({ camera }: { camera: Camera }) {
  const three = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    three.position.set(...camera.position);
    three.lookAt(...camera.target);
    invalidate();
  }, [camera, three, invalidate]);
  return null;
}

export default function SceneCanvas({ camera, background, children }: { camera: Camera; background: string; children: ReactNode }) {
  return (
    <Canvas frameloop="demand" camera={{ fov: 45, near: 0.1, far: 1000 }}>
      <color attach="background" args={[background]} />
      <Rig camera={camera} />
      {children}
    </Canvas>
  );
}
