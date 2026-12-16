// @ts-check
import * as THREE from 'three';
import { createMapMaterials } from './map-materials.js';
import { createMapMeshes } from './map-meshes.js';
import { createMapBuilds } from './map-builds.js';
import { createMapPicker } from './map-picking.js';
import { createMapControls } from './map-controls.js';
import { createAmbientLoop } from './ambient-motion.js';
import { createPartyToken } from './party-token.js';
import { createPartyPiece } from './party-piece.js';
import { PARTY_STYLES } from '../application/party-token.js';
import { createPartyKeyHints } from './party-key-hints.js';
import { createDaylight } from './daylight.js';
import { createFeatureLighting } from './feature-lighting.js';
import { DAYLIGHT } from '../application/time-of-day.js';
import { mapArtStyle } from '../application/map-art-style.js';

/**
 * Coordinate scene resources and an interchangeable map-build lifetime owner.
 * @param {HTMLElement} host
 * @param {import('./map-renderer-types.js').RendererOptions} [options]
 */
export function createMapRenderer(
  host,
  {
    onSelect = () => {},
    onDeselect,
    onHover = () => {},
    onPartyMove,
    onPartySelect,
    onMapFrame,
    motion = true,
    touchMultiSelect = false,
    navigation = true,
    background = null,
    transparent = false,
    groundShadow = true,
    shadowSize,
    foliageKeys,
    snapshotOnly = false,
    artStyle = 'low-poly',
    createBuilds = createMapBuilds,
  } = {},
) {
  artStyle = mapArtStyle(artStyle);
  const loading = /** @type {HTMLElement | null} */ (host.querySelector('#hp-loading'));
  const hasLoadingBackdrop = Boolean(loading?.querySelector('.hp-map-skeleton'));
  /** @type {THREE.WebGLRenderer} */
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: transparent,
      preserveDrawingBuffer: snapshotOnly,
      powerPreference: 'default',
    });
  } catch (error) {
    if (loading) loading.textContent = 'This preview needs WebGL support.';
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.autoClear = false;
  // Snapshots can precede the first frame, which normally installs the clear alpha.
  if (transparent) renderer.setClearAlpha(0);
  host.append(renderer.domElement);
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.tabIndex = 0;
  renderer.domElement.setAttribute(
    'aria-label',
    'Interactive isometric hex map. Arrow keys jump two hexes; + and − zoom. Select a hex or the party with the map dropdown. With the party selected, Q W E and A S D move it to adjacent hexes. Drag to pan or move the party; scroll, pinch, or double-tap and slide to zoom.',
  );
  const scene = new THREE.Scene();
  const daylight = createDaylight(scene, { shadowSize });
  // The sun and its shadow camera are fixed while the view pans/zooms.
  daylight.sun.shadow.autoUpdate = false;
  let shadowTime = NaN,
    frame = 0,
    needsRender = true,
    suspended = false,
    disposed = false;
  const featureLighting = createFeatureLighting(scene);
  /** @type {keyof typeof DAYLIGHT} */
  let dayMode = 'day';
  const shadowFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(100, 100),
    new THREE.ShadowMaterial({ opacity: 0.17 }),
  );
  shadowFloor.rotation.x = -Math.PI / 2;
  // Tile bases end at y=0; a lower catcher makes their shadows appear detached.
  shadowFloor.position.y = -0.001;
  shadowFloor.receiveShadow = true;
  shadowFloor.visible = groundShadow;
  scene.add(shadowFloor);
  const palette = createMapMaterials(foliageKeys);
  let backgroundColor = background;
  function updateBackground() {
    scene.background = transparent
      ? null
      : new THREE.Color(backgroundColor ?? palette.background());
  }
  const meshes = createMapMeshes(palette, { artStyle });
  // The mesh group holds only build records; the stage also frames previews.
  const stage = new THREE.Group();
  stage.add(meshes.group);
  scene.add(stage);
  /** @type {import('./map-renderer-types.js').MapBuilds} */
  let builds;
  /** @type {Pick<import('./incremental-map-builds.js').BuildContext, 'build' | 'buildSteps' | 'show' | 'release'>} */
  const buildOptions = {
    build(layout, style, context) {
      const steps = buildOptions.buildSteps(layout, style, context);
      let result = steps.next();
      while (!result.done) result = steps.next();
      return result.value;
    },
    *buildSteps(layout, style, context = layout) {
      const map = yield* meshes.buildSteps(layout, { artStyle: style });
      const lighting = featureLighting.build(map.lightSources, context, { artStyle: style });
      return { map, lighting, picker: null };
    },
    show(record) {
      meshes.show(record?.map ?? null);
      featureLighting.show(record?.lighting ?? null);
    },
    release(record) {
      meshes.release(record.map);
      featureLighting.release(record.lighting);
    },
  };
  // The picker derives from the shown record and is kept with it.
  /** @returns {import('./map-renderer-types.js').Picker} */
  function picker() {
    const record = builds?.active();
    return record ? (record.picker ??= createMapPicker([record.map.root])) : createMapPicker([]);
  }
  const party = onPartyMove
    ? createPartyToken({
        host,
        draw,
        onMove: onPartyMove,
        onSelect: onPartySelect,
        artStyle,
        motionEnabled: () => renderer.domElement.dataset.motion === 'ambient',
      })
    : null;
  const keyHints = onPartyMove ? createPartyKeyHints(host) : null;
  // The overlay consumes each projected coordinate before projecting the next.
  const projection = new THREE.Vector3();
  /** @type {import('./map-renderer-types.js').ProjectPoint} */
  const project = (x, y, z) => projection.set(x, y, z).project(controls.camera);
  /** @type {string | undefined} */
  let partyKey;
  let showPartyKeys = false;
  /** @type {ReturnType<typeof createPartyPiece> | null | undefined} */
  let previewPiece;
  const controls = createMapControls({
    host,
    renderer,
    scene,
    map: stage,
    cells: meshes.cells,
    picker,
    materials: palette.materials,
    draw,
    requestHover: queueFrame,
    onSelect,
    onDeselect,
    touchMultiSelect,
    navigation,
    onHover,
    party,
  });
  let retiringPixelStyle = false;
  builds = createBuilds({
    ...buildOptions,
    renderer,
    scene,
    camera: controls.camera,
    resize: controls.resize,
    featureLighting,
    draw,
    onCommit(pending) {
      if (!pending && retiringPixelStyle) {
        retiringPixelStyle = false;
        palette.releasePixelMaterials();
      }
      daylight.sun.shadow.needsUpdate = true;
      controls.refreshPicking();
      draw();
    },
  });
  // Input, token animation and ambient motion may all request the same frame.
  function draw() {
    needsRender = true;
    queueFrame();
  }
  function queueFrame() {
    if (!frame && !disposed && !suspended && !snapshotOnly)
      frame = requestAnimationFrame(renderNow);
  }
  function renderNow() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (disposed || suspended) return;
    const now = performance.now();
    const moving = controls.advanceFocus(now);
    if (builds.tick?.(now)) {
      needsRender = true;
      daylight.sun.shadow.needsUpdate = true;
    }
    // Pick the latest pointer position before painting, without a second RAF.
    const hoverChanged = controls.updateHover();
    if (!needsRender && !hoverChanged) return;
    needsRender = false;
    if (shadowTime !== palette.ambientTime.value) {
      daylight.sun.shadow.needsUpdate = true;
      shadowTime = palette.ambientTime.value;
    }
    renderer.domElement.dataset.zoom = String(controls.camera.zoom);
    featureLighting.update(palette.ambientTime.value, controls.camera);
    shadowFloor.material.depthWrite = !builds.animating?.();
    controls.applyBufferSize();
    renderer.clear();
    renderer.render(scene, controls.camera);
    party?.render(renderer, controls.camera);
    keyHints?.render(controls.camera);
    onMapFrame?.(controls.camera, meshes.cells, project, controls.partyLanding());
    builds.afterRender?.(performance.now());
    // The full grid stays until terrain settles. Retire only the slow-load
    // caption and recovery link once the first mounted chunk has drawn.
    if (loading?.hasAttribute('data-awaiting-terrain') && builds.active()?.map.root.children.length)
      loading.dispatchEvent(new Event('terrainready'));
    if (
      loading &&
      !host.closest('[data-loading]') &&
      !builds.animating?.() &&
      renderer.domElement.dataset.renderState !== 'building'
    )
      loading.hidden = true;
    if (moving || builds.animating?.()) draw();
  }
  const ambientLoop = createAmbientLoop({
    renderer,
    ambientTime: palette.ambientTime,
    draw,
    motion,
  });
  if (loading && !hasLoadingBackdrop) loading.hidden = true;
  return {
    setMotion: ambientLoop.setMotion,
    /** @param {THREE.ColorRepresentation | null} value */
    setBackground(value) {
      backgroundColor = value;
      updateBackground();
      draw();
    },
    setFrameInsets: controls.setFrameInsets,
    /** @param {string} value */
    setTimeOfDay(value) {
      builds.finishTransitions?.();
      dayMode = daylight.setMode(value);
      palette.setTimeOfDay(dayMode);
      featureLighting.setMode(dayMode);
      party?.setTimeOfDay(dayMode);
      shadowFloor.material.opacity = DAYLIGHT[dayMode].shadowOpacity;
      updateBackground();
      renderer.domElement.dataset.timeOfDay = dayMode;
      draw();
      return dayMode;
    },
    /**
     * @param {import('./incremental-map-builds.js').Tile[]} layout
     * @param {import('./map-renderer-types.js').RefreshOptions & {source?: import('./incremental-map-builds.js').Tile[], artStyle?: string, initialKey?: string, scope?: object}} [options]
     */
    setMap(layout, options) {
      const previousStyle = artStyle;
      artStyle = mapArtStyle(options?.artStyle ?? artStyle);
      previewPiece?.group.removeFromParent();
      previewPiece?.dispose();
      previewPiece = null;
      if (options?.resetView) party?.deselect();
      // A fog projection names its source layout so the source build is kept.
      // A style swap may still have mounted pixel chunks until the last commit.
      if (artStyle === 'pixelart') retiringPixelStyle = false;
      else if (previousStyle === 'pixelart') retiringPixelStyle = true;
      builds.show(layout, options?.source ?? layout, artStyle, options?.initialKey, options?.scope);
      if (retiringPixelStyle && !builds.flush) {
        retiringPixelStyle = false;
        palette.releasePixelMaterials();
      }
      party?.setArtStyle(artStyle);
      renderer.domElement.dataset.artStyle = artStyle;
      daylight.sun.shadow.needsUpdate = true;
      controls.refresh(options);
    },
    pauseBuild: builds.pause,
    suspend() {
      if (suspended || disposed) return;
      // Closing the gate first also catches draws requested by cleanup itself.
      suspended = true;
      cancelAnimationFrame(frame);
      frame = 0;
      ambientLoop.setMotion(false);
      controls.cancelInteraction();
      // The token and key hints share the mutable cells array with the map.
      party?.clear();
      partyKey = undefined;
      keyHints?.set(undefined, [], false);
      // Cancels the chunk scheduler and releases both source and fog records.
      builds.clear();
    },
    /** Resume only at commit, immediately before installing the new map.
     * @param {boolean} enabled
     */
    resume(enabled) {
      suspended = false;
      ambientLoop.setMotion(enabled);
    },
    cancelInteraction: controls.cancelInteraction,
    select: controls.select,
    focus: controls.focus,
    setSelection: controls.setSelection,
    /** @param {import('./map-renderer-types.js').PartyToken} token @param {import('./map-renderer-types.js').PaletteSeeds} seeds */
    setParty(token, seeds) {
      partyKey = token.key;
      keyHints?.set(partyKey, meshes.cells, showPartyKeys);
      party?.set(token, meshes.cells, seeds);
    },
    /** @param {boolean} visible */
    setPartyKeys(visible) {
      if (showPartyKeys === visible) return;
      showPartyKeys = visible;
      keyHints?.set(partyKey, meshes.cells, visible);
      draw();
    },
    isInteracting: controls.isInteracting,
    /** @param {boolean} selected */
    setPartySelected: (selected) => party?.setSelected(selected),
    /** @param {string} style @param {string} color @param {string} [styleOfArt] */
    setPartyPiece(style, color, styleOfArt = 'low-poly') {
      const previousStyle = artStyle;
      artStyle = mapArtStyle(styleOfArt);
      previewPiece?.group.removeFromParent();
      previewPiece?.dispose();
      builds.clear();
      if (previousStyle === 'pixelart' && artStyle !== previousStyle)
        palette.releasePixelMaterials();
      previewPiece = createPartyPiece(PARTY_STYLES.indexOf(style), color, artStyle);
      stage.add(previewPiece.group);
      daylight.sun.shadow.needsUpdate = true;
      controls.refresh({ resetView: true, fitContent: true });
    },
    startPinch: controls.startPinch,
    zoom: controls.zoom,
    pan: controls.pan,
    /** The offscreen renderer keeps its buffer intact across the async read.
     * @param {AbortSignal} signal
     */
    async previewBlob(signal) {
      if (!snapshotOnly || signal.aborted || disposed) return null;
      needsRender = true;
      renderNow();
      // Avoid draining the main map's GPU backlog in a synchronous PNG read.
      const gl = /** @type {WebGL2RenderingContext} */ (renderer.getContext());
      const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (fence) {
        try {
          gl.flush();
          while (
            !disposed &&
            !signal.aborted &&
            gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED
          )
            await new Promise((resolve) => requestAnimationFrame(resolve));
        } finally {
          gl.deleteSync(fence);
        }
      }
      if (disposed || signal.aborted) return null;
      return new Promise(
        /** @param {(value: Blob | null) => void} resolve */ (resolve) =>
          renderer.domElement.toBlob(resolve, 'image/png'),
      );
    },
    /** Composite the CSS background for campaign exports, without changing the live canvas.
     * @param {{opaque?: boolean}} [options]
     */
    snapshot({ opaque = false } = {}) {
      builds.flush?.();
      needsRender = true;
      renderNow();
      if (!opaque || !transparent) return renderer.domElement.toDataURL('image/png');
      const image = document.createElement('canvas');
      image.width = renderer.domElement.width;
      image.height = renderer.domElement.height;
      const context = image.getContext('2d', { alpha: false });
      if (!context) throw new Error('Unable to create the map snapshot.');
      context.fillStyle = new THREE.Color(backgroundColor ?? palette.background()).getStyle();
      context.fillRect(0, 0, image.width, image.height);
      context.drawImage(renderer.domElement, 0, 0);
      return image.toDataURL('image/png');
    },
    /** @param {import('./map-renderer-types.js').PaletteSeeds} seeds */
    setPalette(seeds) {
      builds.finishTransitions?.();
      palette.setPalette(seeds);
      updateBackground();
      draw();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      ambientLoop.dispose();
      party?.dispose();
      keyHints?.dispose();
      previewPiece?.group.removeFromParent();
      previewPiece?.dispose();
      if (builds.dispose) builds.dispose();
      else builds.clear();
      controls.dispose();
      meshes.dispose();
      featureLighting.dispose();
      daylight.dispose();
      palette.dispose();
      shadowFloor.geometry.dispose();
      shadowFloor.material.dispose();
      scene.clear();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
