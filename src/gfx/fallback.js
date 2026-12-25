// 그림을 불러오지 못했을 때 쓰는 도형 포켓몬(외부 파일 없이 기본 도형으로 조립).
import * as THREE from 'three';
import { TYPE_COLORS } from '../creatures.js';

// 절차적 도형 캐릭터(스프라이트 미지원 종 또는 이미지 로드 실패 시 폴백)
export function buildFallback(def) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: def.colors.body, roughness: 0.55, metalness: 0.05 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: def.colors.belly, roughness: 0.6 });
  const accentMat = new THREE.MeshStandardMaterial({ color: def.colors.accent, roughness: 0.5 });
  const mats = [bodyMat];

  // 몸통
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.9, 32, 24), bodyMat);
  body.scale.set(1, 1.12, 0.95);
  body.position.y = 1.0;
  body.castShadow = true;
  g.add(body);

  // 배 패치
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.6, 24, 18), bellyMat);
  belly.scale.set(0.85, 1.0, 0.5);
  belly.position.set(0, 0.92, 0.62);
  g.add(belly);

  // 발
  for (const sx of [-0.42, 0.42]) {
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), bodyMat);
    foot.scale.set(1, 0.7, 1.2);
    foot.position.set(sx, 0.22, 0.18);
    foot.castShadow = true;
    g.add(foot);
  }
  // 팔
  const arms = [];
  for (const sx of [-0.86, 0.86]) {
    const arm = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), bodyMat);
    arm.scale.set(0.8, 1.1, 0.8);
    arm.position.set(sx, 1.0, 0.18);
    g.add(arm);
    arms.push(arm);
  }

  // 눈
  const eyes = [];
  for (const sx of [-0.32, 0.32]) {
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 14),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }));
    white.scale.set(1, 1.25, 0.6);
    white.position.set(sx, 1.28, 0.72);
    g.add(white);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10),
      new THREE.MeshStandardMaterial({ color: 0x16181f }));
    pupil.position.set(sx, 1.28, 0.86);
    g.add(pupil);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff }));
    shine.position.set(sx + 0.03, 1.34, 0.92);
    g.add(shine);
    eyes.push(white, pupil, shine);
  }

  // 볼터치
  for (const sx of [-0.55, 0.55]) {
    const cheek = new THREE.Mesh(new THREE.CircleGeometry(0.13, 16),
      new THREE.MeshBasicMaterial({ color: 0xff7a9c }));
    cheek.position.set(sx, 1.06, 0.74);
    cheek.lookAt(sx * 2, 1.06, 3);
    g.add(cheek);
  }

  // 타입별 부속
  addFeatures(g, def, { bodyMat, accentMat, bellyMat, mats });

  g.traverse((o) => { if (o.isMesh) o.castShadow = o.castShadow || false; });
  g.userData = {
    def, eyes, arms, mats,
    baseY: 0, phase: Math.random() * Math.PI * 2,
    blink: 0, nextBlink: 2 + Math.random() * 3,
    flash: 0,
  };
  g.scale.setScalar(def.scale || 1);
  return g;
}

function addFeatures(g, def, { bodyMat, accentMat, mats }) {
  const F = def.features || [];
  const acc = accentMat;
  if (F.includes('boltEars')) {
    for (const sx of [-0.45, 0.45]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.9, 4), acc);
      ear.position.set(sx, 2.0, 0);
      ear.rotation.z = sx > 0 ? -0.3 : 0.3;
      ear.rotation.y = Math.PI / 4;
      ear.castShadow = true;
      g.add(ear);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 4),
        new THREE.MeshStandardMaterial({ color: 0x2b2b2b }));
      tip.position.set(sx, 2.45, 0);
      tip.rotation.copy(ear.rotation);
      g.add(tip);
    }
  }
  if (F.includes('roundEars')) {
    for (const sx of [-0.55, 0.55]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), bodyMat);
      ear.position.set(sx, 1.85, 0);
      ear.castShadow = true;
      g.add(ear);
    }
  }
  if (F.includes('flameTail')) {
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.9, 12),
      new THREE.MeshStandardMaterial({ color: TYPE_COLORS.fire, emissive: 0xff5500, emissiveIntensity: 0.8 }));
    flame.position.set(0, 1.0, -0.85);
    flame.rotation.x = -0.5;
    g.add(flame);
    g.userData && (g.userData.flame = flame);
  }
  if (F.includes('finBack')) {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.8, 3), acc);
    fin.position.set(0, 1.7, -0.45);
    fin.rotation.x = 0.2;
    g.add(fin);
  }
  if (F.includes('leafHead')) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.4), acc);
    stem.position.set(0, 2.0, 0);
    g.add(stem);
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8),
      new THREE.MeshStandardMaterial({ color: 0x7be05a }));
    leaf.scale.set(0.4, 0.1, 1.0);
    leaf.position.set(0, 2.25, 0.1);
    leaf.rotation.x = -0.4;
    g.add(leaf);
  }
  if (F.includes('spikeBack')) {
    for (const z of [-0.3, 0.1, 0.5]) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.5, 8), acc);
      spike.position.set(0, 1.75 - Math.abs(z) * 0.3, z - 0.3);
      spike.castShadow = true;
      g.add(spike);
    }
  }
  if (F.includes('hornSmall')) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.4, 8), acc);
    horn.position.set(0, 2.0, 0.1);
    g.add(horn);
  }
  if (F.includes('bubbleCheek')) {
    for (const sx of [-0.7, 0.7]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }));
      b.position.set(sx, 1.0, 0.5);
      g.add(b);
    }
  }
  if (F.includes('cheeks')) {
    for (const sx of [-0.62, 0.62]) {
      const c = new THREE.Mesh(new THREE.CircleGeometry(0.16, 16),
        new THREE.MeshBasicMaterial({ color: 0xff5060 }));
      c.position.set(sx, 0.98, 0.72);
      c.lookAt(sx * 2, 0.98, 3);
      g.add(c);
    }
  }
}
