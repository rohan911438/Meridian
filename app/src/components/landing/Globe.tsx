"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

const R = 1.6;

// Corridors Meridian serves first. [lat, lon]
const CITIES = {
  nyc: [40.71, -74.0],
  sf: [37.77, -122.42],
  mex: [19.43, -99.13],
  sao: [-23.55, -46.63],
  lagos: [6.52, 3.38],
  frankfurt: [50.11, 8.68],
} as const;

const ARCS: [keyof typeof CITIES, keyof typeof CITIES, string][] = [
  ["nyc", "mex", "#5EEAD4"],
  ["sf", "mex", "#5EEAD4"],
  ["nyc", "sao", "#FBBF24"],
  ["nyc", "frankfurt", "#A78BFA"],
  ["frankfurt", "lagos", "#60A5FA"],
  ["sao", "lagos", "#60A5FA"],
];

function toVec(lat: number, lon: number, r = R) {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
}

function DotSphere() {
  const geo = useMemo(() => {
    const n = 2600;
    const pos = new Float32Array(n * 3);
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = 1 - (i / (n - 1)) * 2;
      const rad = Math.sqrt(1 - y * y);
      const t = golden * i;
      pos.set([Math.cos(t) * rad * R, y * R, Math.sin(t) * rad * R], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);
  return (
    <points geometry={geo}>
      <pointsMaterial size={0.012} color="#9fb4d8" transparent opacity={0.55} sizeAttenuation />
    </points>
  );
}

function Meridians() {
  const lines = useMemo(() => {
    const out: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 12; k++) {
      const lon = (k / 12) * 360;
      const pts: THREE.Vector3[] = [];
      for (let lat = -90; lat <= 90; lat += 3) pts.push(toVec(lat, lon, R * 1.002));
      out.push(new THREE.BufferGeometry().setFromPoints(pts));
    }
    const eq: THREE.Vector3[] = [];
    for (let lon = 0; lon <= 360; lon += 3) eq.push(toVec(0, lon, R * 1.002));
    out.push(new THREE.BufferGeometry().setFromPoints(eq));
    return out;
  }, []);
  return (
    <group>
      {lines.map((g, i) => (
        // @ts-expect-error r3f line element
        <line key={i} geometry={g}>
          <lineBasicMaterial color={i === 12 ? "#5EEAD4" : "#3b4a66"} transparent opacity={i === 12 ? 0.35 : 0.22} />
        </line>
      ))}
    </group>
  );
}

function Arc({ from, to, color, delay }: { from: THREE.Vector3; to: THREE.Vector3; color: string; delay: number }) {
  const ref = useRef<THREE.Line>(null);
  const pulse = useRef<THREE.Mesh>(null);
  const { geometry, curve, count } = useMemo(() => {
    const mid = from.clone().add(to).multiplyScalar(0.5);
    const lift = 1 + from.distanceTo(to) * 0.35;
    mid.normalize().multiplyScalar(R * lift);
    const c = new THREE.QuadraticBezierCurve3(from, mid, to);
    const pts = c.getPoints(80);
    return { geometry: new THREE.BufferGeometry().setFromPoints(pts), curve: c, count: pts.length };
  }, [from, to]);

  useFrame(({ clock }) => {
    const t = ((clock.getElapsedTime() * 0.32 + delay) % 1.6) / 1.6;
    const head = Math.min(1, t * 1.6);
    const tail = Math.max(0, t * 1.6 - 0.6);
    geometry.setDrawRange(Math.floor(tail * count), Math.max(2, Math.floor((head - tail) * count)));
    if (pulse.current) {
      pulse.current.position.copy(curve.getPoint(head));
      pulse.current.visible = head < 1;
    }
  });

  return (
    <group>
      {/* @ts-expect-error r3f line element */}
      <line ref={ref} geometry={geometry}>
        <lineBasicMaterial color={color} transparent opacity={0.95} />
      </line>
      <mesh ref={pulse}>
        <sphereGeometry args={[0.022, 12, 12]} />
        <meshBasicMaterial color={color} />
      </mesh>
    </group>
  );
}

function City({ pos, color }: { pos: THREE.Vector3; color: string }) {
  const ring = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ring.current) return;
    const s = 1 + ((clock.getElapsedTime() * 0.8) % 1) * 2.2;
    ring.current.scale.setScalar(s);
    (ring.current.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - (s - 1) / 2.2);
  });
  const q = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), pos.clone().normalize()), [pos]);
  return (
    <group position={pos} quaternion={q}>
      <mesh>
        <circleGeometry args={[0.026, 24]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <mesh ref={ring}>
        <ringGeometry args={[0.03, 0.036, 32]} />
        <meshBasicMaterial color={color} transparent opacity={0.6} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function Scene() {
  const group = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (group.current) group.current.rotation.y += dt * 0.06;
  });
  const v = (k: keyof typeof CITIES) => toVec(CITIES[k][0], CITIES[k][1]);
  return (
    <group ref={group} rotation={[0.35, 2.2, 0]}>
      <mesh>
        <sphereGeometry args={[R * 0.995, 64, 64]} />
        <meshBasicMaterial color="#070a12" />
      </mesh>
      <DotSphere />
      <Meridians />
      {ARCS.map(([a, b, c], i) => (
        <Arc key={i} from={v(a)} to={v(b)} color={c} delay={i * 0.27} />
      ))}
      {Object.keys(CITIES).map((k) => (
        <City key={k} pos={v(k as keyof typeof CITIES)} color="#e8fffb" />
      ))}
    </group>
  );
}

export default function Globe() {
  // Render only while the globe is on screen and the tab is visible. It used to redraw every frame forever,
  // which on machines without GPU acceleration (WebGL emulated on the CPU) made the whole page scroll slowly.
  const wrap = useRef<HTMLDivElement>(null);
  const [onScreen, setOnScreen] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { rootMargin: "100px" });
    io.observe(el);
    const vis = () => setTabVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", vis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", vis);
    };
  }, []);
  return (
    <div ref={wrap} className="h-full w-full">
      <Canvas
        frameloop={onScreen && tabVisible ? "always" : "never"}
        camera={{ position: [0, 0, 5.2], fov: 42 }}
        dpr={[1, 1.5]}
        gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
      >
        <Scene />
      </Canvas>
    </div>
  );
}
