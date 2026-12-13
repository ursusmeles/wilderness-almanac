import test from 'node:test';
import assert from 'node:assert/strict';
import { heroScenePlugin } from '../tools/hero-scene-plugin.mjs';
import { createMapMaterials } from '../src/rendering/map-materials.js';
import { createMapMeshes } from '../src/rendering/map-meshes.js';

for (const name of ['hero', 'footer']) {
  test(`${name} builds all trees from its own packed atlas, repainting only at Night boundaries`, async () => {
    const plugin = heroScenePlugin();
    const source = plugin.load(plugin.resolveId(`virtual:${name}-scene`));
    const { default: scene } = await import('data:text/javascript,' + encodeURIComponent(source));
    const registry = createMapMaterials(scene.foliageKeys);
    const meshes = createMapMeshes(registry, { artStyle: 'pixelart' });
    try {
      registry.setPalette(scene.palette);
      meshes.setMap(scene.layout);
      for (const [family, keys] of Object.entries(scene.foliageKeys)) {
        if (!keys.length) continue;
        const atlas = registry.foliage[family]();
        assert.equal(atlas.crowns.size, keys.length * 2);
        for (const key of keys) {
          assert.ok(atlas.crowns.has(key));
          assert.ok(atlas.crowns.has(key + ':far'));
        }
      }
      const texture = registry.pixelMaterial(0, 0).map;
      const version = texture.version;
      for (const time of ['dawn', 'day', 'dusk']) registry.setTimeOfDay(time);
      assert.equal(texture.version, version);
      registry.setTimeOfDay('night');
      assert.equal(texture.version, version + 1);
      registry.setTimeOfDay('night');
      assert.equal(texture.version, version + 1);
      registry.setTimeOfDay('dawn');
      assert.equal(texture.version, version + 2);
      registry.setPalette(scene.palette);
      assert.equal(texture.version, version + 3);
    } finally {
      meshes.dispose();
      registry.dispose();
    }
  });
}
