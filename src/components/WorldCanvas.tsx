import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { LANDMARKS, PUBLIC_GROVES, TIER_SPECS } from '../data/worldData';
import type {
  CropId,
  PlotSlot,
  Resident,
  SelectedEntity,
  TimeOfDay,
} from '../types/world';

interface WorldCanvasProps {
  plots: PlotSlot[];
  residents: Resident[];
  activeResidentId: string;
  controlMode: 'ai' | 'manual';
  timeOfDay: TimeOfDay;
  simSpeed: 0 | 1 | 3;
  focusTarget: { position: [number, number, number]; distance?: number; nonce: number } | null;
  livePositionsRef: React.MutableRefObject<Record<string, [number, number, number]>>;
  onSelectEntity: (entity: SelectedEntity) => void;
  onOpenRecruitForPlot: (plotId: string) => void;
}

interface ProjectedLabel {
  id: string;
  kind: 'resident' | 'landmark' | 'open_plot';
  x: number;
  y: number;
  visible: boolean;
  title: string;
  subtitle?: string;
  bubble?: string | null;
  accent?: string;
  isActive?: boolean;
  tierBadge?: string;
  entity: SelectedEntity;
  plotId?: string;
}

const BASE_URL = import.meta.env.BASE_URL;

const MODEL_PATHS = {
  island: `${BASE_URL}models/island_terrain.glb`,
  areca: `${BASE_URL}models/crop_areca.glb`,
  agarwood: `${BASE_URL}models/crop_agarwood.glb`,
  tea: `${BASE_URL}models/crop_tea.glb`,
  durian: `${BASE_URL}models/crop_durian.glb`,
  house_998: `${BASE_URL}models/house_998.glb`,
  house_9988: `${BASE_URL}models/house_9988.glb`,
  house_168888: `${BASE_URL}models/house_168888.glb`,
  bazaar: `${BASE_URL}models/bazaar_pavilion.glb`,
  dock: `${BASE_URL}models/dock_harbor.glb`,
  avatar: `${BASE_URL}models/resident_avatar.glb`,
} as const;

type ModelKey = keyof typeof MODEL_PATHS;

function prepareLoadedModel(root: THREE.Object3D): THREE.Group {
  const group = new THREE.Group();
  group.add(root);
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (mesh.material && !Array.isArray(mesh.material)) {
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (mat.emissive && (mat.emissive.r > 0 || mat.emissive.g > 0 || mat.emissive.b > 0)) {
          mat.emissiveIntensity = Math.max(mat.emissiveIntensity ?? 1, 1.35);
        }
      }
    }
  });
  return group;
}

