"use client";

// 새해 스노우볼 유리 안에 떠오르는 작은 풍등. 크리스마스의 떠다니는 빛 알갱이(GlowDust) 대신 그립니다. (이민정)
//  - 손톱만 한 종이 등이 양 둘레의 아래쪽에서 천천히 떠올라, 위로 가며 작아지고 사라진 뒤 다시 아래에서 떠오릅니다.
//  - 종이는 아래 노랑 → 위 다홍으로 물들고 반투명해서 배경처럼 은은합니다. 양 앞을 지날 때는 더 옅어지고, 크기는 큰 것 · 작은 것이 섞여 있습니다. 불빛이 조금씩 일렁이고, 둘레에 옅은 빛 번짐이 있습니다.
//  - 움직임 줄이기(still): 떠오르지 않고 제자리에 떠 있습니다.
// 모델 파일 없이 코드로 만든 도형입니다 (위가 조금 넓은 종이 등 모양의 회전체).
// 좌표는 스노우볼 모델과 같습니다: 유리 구의 가운데가 (0, 0.55, 0), 안쪽 반지름 약 0.86. 양은 가운데 둘레 반지름 0.4 안쪽입니다.

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

const COUNT = 18;
const CENTER_Y = 0.55;
const INSIDE = 0.84; // 등이 닿을 수 있는 유리 안쪽
const LOW = 0.36; // 떠오르기 시작하는 높이 (마당보다 조금 위)
const HIGH = 1.32; // 이 높이쯤에서 사라짐
const SIZE = 0.06; // 등 높이 (유리 지름의 약 3.5%)
// 종이 등의 옆모습 (반지름, 높이): 아래 입구 → 위로 갈수록 넓어지는 몸통 → 살짝 둥근 윗면. 높이 1 기준.
// 키보다 너비가 조금 작은 사다리꼴이라 진짜 풍등처럼 보입니다 (길쭉한 타원이면 옥수수처럼 보임)
const PROFILE: [number, number][] = [
  [0.28, -0.42],
  [0.33, -0.2],
  [0.4, 0.1],
  [0.44, 0.32],
  [0.42, 0.4],
  [0.3, 0.45],
  [0.0, 0.47],
];
// 종이 색: 아래(불빛 가까이)는 노랑, 위로 갈수록 다홍
const BOTTOM = new THREE.Color("#ffd36b");
const TOP = new THREE.Color("#ff6a3a");
const OPACITY = 0.48; // 배경처럼 은은하게 비치는 정도
// 양 앞을 지날 때 더 옅게: 카메라에서 양 쪽으로 그은 선에 가까운 등일수록 이만큼까지 옅어짐
const SHEEP = new THREE.Vector3(0, 0.6, -0.14); // 양 몸의 가운데 (모델 좌표)
const SHEEP_R = 0.42; // 양 몸의 반지름쯤
const IN_FRONT_FADE = 0.3;
const GLOW = new THREE.Color("#ffa04a");

type Lantern = { angle: number; radius: number; period: number; offset: number; sway: number; spin: number; scale: number };

function seededRandom(seed: number) {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return value / 2147483647;
  };
}

