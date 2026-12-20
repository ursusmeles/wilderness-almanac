import { Color } from 'three';

// Each renderer owns one set of colours. Existing materials and hexes built
// later share them, including after a style change or a cached fog swap.
export function createSurfaceLighting(profile) {
  const road = new Color(profile.road);
  const water = new Color(profile.water);
  const glints = { value: new Color(profile.glints) };
  return {
    setProfile(next) {
      road.set(next.road);
      water.set(next.water);
      glints.value.set(next.glints);
    },
    apply(material, role, state = 'visited') {
      if (state !== 'visited') return;
      if (role === 'road') material.emissive = road;
      if (role === 'water' || role === 'riverWater') {
        material.emissive = water;
        installReflections(material, glints);
      }
    },
  };
}

// World coordinates keep broken bands of reflected sky continuous across
// river mouths and stationary while panning. Use the existing water pass.
function installReflections(material, glints) {
  material.customProgramCacheKey = () => 'water-reflections-v1';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.skyTint = glints;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 worldWater;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        worldWater = (modelMatrix * vec4(transformed, 1.0)).xz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 worldWater;
        uniform vec3 skyTint;`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
        // Align the wavelets with the map camera's horizontal axis.
        vec2 coords = mat2(.839, .544, -.544, .839) * worldWater;
        float row = coords.y * 31.0;
        float rowRand = fract(sin(floor(row) * 73.42) * 1234.5);
        float band = sin(1.63 * coords.x + .62 * coords.y + sin(coords.y * 1.6) * .45);
        float part = coords.x * (1.9 + rowRand * 2.0) + rowRand * 530.0;
        float glitter = smoothstep(.34, .48, abs(fract(part) - .5))
          * (1.0 - smoothstep(.07, .31, abs(fract(row) - .5)));
        // Fade subpixel glints at distant zooms and soften them in shadow.
        glitter *= 1.0 - smoothstep(.65, 1.5, fwidth(row));
        float lit = smoothstep(0.0, .034, dot(reflectedLight.directDiffuse, vec3(.3, .5, .2)));
        float shimmer = smoothstep(.28, 1.0, band) * (.055 + glitter * rowRand * 1.3);
        outgoingLight += skyTint * shimmer * (.18 + .82 * lit);
        #include <opaque_fragment>`,
      );
  };
}