export const WorldCanvas: React.FC<WorldCanvasProps> = ({
  plots,
  residents,
  activeResidentId,
  controlMode,
  timeOfDay,
  simSpeed,
  focusTarget,
  livePositionsRef,
  onSelectEntity,
  onOpenRecruitForPlot,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [labels, setLabels] = useState<ProjectedLabel[]>([]);

  // Latest props synced to refs for 60fps animation loop without tearing down WebGL scene
  const propsRef = useRef({
    plots,
    residents,
    activeResidentId,
    controlMode,
    timeOfDay,
    simSpeed,
    onSelectEntity,
    onOpenRecruitForPlot,
  });
  propsRef.current = {
    plots,
    residents,
    activeResidentId,
    controlMode,
    timeOfDay,
    simSpeed,
    onSelectEntity,
    onOpenRecruitForPlot,
  };

  // Internal scene object registries
  const sceneCtxRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    templates: Partial<Record<ModelKey, THREE.Group>>;
    terrainMeshes: THREE.Object3D[];
    plotsGroup: THREE.Group;
    residentsGroup: THREE.Group;
    residentMeshes: Map<string, { group: THREE.Group; ring: THREE.Mesh; phase: number; pos: THREE.Vector3 }>;
    openPlotBeacons: THREE.Mesh[];
    clickables: THREE.Object3D[];
    sampleTerrainY: (x: number, z: number, fallbackY?: number) => number;
    sunLight: THREE.DirectionalLight;
    hemiLight: THREE.HemisphereLight;
    ambientLight: THREE.AmbientLight;
    waterMesh: THREE.Mesh;
    fireflies: THREE.Points;
    flyTo: { target: THREE.Vector3; camPos: THREE.Vector3; active: boolean } | null;
    manualWalkTarget: THREE.Vector3 | null;
    syncDynamicPlots: () => void;
    syncDynamicResidents: () => void;
  } | null>(null);

  // Trigger camera fly-to whenever focusTarget changes
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx || !focusTarget) return;
    const [x, y, z] = focusTarget.position;
    const dist = focusTarget.distance ?? 20;
    const target = new THREE.Vector3(x, y + 1.5, z);
    const camPos = new THREE.Vector3(x + dist * 0.72, y + dist * 0.62, z + dist * 0.72);
    ctx.flyTo = { target, camPos, active: true };
  }, [focusTarget]);

  // Apply TimeOfDay lighting smoothly
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;
    const { scene, sunLight, hemiLight, ambientLight, waterMesh, fireflies } = ctx;
    const waterMat = waterMesh.material as THREE.MeshStandardMaterial;

    if (timeOfDay === 'day') {
      scene.background = new THREE.Color('#78c6e8');
      scene.fog = new THREE.FogExp2('#9ad7ee', 0.0042);
      sunLight.color.set('#fff5df');
      sunLight.intensity = 2.4;
      sunLight.position.set(42, 62, 34);
      hemiLight.color.set('#bce8ff');
      hemiLight.groundColor.set('#557845');
      hemiLight.intensity = 1.05;
      ambientLight.intensity = 0.35;
      waterMat.color.set('#1499ad');
      waterMat.emissive.set('#053542');
      waterMat.emissiveIntensity = 0.25;
      fireflies.visible = false;
    } else if (timeOfDay === 'sunset') {
      scene.background = new THREE.Color('#e08a58');
      scene.fog = new THREE.FogExp2('#e89c6a', 0.0052);
      sunLight.color.set('#ff9b4a');
      sunLight.intensity = 2.6;
      sunLight.position.set(-55, 22, 38);
      hemiLight.color.set('#ffb480');
      hemiLight.groundColor.set('#443038');
      hemiLight.intensity = 0.9;
      ambientLight.intensity = 0.3;
      waterMat.color.set('#1b6e82');
      waterMat.emissive.set('#4a2618');
      waterMat.emissiveIntensity = 0.35;
      fireflies.visible = true;
    } else {
      scene.background = new THREE.Color('#0c1b2e');
      scene.fog = new THREE.FogExp2('#10233a', 0.0062);
      sunLight.color.set('#8cb8ff');
      sunLight.intensity = 0.95;
      sunLight.position.set(-30, 50, -35);
      hemiLight.color.set('#284b78');
      hemiLight.groundColor.set('#0e1c24');
      hemiLight.intensity = 0.55;
      ambientLight.intensity = 0.28;
      waterMat.color.set('#0b3b52');
      waterMat.emissive.set('#041b2b');
      waterMat.emissiveIntensity = 0.45;
      fireflies.visible = true;
    }
  }, [timeOfDay]);

  // Sync plots whenever new residents are recruited!
  useEffect(() => {
    sceneCtxRef.current?.syncDynamicPlots();
  }, [plots]);

  // Sync residents whenever new residents join or colors/tiers update!
  useEffect(() => {
    sceneCtxRef.current?.syncDynamicResidents();
  }, [residents, activeResidentId]);

  // Main Three.js setup & asset loading
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#78c6e8');
    scene.fog = new THREE.FogExp2('#9ad7ee', 0.0042);

    const camera = new THREE.PerspectiveCamera(
      45,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.5,
      500
    );
    camera.position.set(42, 38, 54);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2.18;
    controls.minDistance = 8;
    controls.maxDistance = 135;
    controls.target.set(0, 2.4, 2);

    // Lighting
    const ambientLight = new THREE.AmbientLight('#ffffff', 0.35);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight('#bce8ff', '#557845', 1.05);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#fff5df', 2.4);
    sunLight.position.set(42, 62, 34);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 180;
    const d = 58;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    // Animated tropical ocean
    const waterGeo = new THREE.PlaneGeometry(420, 420, 48, 48);
    waterGeo.rotateX(-Math.PI / 2);
    const waterBaseY = new Float32Array(waterGeo.attributes.position.count);
    for (let i = 0; i < waterGeo.attributes.position.count; i++) {
      waterBaseY[i] = waterGeo.attributes.position.getY(i);
    }
    const waterMat = new THREE.MeshStandardMaterial({
      color: '#1499ad',
      roughness: 0.22,
      metalness: 0.14,
      emissive: '#053542',
      emissiveIntensity: 0.25,
      flatShading: true,
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = 0.0;
    waterMesh.receiveShadow = true;
    scene.add(waterMesh);

    // Turquoise shallow lagoon halo ring around island shoreline
    const lagoonRing = new THREE.Mesh(
      new THREE.RingGeometry(40, 56, 48),
      new THREE.MeshBasicMaterial({
        color: '#4de0d8',
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
      })
    );
    lagoonRing.rotation.x = -Math.PI / 2;
    lagoonRing.position.y = 0.04;
    scene.add(lagoonRing);

    // Stylized drifting tropical clouds
    const cloudsGroup = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.9,
      transparent: true,
      opacity: 0.85,
      flatShading: true,
    });
    const cloudConfigs = [
      { x: -38, y: 27, z: -28, s: 1.4 },
      { x: 24, y: 31, z: -36, s: 1.8 },
      { x: 46, y: 25, z: 14, s: 1.3 },
      { x: -46, y: 29, z: 22, s: 1.5 },
      { x: 6, y: 34, z: 38, s: 1.6 },
    ];
    cloudConfigs.forEach((c) => {
      const cg = new THREE.Group();
      const puffs = [
        [0, 0, 0, 2.4],
        [2.2, -0.3, 0.4, 1.7],
        [-2.1, -0.2, -0.3, 1.8],
        [0.8, 0.7, -0.5, 1.5],
      ];
      puffs.forEach(([px, py, pz, r]) => {
        const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), cloudMat);
        m.position.set(px, py, pz);
        m.scale.set(1.2, 0.55, 0.9);
        cg.add(m);
      });
      cg.position.set(c.x, c.y, c.z);
      cg.scale.setScalar(c.s);
      cloudsGroup.add(cg);
    });
    scene.add(cloudsGroup);

    // Glowing amber agarwood fireflies drifting above High Sanctuary Ridge (visible sunset/night)
    const fireflyCount = 48;
    const ffPos = new Float32Array(fireflyCount * 3);
    for (let i = 0; i < fireflyCount; i++) {
      ffPos[i * 3] = -10 + (Math.random() - 0.5) * 32;
      ffPos[i * 3 + 1] = 6.8 + Math.random() * 6.5;
      ffPos[i * 3 + 2] = -15 + (Math.random() - 0.5) * 26;
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
    const fireflies = new THREE.Points(
      ffGeo,
      new THREE.PointsMaterial({
        color: '#ffcf66',
        size: 0.55,
        transparent: true,
        opacity: 0.92,
      })
    );
    fireflies.visible = false;
    scene.add(fireflies);

    // Dynamic groups
    const staticWorldGroup = new THREE.Group();
    const plotsGroup = new THREE.Group();
    const residentsGroup = new THREE.Group();
    scene.add(staticWorldGroup, plotsGroup, residentsGroup);

    const templates: Partial<Record<ModelKey, THREE.Group>> = {};
    const terrainMeshes: THREE.Object3D[] = [];
    const residentMeshes = new Map<
      string,
      { group: THREE.Group; ring: THREE.Mesh; phase: number; pos: THREE.Vector3 }
    >();
    let openPlotBeacons: THREE.Mesh[] = [];
    let clickables: THREE.Object3D[] = [];

    const downRay = new THREE.Raycaster();
    const downDir = new THREE.Vector3(0, -1, 0);

    const sampleTerrainY = (x: number, z: number, fallbackY = 1.2): number => {
      if (terrainMeshes.length === 0) return fallbackY;
      downRay.set(new THREE.Vector3(x, 25, z), downDir);
      const hits = downRay.intersectObjects(terrainMeshes, true);
      if (hits.length > 0) {
        return Math.max(0.25, hits[0].point.y);
      }
      return fallbackY;
    };

    const syncDynamicPlots = () => {
      plotsGroup.clear();
      openPlotBeacons = [];

      const { plots: curPlots } = propsRef.current;
      for (const plot of curPlots) {
        const py = sampleTerrainY(plot.position[0], plot.position[2], plot.position[1]);
        const tierSpec = TIER_SPECS[plot.tier];

        if (plot.residentId) {
          // Occupied plot -> render Forma tier house!
          const modelKey: ModelKey =
            plot.tier === '168888'
              ? 'house_168888'
              : plot.tier === '9988'
                ? 'house_9988'
                : 'house_998';
          const tmpl = templates[modelKey];
          if (tmpl) {
            const house = tmpl.clone(true);
            house.position.set(plot.position[0], py, plot.position[2]);
            house.rotation.y = plot.rotationY;
            house.userData = { entity: { type: 'plot', id: plot.id } as SelectedEntity };
            plotsGroup.add(house);
          }

          // Render plot's assigned signature crops around the house
          for (const spot of plot.cropSpots) {
            const cropTmpl = templates[spot.crop];
            if (!cropTmpl) continue;
            const cx = plot.position[0] + spot.offset[0];
            const cz = plot.position[2] + spot.offset[1];
            const cy = sampleTerrainY(cx, cz, py);
            const cropObj = cropTmpl.clone(true);
            cropObj.position.set(cx, cy, cz);
            cropObj.rotation.y = (cx * 0.7 + cz * 0.3) % (Math.PI * 2);
            cropObj.userData = { entity: { type: 'crop', id: spot.crop } as SelectedEntity };
            plotsGroup.add(cropObj);
          }
        } else {
          // Open recruitment plot -> architectural boundary ring + floating diamond beacon
          const radius = plot.tier === '168888' ? 4.8 : plot.tier === '9988' ? 3.7 : 2.8;
          const ringMat = new THREE.MeshBasicMaterial({
            color: tierSpec.accentColor,
            transparent: true,
            opacity: 0.75,
            side: THREE.DoubleSide,
          });
          const ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.35, radius, 32), ringMat);
          ring.rotation.x = -Math.PI / 2;
          ring.position.set(plot.position[0], py + 0.08, plot.position[2]);
          ring.userData = {
            entity: { type: 'plot', id: plot.id } as SelectedEntity,
            openPlotId: plot.id,
          };
          plotsGroup.add(ring);

          const pad = new THREE.Mesh(
            new THREE.CircleGeometry(radius - 0.4, 32),
            new THREE.MeshBasicMaterial({
              color: tierSpec.accentColor,
              transparent: true,
              opacity: 0.16,
              side: THREE.DoubleSide,
            })
          );
          pad.rotation.x = -Math.PI / 2;
          pad.position.set(plot.position[0], py + 0.06, plot.position[2]);
          pad.userData = {
            entity: { type: 'plot', id: plot.id } as SelectedEntity,
            openPlotId: plot.id,
          };
          plotsGroup.add(pad);

          const beacon = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.62, 0),
            new THREE.MeshStandardMaterial({
              color: tierSpec.accentColor,
              emissive: tierSpec.accentColor,
              emissiveIntensity: 0.9,
              roughness: 0.2,
              metalness: 0.4,
            })
          );
          beacon.position.set(plot.position[0], py + 2.3, plot.position[2]);
          beacon.userData = {
            entity: { type: 'plot', id: plot.id } as SelectedEntity,
            openPlotId: plot.id,
            baseY: py + 2.3,
          };
          plotsGroup.add(beacon);
          openPlotBeacons.push(beacon);
        }
      }

      rebuildClickables();
    };

    const syncDynamicResidents = () => {
      const { residents: curResidents, activeResidentId: curActiveId } = propsRef.current;
      const avatarTmpl = templates.avatar;
      if (!avatarTmpl) return;

      const aliveIds = new Set(curResidents.map((r) => r.id));
      for (const [id, entry] of residentMeshes.entries()) {
        if (!aliveIds.has(id)) {
          residentsGroup.remove(entry.group);
          residentMeshes.delete(id);
        }
      }

      curResidents.forEach((res, idx) => {
        let entry = residentMeshes.get(res.id);
        if (!entry) {
          const group = new THREE.Group();
          const avatar = avatarTmpl.clone(true);
          // Customize tunic and hat colors per digital twin resident
          avatar.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const m = obj as THREE.Mesh;
              const mat = (m.material as THREE.MeshStandardMaterial).clone();
              if (mat.name === 'avatar_tunic') {
                mat.color.set(res.tunicColor);
              } else if (mat.name === 'avatar_hat') {
                mat.color.set(res.hatColor);
              } else if (mat.name === 'avatar_badge') {
                mat.color.set(TIER_SPECS[res.tier].accentColor);
                mat.emissive.set(TIER_SPECS[res.tier].accentColor);
                mat.emissiveIntensity = 0.5;
              }
              m.material = mat;
            }
          });
          avatar.scale.setScalar(1.22);
          group.add(avatar);

          const ring = new THREE.Mesh(
            new THREE.RingGeometry(0.62, 0.88, 24),
            new THREE.MeshBasicMaterial({
              color: TIER_SPECS[res.tier].accentColor,
              transparent: true,
              opacity: 0.7,
              side: THREE.DoubleSide,
            })
          );
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = 0.08;
          group.add(ring);

          const startPos = livePositionsRef.current[res.id] ?? res.position;
          const sy = sampleTerrainY(startPos[0], startPos[2], startPos[1]);
          const pos = new THREE.Vector3(startPos[0], sy, startPos[2]);
          group.position.copy(pos);
          group.userData = { entity: { type: 'resident', id: res.id } as SelectedEntity };

          residentsGroup.add(group);
          entry = { group, ring, phase: idx * 1.4, pos };
          residentMeshes.set(res.id, entry);
        }

        // Highlight active resident ring
        const isActive = res.id === curActiveId;
        const rMat = entry.ring.material as THREE.MeshBasicMaterial;
        rMat.opacity = isActive ? 0.95 : 0.35;
        entry.ring.scale.setScalar(isActive ? 1.28 : 0.9);
      });

      rebuildClickables();
    };

    const rebuildClickables = () => {
      clickables = [...plotsGroup.children, ...residentsGroup.children, ...staticWorldGroup.children];
    };

    // Load all 11 Forma GLB models in parallel!
    const loader = new GLTFLoader();
    const keys = Object.keys(MODEL_PATHS) as ModelKey[];
    let loadedCount = 0;

    Promise.all(
      keys.map(
        (key) =>
          new Promise<void>((resolve) => {
            loader.load(
              MODEL_PATHS[key],
              (gltf) => {
                templates[key] = prepareLoadedModel(gltf.scene);
                loadedCount++;
                setLoadingProgress(Math.round((loadedCount / keys.length) * 100));
                resolve();
              },
              undefined,
              (err) => {
                console.error(`Failed loading ${MODEL_PATHS[key]}`, err);
                loadedCount++;
                setLoadingProgress(Math.round((loadedCount / keys.length) * 100));
                resolve();
              }
            );
          })
      )
    ).then(() => {
      // 1. Place Forma-generated Island Terrain
      if (templates.island) {
        const islandObj = templates.island.clone(true);
        scene.add(islandObj);
        terrainMeshes.push(islandObj);
      }

      // 2. Place Central Bazaar Pavilion Landmark
      if (templates.bazaar) {
        const [bx, , bz] = LANDMARKS.bazaar.position;
        const by = sampleTerrainY(bx, bz, 1.2);
        const bazaar = templates.bazaar.clone(true);
        bazaar.position.set(bx, by, bz);
        bazaar.userData = { entity: { type: 'landmark', id: 'bazaar' } as SelectedEntity };
        staticWorldGroup.add(bazaar);
      }

      // 3. Place Cold-Chain Delivery Harbor & Sailboat
      if (templates.dock) {
        const [dx, dy, dz] = LANDMARKS.harbor.position;
        const dock = templates.dock.clone(true);
        dock.position.set(dx, dy, dz);
        dock.rotation.y = 0.16;
        dock.userData = { entity: { type: 'landmark', id: 'harbor' } as SelectedEntity };
        staticWorldGroup.add(dock);
      }

      // 4. Populate Public Hainan Crop Groves (槟榔林, 高山茶园, 树熟榴莲园, 千年沉香古林)
      for (const grove of PUBLIC_GROVES) {
        const tmpl = templates[grove.crop];
        if (!tmpl) continue;
        const [gx, fallbackY, gz] = grove.position;
        const gy = sampleTerrainY(gx, gz, fallbackY);
        const tree = tmpl.clone(true);
        tree.position.set(gx, gy, gz);
        if (grove.scale) tree.scale.setScalar(grove.scale);
        if (grove.rotationY) tree.rotation.y = grove.rotationY;
        tree.userData = { entity: { type: 'crop', id: grove.crop } as SelectedEntity };
        staticWorldGroup.add(tree);
      }

      syncDynamicPlots();
      syncDynamicResidents();
      setLoaded(true);
    });

    // Expose context to hooks
    sceneCtxRef.current = {
      scene,
      camera,
      controls,
      templates,
      terrainMeshes,
      plotsGroup,
      residentsGroup,
      residentMeshes,
      openPlotBeacons,
      clickables,
      sampleTerrainY,
      sunLight,
      hemiLight,
      ambientLight,
      waterMesh,
      fireflies,
      flyTo: null,
      manualWalkTarget: null,
      syncDynamicPlots,
      syncDynamicResidents,
    };

    // Keyboard WASD / Arrows for Manual Takeover Mode
    const keysDown = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement &&
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)
      ) {
        return;
      }
      keysDown.add(e.code);
      if (sceneCtxRef.current) sceneCtxRef.current.manualWalkTarget = null;
    };
    const onKeyUp = (e: KeyboardEvent) => keysDown.delete(e.code);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // Pointer click raycasting (distinguish drag vs click)
    const pointerRay = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
      if (sceneCtxRef.current?.flyTo) {
        sceneCtxRef.current.flyTo.active = false;
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      pointerRay.setFromCamera(pointerNdc, camera);

      // Shift+Click in manual mode -> walk directly to terrain point!
      if (propsRef.current.controlMode === 'manual' && e.shiftKey && terrainMeshes.length > 0) {
        const tHits = pointerRay.intersectObjects(terrainMeshes, true);
        if (tHits.length > 0 && sceneCtxRef.current) {
          sceneCtxRef.current.manualWalkTarget = tHits[0].point.clone();
          return;
        }
      }

      const hits = pointerRay.intersectObjects(clickables, true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj && !obj.userData?.entity) {
          obj = obj.parent;
        }
        if (obj?.userData?.openPlotId) {
          propsRef.current.onOpenRecruitForPlot(obj.userData.openPlotId as string);
          return;
        }
        if (obj?.userData?.entity) {
          propsRef.current.onSelectEntity(obj.userData.entity as SelectedEntity);
          return;
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Resize observer
    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // 60fps animation loop
    const clock = new THREE.Clock();
    const projVec = new THREE.Vector3();
    const camForward = new THREE.Vector3();
    const camRight = new THREE.Vector3();
    const moveVec = new THREE.Vector3();
    let frameCount = 0;
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      const { residents: curResidents, activeResidentId: curActiveId, controlMode: curMode, simSpeed: curSpeed, plots: curPlots } =
        propsRef.current;

      // 1. Animate ocean waves subtly
      const wPos = waterGeo.attributes.position;
      for (let i = 0; i < wPos.count; i++) {
        const vx = wPos.getX(i);
        const vz = wPos.getZ(i);
        const wave = Math.sin(vx * 0.08 + elapsed * 1.3) * 0.14 + Math.cos(vz * 0.09 + elapsed * 1.0) * 0.12;
        wPos.setY(i, waterBaseY[i] + wave);
      }
      wPos.needsUpdate = true;

      // 2. Drift tropical clouds gently
      cloudsGroup.children.forEach((c, idx) => {
        c.position.x += dt * (0.45 + idx * 0.08);
        if (c.position.x > 75) c.position.x = -75;
      });

      // 3. Spin & bob open recruitment beacons
      openPlotBeacons.forEach((b, i) => {
        b.rotation.y = elapsed * 1.4 + i;
        b.position.y = (b.userData.baseY as number) + Math.sin(elapsed * 2.4 + i) * 0.35;
      });

      // 4. Gently pulse fireflies above Agarwood ridge
      if (fireflies.visible) {
        fireflies.rotation.y = Math.sin(elapsed * 0.15) * 0.08;
      }

      // 5. Move living digital twin residents (AI autopilot + Manual WASD takeover!)
      const speedMul = curSpeed === 0 ? 0 : curSpeed === 3 ? 2.2 : 1.0;

      for (const res of curResidents) {
        const entry = residentMeshes.get(res.id);
        if (!entry) continue;

        let isMoving = false;
        let dx = 0;
        let dz = 0;

        if (curMode === 'manual' && res.id === curActiveId) {
          camera.getWorldDirection(camForward);
          camForward.y = 0;
          if (camForward.lengthSq() > 0.0001) camForward.normalize();
          camRight.crossVectors(camForward, THREE.Object3D.DEFAULT_UP).normalize();

          moveVec.set(0, 0, 0);
          if (keysDown.has('KeyW') || keysDown.has('ArrowUp')) moveVec.add(camForward);
          if (keysDown.has('KeyS') || keysDown.has('ArrowDown')) moveVec.sub(camForward);
          if (keysDown.has('KeyD') || keysDown.has('ArrowRight')) moveVec.add(camRight);
          if (keysDown.has('KeyA') || keysDown.has('ArrowLeft')) moveVec.sub(camRight);

          if (moveVec.lengthSq() > 0.001) {
            moveVec.normalize().multiplyScalar(8.5 * dt);
            dx = moveVec.x;
            dz = moveVec.z;
            isMoving = true;
          } else if (sceneCtxRef.current?.manualWalkTarget) {
            const mt = sceneCtxRef.current.manualWalkTarget;
            const toX = mt.x - entry.pos.x;
            const toZ = mt.z - entry.pos.z;
            const dist = Math.hypot(toX, toZ);
            if (dist > 0.45) {
              const step = Math.min(dist, 7.5 * dt);
              dx = (toX / dist) * step;
              dz = (toZ / dist) * step;
              isMoving = true;
            } else {
              sceneCtxRef.current.manualWalkTarget = null;
            }
          }

          if (isMoving) {
            const nx = entry.pos.x + dx;
            const nz = entry.pos.z + dz;
            if (Math.hypot(nx, nz) < 39.5) {
              entry.pos.x = nx;
              entry.pos.z = nz;
              entry.pos.y = sampleTerrainY(nx, nz, entry.pos.y);
            }
          }

          // Smooth third-person follow target in manual mode
          const desiredTarget = new THREE.Vector3(entry.pos.x, entry.pos.y + 1.8, entry.pos.z);
          controls.target.lerp(desiredTarget, 0.09);
        } else if (speedMul > 0) {
          const [tx, , tz] = res.targetPosition;
          const toX = tx - entry.pos.x;
          const toZ = tz - entry.pos.z;
          const dist = Math.hypot(toX, toZ);
          if (dist > 0.55) {
            const step = Math.min(dist, 2.8 * speedMul * dt);
            dx = (toX / dist) * step;
            dz = (toZ / dist) * step;
            entry.pos.x += dx;
            entry.pos.z += dz;
            entry.pos.y = sampleTerrainY(entry.pos.x, entry.pos.z, entry.pos.y);
            isMoving = true;
          }
        }

        // Update mesh transform + bouncy stylized walk gait
        entry.group.position.x = entry.pos.x;
        entry.group.position.z = entry.pos.z;
        if (isMoving) {
          const walkBob = Math.abs(Math.sin(elapsed * 9.0 + entry.phase)) * 0.16;
          entry.group.position.y = entry.pos.y + walkBob;
          const targetYaw = Math.atan2(dx, dz);
          entry.group.rotation.y = targetYaw;
        } else {
          entry.group.position.y = entry.pos.y + Math.sin(elapsed * 2.2 + entry.phase) * 0.03;
        }

        livePositionsRef.current[res.id] = [entry.pos.x, entry.pos.y, entry.pos.z];
      }

      // 6. Smooth camera fly-to transition
      const flyTo = sceneCtxRef.current?.flyTo;
      if (flyTo && flyTo.active) {
        controls.target.lerp(flyTo.target, 0.08);
        camera.position.lerp(flyTo.camPos, 0.08);
        if (camera.position.distanceTo(flyTo.camPos) < 0.35) {
          flyTo.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      // 7. Project 3D HTML overlay labels every 3 frames with HUD safe-zone culling & anti-overlap
      frameCount++;
      if (frameCount % 3 === 0) {
        const w = container.clientWidth;
        const h = container.clientHeight;
        const rawCandidates: Array<ProjectedLabel & { dist: number; priority: number }> = [];

        const projectPoint = (wx: number, wy: number, wz: number) => {
          projVec.set(wx, wy, wz);
          const dist = camera.position.distanceTo(projVec);
          projVec.project(camera);
          const x = (projVec.x * 0.5 + 0.5) * w;
          const y = (-projVec.y * 0.5 + 0.5) * h;
          const inViewport = projVec.z < 1 && x > 40 && x < w - 40 && y > 78 && y < h - 92;
          // Avoid overlapping top-left resident card and right-hand log drawer
          const inLeftHud = x < 342 && y < 375;
          const inRightHud = x > w - 356 && y < h - 90;
          return {
            x,
            y,
            visible: inViewport && !inLeftHud && !inRightHud,
            dist,
          };
        };

        // Living digital twin residents (highest priority)
        curResidents.forEach((res) => {
          const entry = residentMeshes.get(res.id);
          if (!entry) return;
          const p = projectPoint(entry.pos.x, entry.pos.y + 2.75, entry.pos.z);
          if (p.visible && p.dist < 95) {
            const isActive = res.id === curActiveId;
            rawCandidates.push({
              id: `res-${res.id}`,
              kind: 'resident',
              x: p.x,
              y: p.y,
              visible: true,
              title: res.name,
              tierBadge: `¥${TIER_SPECS[res.tier].price.toLocaleString()}`,
              bubble: res.speechBubble,
              accent: TIER_SPECS[res.tier].accentColor,
              isActive,
              entity: { type: 'resident', id: res.id },
              dist: p.dist,
              priority: isActive ? 100 : 80 - p.dist * 0.2,
            });
          }
        });

        // Landmarks
        (Object.values(LANDMARKS) as Array<(typeof LANDMARKS)[keyof typeof LANDMARKS]>).forEach((lm) => {
          const ly = lm.id === 'harbor' ? 5.8 : lm.id === 'bazaar' ? 8.8 : 8.2;
          const p = projectPoint(lm.position[0], ly, lm.position[2]);
          if (p.visible && p.dist < 135) {
            rawCandidates.push({
              id: `lm-${lm.id}`,
              kind: 'landmark',
              x: p.x,
              y: p.y,
              visible: true,
              title: lm.name,
              entity: { type: 'landmark', id: lm.id },
              dist: p.dist,
              priority: 70,
            });
          }
        });

        // Open recruitment plots
        curPlots
          .filter((pl) => !pl.residentId)
          .forEach((pl) => {
            const py = sampleTerrainY(pl.position[0], pl.position[2], pl.position[1]);
            const p = projectPoint(pl.position[0], py + 3.6, pl.position[2]);
            if (p.visible && p.dist < 105) {
              const t = TIER_SPECS[pl.tier];
              rawCandidates.push({
                id: `open-${pl.id}`,
                kind: 'open_plot',
                x: p.x,
                y: p.y,
                visible: true,
                title: `招收 ${t.badge}`,
                subtitle: pl.name,
                accent: t.accentColor,
                entity: { type: 'plot', id: pl.id },
                plotId: pl.id,
                dist: p.dist,
                priority: 55 - p.dist * 0.1,
              });
            }
          });

        // Sort by priority & greedily declutter overlapping 2D labels + cap speech bubbles to max 2
        rawCandidates.sort((a, b) => b.priority - a.priority);
        const placed: ProjectedLabel[] = [];
        let bubblesShown = 0;

        for (const cand of rawCandidates) {
          const collides = placed.some(
            (p) => Math.abs(p.x - cand.x) < 124 && Math.abs(p.y - cand.y) < 34
          );
          if (collides) continue;

          if (cand.kind === 'resident') {
            const allowBubble = Boolean(cand.bubble) && (cand.isActive || (cand.dist < 46 && bubblesShown < 2));
            if (allowBubble) bubblesShown++;
            cand.bubble = allowBubble ? cand.bubble : null;
          }
          placed.push(cand);
        }

        setLabels(placed);
      }
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      renderer.dispose();
      sceneCtxRef.current = null;
    };
  }, [livePositionsRef]);

  return (
    <div className="world-viewport">
      <div ref={containerRef} className="world-canvas-host" />

      {/* Projected 3D Labels Overlay */}
      <div className="world-labels-layer" aria-hidden={!loaded}>
        {labels.map((lb) => {
          if (lb.kind === 'landmark') {
            return (
              <button
                key={lb.id}
                type="button"
                className="pin-landmark"
                style={{ transform: `translate(-50%, -100%) translate(${lb.x}px, ${lb.y}px)` }}
                onClick={() => onSelectEntity(lb.entity)}
              >
                <span className="pin-dot" />
                <span>{lb.title}</span>
              </button>
            );
          }

          if (lb.kind === 'open_plot') {
            return (
              <button
                key={lb.id}
                type="button"
                className="pin-open-plot"
                style={{
                  transform: `translate(-50%, -100%) translate(${lb.x}px, ${lb.y}px)`,
                  borderColor: lb.accent,
                }}
                onClick={() => lb.plotId && onOpenRecruitForPlot(lb.plotId)}
              >
                <span className="pin-open-badge" style={{ background: lb.accent }}>
                  + {lb.title}
                </span>
              </button>
            );
          }

          return (
            <div
              key={lb.id}
              className={`pin-resident-wrap ${lb.isActive ? 'is-active' : ''}`}
              style={{ transform: `translate(-50%, -100%) translate(${lb.x}px, ${lb.y}px)` }}
            >
              {lb.bubble && <div className="pin-speech-bubble">{lb.bubble}</div>}
              <button
                type="button"
                className="pin-resident-tag"
                style={{ borderColor: lb.isActive ? '#ffcf56' : lb.accent }}
                onClick={() => onSelectEntity(lb.entity)}
              >
                <span className="pin-tier-pill" style={{ background: lb.accent }}>
                  {lb.tierBadge}
                </span>
                <span className="pin-res-name">{lb.title}</span>
              </button>
            </div>
          );
        })}
      </div>

      {/* Initial GLB Loading Curtain */}
      {!loaded && (
        <div className="world-loader">
          <div className="loader-card">
            <div className="loader-title">正在装载 Forma 琼崖三维农业生态世界…</div>
            <div className="loader-bar">
              <div className="loader-fill" style={{ width: `${loadingProgress}%` }} />
            </div>
            <div className="loader-sub">
              纯 Rust Headless 引擎生成 11 组 PBR 水密模型 ({loadingProgress}%)
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