export default function SkyLanterns({ still = false }: { still?: boolean }) {
  const bodies = useRef<THREE.InstancedMesh>(null);
  const halo = useRef<THREE.Points>(null);
  const height = useThree((state) => state.size.height);

  const lanterns = useMemo<Lantern[]>(() => {
    const random = seededRandom(2027);
    return Array.from({ length: COUNT }, (_, i) => ({
      angle: (i / COUNT) * Math.PI * 2 + random() * 0.4,
      radius: 0.5 + random() * 0.24, // 양 바깥 둘레
      period: 18 + random() * 10, // 아래에서 위까지 걸리는 시간(초)
      offset: random(),
      sway: random() * Math.PI * 2,
      spin: random() * Math.PI * 2,
      // 크기: 절반쯤은 기본 크기, 나머지는 조금 작게 섞음
      scale: i % 2 ? 0.55 + random() * 0.15 : 0.9 + random() * 0.2,
    }));
  }, []);

  const geometry = useMemo(() => {
    const shape = new THREE.LatheGeometry(
      PROFILE.map(([r, y]) => new THREE.Vector2(r * SIZE, y * SIZE)),
      14,
    );
    shape.computeVertexNormals();
    // 높이에 따라 노랑 → 다홍 (꼭짓점 색)
    const heights = shape.getAttribute("position");
    const colors = new Float32Array(heights.count * 3);
    const color = new THREE.Color();
    for (let i = 0; i < heights.count; i++) {
      const t = THREE.MathUtils.clamp((heights.getY(i) / SIZE + 0.42) / 0.89, 0, 1);
      color.copy(BOTTOM).lerp(TOP, t * t * (3 - 2 * t));
      colors.set([color.r, color.g, color.b], i * 3);
    }
    shape.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    // 등마다의 투명도 (양 앞을 지날 때 옅게). useFrame 에서 바꿉니다
    shape.setAttribute("aFade", new THREE.InstancedBufferAttribute(new Float32Array(COUNT).fill(1), 1));
    return shape;
  }, []);
  // 종이는 스스로 빛나는 색 (빛을 받지 않아도 밝음), 반투명. 등마다의 밝기는 instanceColor 로 일렁입니다
  const material = useMemo(() => {
    const paper = new THREE.MeshBasicMaterial({ color: "#ffffff", vertexColors: true, transparent: true, opacity: OPACITY, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    paper.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float aFade;\nvarying float vFade;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFade = aFade;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vFade;")
        .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.a *= vFade;");
    };
    return paper;
  }, []);

  const haloGeometry = useMemo(() => {
    const buffer = new THREE.BufferGeometry();
    buffer.setAttribute("position", new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3));
    buffer.setAttribute("aAlpha", new THREE.BufferAttribute(new Float32Array(COUNT), 1));
    return buffer;
  }, []);
  const haloMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uHeight: { value: 800 }, uColor: { value: GLOW } },
        vertexShader: /* glsl */ `
          attribute float aAlpha;
          uniform float uHeight;
          varying float vAlpha;
          void main() {
            vec4 view = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * view;
            float modelScale = length(modelViewMatrix[0].xyz);
            gl_PointSize = 0.2 * modelScale * projectionMatrix[1][1] * uHeight / (-view.z);
            vAlpha = aAlpha;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          varying float vAlpha;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            if (d > 1.0 || vAlpha < 0.01) discard;
            float glow = pow(1.0 - d, 2.2);
            gl_FragColor = vec4(uColor, glow * vAlpha * 0.26);
            #include <colorspace_fragment>
          }
        `,
      }),
    [],
  );

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
      haloGeometry.dispose();
      haloMaterial.dispose();
    },
    [geometry, material, haloGeometry, haloMaterial],
  );

  const matrix = useMemo(() => new THREE.Matrix4(), []);
  const position = useMemo(() => new THREE.Vector3(), []);
  const turn = useMemo(() => new THREE.Quaternion(), []);
  const scale = useMemo(() => new THREE.Vector3(), []);
  const tint = useMemo(() => new THREE.Color(), []);
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const eye = useMemo(() => new THREE.Vector3(), []);
  const toSheep = useMemo(() => new THREE.Vector3(), []);
  const toLantern = useMemo(() => new THREE.Vector3(), []);
  const inverse = useMemo(() => new THREE.Matrix4(), []);

  useFrame(({ clock, camera }) => {
    const mesh = bodies.current;
    const points = halo.current;
    if (!mesh || !points) return;
    (points.material as THREE.ShaderMaterial).uniforms.uHeight.value = height;
    const time = clock.elapsedTime;
    const halos = points.geometry.getAttribute("position") as THREE.BufferAttribute;
    const alphas = points.geometry.getAttribute("aAlpha") as THREE.BufferAttribute;
    const fades = mesh.geometry.getAttribute("aFade") as THREE.BufferAttribute;
    // 카메라 자리를 모델 좌표로 (스노우볼이 돌고 커져도 맞게)
    eye.copy(camera.position).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
    toSheep.copy(SHEEP).sub(eye);
    const sheepDistance = toSheep.length();
    toSheep.normalize();
    lanterns.forEach((lantern, i) => {
      // 0 = 아래에서 막 떠오름 ~ 1 = 위에서 사라짐. 움직임 줄이기에서는 저마다 다른 높이에 멈춰 있음
      const rise = still ? 0.25 + 0.5 * lantern.offset : (time / lantern.period + lantern.offset) % 1;
      const y = LOW + (HIGH - LOW) * rise;
      // 떠오르며 아주 천천히 양 둘레를 돌고, 바람에 살짝 흔들립니다
      const angle = lantern.angle + (still ? 0 : rise * 0.6);
      const sway = still ? 0 : Math.sin(time * 0.6 + lantern.sway) * 0.025;
      const radius = lantern.radius + sway;
      position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      // 아래에서 서서히 나타나고 위에서 서서히 작아지며 사라짐. 유리 가까이 가면 함께 사라짐
      const room = INSIDE - Math.hypot(radius, y - CENTER_Y);
      const show =
        THREE.MathUtils.smoothstep(rise, 0, 0.12) * (1 - THREE.MathUtils.smoothstep(rise, 0.72, 1)) * THREE.MathUtils.smoothstep(room, 0, 0.07);
      turn.setFromAxisAngle(up, lantern.spin + (still ? 0 : time * 0.15));
      scale.setScalar(lantern.scale * Math.max(show, 0.0001));
      matrix.compose(position, turn, scale);
      mesh.setMatrixAt(i, matrix);
      // 안쪽 불빛이 일렁임
      const flicker = still ? 1 : 0.85 + 0.15 * Math.sin(time * 7.3 + lantern.sway * 3) * Math.sin(time * 3.1 + lantern.spin);
      mesh.setColorAt(i, tint.setScalar(flicker));
      // 양 앞에 있는지: 카메라 → 양 가운데 선에서 떨어진 거리와, 양보다 카메라 쪽에 있는지
      toLantern.copy(position).sub(eye);
      const along = toLantern.dot(toSheep);
      const off = toLantern.addScaledVector(toSheep, -along).length();
      const front = (1 - THREE.MathUtils.smoothstep(off, SHEEP_R * 0.7, SHEEP_R * 1.15)) * (1 - THREE.MathUtils.smoothstep(along, sheepDistance - 0.25, sheepDistance + 0.05));
      const fade = 1 - (1 - IN_FRONT_FADE) * front;
      fades.setX(i, fade);
      halos.setXYZ(i, position.x, position.y, position.z);
      alphas.setX(i, show * flicker * fade);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    halos.needsUpdate = true;
    alphas.needsUpdate = true;
    fades.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh ref={bodies} args={[geometry, material, COUNT]} frustumCulled={false} />
      <points ref={halo} geometry={haloGeometry} material={haloMaterial} frustumCulled={false} />
    </group>
  );
}
