/** three.js primitives for a Frame. Imported by the Expo lab and by the Remotion composition. */
import type {} from "@react-three/fiber";
import { Quaternion, Vector3 } from "three";
import type { Arrow, Frame, Node3, Rod } from "./frame";

const UP = new Vector3(0, 1, 0);

function orient(from: number[], to: number[]) {
  const direction = new Vector3(to[0]! - from[0]!, to[1]! - from[1]!, to[2]! - from[2]!);
  const length = direction.length();
  const quaternion = new Quaternion().setFromUnitVectors(UP, direction.normalize());
  const middle: [number, number, number] = [(from[0]! + to[0]!) / 2, (from[1]! + to[1]!) / 2, (from[2]! + to[2]!) / 2];
  return { length, quaternion, middle };
}

function Body({ node, selected }: { node: Node3; selected: boolean }) {
  return (
    <mesh position={node.position} rotation={[0, 0, node.rotationZ ?? 0]} scale={node.size}>
      {node.shape === "sphere" && <sphereGeometry args={[1, 24, 16]} />}
      {node.shape === "box" && <boxGeometry args={[1, 1, 1]} />}
      {node.shape === "cylinder" && <cylinderGeometry args={[1, 1, 1, 20]} />}
      <meshStandardMaterial color={node.color} roughness={0.55} emissive={selected ? "#6366f1" : "#000000"} emissiveIntensity={0.6} />
    </mesh>
  );
}

function Stick({ rod }: { rod: Rod }) {
  const { length, quaternion, middle } = orient(rod.from, rod.to);
  if (length < 1e-4) return null;
  return (
    <mesh position={middle} quaternion={quaternion}>
      <cylinderGeometry args={[rod.radius, rod.radius, length, 8]} />
      <meshStandardMaterial color={rod.color} />
    </mesh>
  );
}

function VectorArrow({ arrow }: { arrow: Arrow }) {
  const { length, quaternion } = orient(arrow.from, arrow.to);
  if (length < 0.15) return null;
  const head = Math.min(0.6, length * 0.35);
  const at = (k: number) => arrow.from.map((v, i) => v + (arrow.to[i]! - v) * k) as [number, number, number];
  return (
    <>
      <Stick rod={{ id: arrow.id, from: arrow.from, to: at(1 - head / length), radius: 0.08, color: arrow.color }} />
      <mesh position={at(1 - head / length / 2)} quaternion={quaternion}>
        <coneGeometry args={[head * 0.45, head, 12]} />
        <meshStandardMaterial color={arrow.color} />
      </mesh>
    </>
  );
}

export function SceneContents({ frame, vectors = true, selected = null }: { frame: Frame; vectors?: boolean; selected?: string | null }) {
  return (
    <>
      <ambientLight intensity={1.1} />
      <directionalLight position={[8, 14, 10]} intensity={1.8} />
      {frame.nodes.map((n) => <Body key={n.id} node={n} selected={selected === n.id} />)}
      {frame.rods.map((r) => <Stick key={r.id} rod={r} />)}
      {vectors && frame.arrows.map((a) => <VectorArrow key={a.id} arrow={a} />)}
    </>
  );
}
