import * as THREE from 'three';
import { randomFor } from '../generation/seed.js';

export function glowTiming(source, position) {
  const random = randomFor(
    source.tile.key,
    `${source.kind}:${position
      .toArray()
      .map((value) => value.toFixed(4))
      .join(',')}:glow`,
  );
  return { phase: random() * Math.PI * 2, rate: 0.65 + random() * 0.35 };
}

export const glowPulse = (time, { phase, rate }) => 0.7 + Math.sin(time * rate + phase) * 0.3;

export function addGlowTiming(geometry, { phase, rate, strength = 1 }) {
  const count = geometry.attributes.position.count;
  geometry.setAttribute(
    'glowPhase',
    new THREE.Float32BufferAttribute(new Float32Array(count).fill(phase), 1),
  );
  geometry.setAttribute(
    'glowRate',
    new THREE.Float32BufferAttribute(new Float32Array(count).fill(rate), 1),
  );
  geometry.setAttribute(
    'glowStrength',
    new THREE.Float32BufferAttribute(new Float32Array(count).fill(strength), 1),
  );
  return geometry;
}

// A pane samples the bright centre of the same radial texture as its halo.
// Both join the existing window batch and share the house's pulse.
export function addWindowGlows(source, timing, add) {
  for (const { position, angle, strength } of source.windows) {
    const halo = new THREE.PlaneGeometry(0.43, 0.4);
    const pane = new THREE.PlaneGeometry(0.055, 0.084);
    const uv = pane.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5, 0.5);
    for (const geometry of [halo, pane]) {
      geometry
        .rotateY(angle)
        .translate(...position)
        .applyMatrix4(source.matrix);
      addGlowTiming(geometry, { ...timing, strength: geometry === halo ? 0.72 : strength });
      add('warm:window', geometry, source.tile.key);
    }
  }
}

// Projected pools use horizontal distance. On a steep ridge the surface
// can fall far below the lamp while still directly underneath it.
export function attenuateSlopeGlow(geometry, height) {
  const { position, glowStrength } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const drop = Math.max(0, Math.abs(position.getY(i) - height) - 0.1);
    glowStrength.setX(i, glowStrength.getX(i) / (1 + drop * drop * 64));
  }
}

// Per-emitter timings survive merging, retaining six shared glow draw calls.
export function installGlowPulse(material, time) {
  material.customProgramCacheKey = () => 'feature-glow-pulse-v2';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.glowTime = time;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float glowTime;
        attribute float glowPhase;
        attribute float glowRate;
        attribute float glowStrength;
        varying float vGlowPulse;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vGlowPulse = (0.7 + sin(glowTime * glowRate + glowPhase) * 0.3) * glowStrength;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlowPulse;')
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.a *= vGlowPulse;',
      );
  };
}
