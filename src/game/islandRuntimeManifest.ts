import * as THREE from 'three';

export interface RuntimeAnchor {
  id: string;
  type: string;
  x: number;
  z: number;
}

export interface RuntimeEntity {
  id: string;
  type: string;
  position: { x: number; y?: number; z: number };
  rotation?: { x: number; y: number; z: number };
  scale?: { x: number; y: number; z: number };
  region?: string;
  properties?: Record<string, unknown>;
}

export interface IslandManifestInputs {
  scene: THREE.Scene;
  seed: number;
  islandIndex: number;
  anchors: RuntimeAnchor[];
  entities: RuntimeEntity[];
  edge: (angle: number) => number;
  classify: (x: number, z: number) => string;
  baselineUrl?: string;
}

interface RuntimePlacementMetadata {
  id: string;
  type: string;
  properties?: Record<string, unknown>;
}

// Keep export labels outside the Three.js scene graph so tagging cannot affect
// rendering, traversal order, gameplay metadata, or the generator's RNG.
const runtimePlacementMetadata = new WeakMap<THREE.Object3D, RuntimePlacementMetadata>();

export function registerRuntimePlacement(
  object: THREE.Object3D,
  metadata: RuntimePlacementMetadata
): void {
  runtimePlacementMetadata.set(object, metadata);
}

const OUTLINE_SAMPLES = 220;
const REGION_GRID_STEP = 2;

function localMatrix(object: THREE.Object3D): THREE.Matrix4 {
  if (!object.matrixAutoUpdate) return object.matrix;
  return new THREE.Matrix4().compose(
    object.position,
    object.quaternion,
    object.scale
  );
}

/**
 * Computes a world transform from current local transforms without asking
 * Three.js to update or mutate any scene matrices.
 */
function readWorldMatrix(object: THREE.Object3D, scene: THREE.Scene): THREE.Matrix4 {
  const chain: THREE.Object3D[] = [];
  let current: THREE.Object3D | null = object;
  while (current && current !== scene) {
    chain.push(current);
    current = current.parent;
  }
  const world = new THREE.Matrix4();
  for (let i = chain.length - 1; i >= 0; i--) {
    world.multiply(localMatrix(chain[i]));
  }
  return world;
}

function transformRecord(matrix: THREE.Matrix4) {
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  matrix.decompose(position, rotation, scale);
  const euler = new THREE.Euler().setFromQuaternion(rotation, 'XYZ');
  return {
    position: { x: position.x, y: position.y, z: position.z },
    rotation: { x: euler.x, y: euler.y, z: euler.z },
    scale: { x: scale.x, y: scale.y, z: scale.z },
  };
}

function objectPath(object: THREE.Object3D, scene: THREE.Scene): string {
  const indexes: number[] = [];
  let current: THREE.Object3D | null = object;
  while (current && current !== scene) {
    const parent: THREE.Object3D | null = current.parent;
    if (!parent) break;
    indexes.push(parent.children.indexOf(current));
    current = parent;
  }
  return indexes.reverse().join('/');
}

function geometrySnapshot(inputs: IslandManifestInputs) {
  const outline = Array.from({ length: OUTLINE_SAMPLES }, (_, i) => {
    const angle = (2 * Math.PI * i) / OUTLINE_SAMPLES;
    const radius = inputs.edge(angle);
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  });

  const regionCells: { x: number; z: number; region: string }[] = [];
  for (let z = -60; z <= 60; z += REGION_GRID_STEP) {
    for (let x = -60; x <= 60; x += REGION_GRID_STEP) {
      const centerX = x + REGION_GRID_STEP / 2;
      const centerZ = z + REGION_GRID_STEP / 2;
      const radius = Math.hypot(centerX, centerZ);
      if (radius < inputs.edge(Math.atan2(centerZ, centerX))) {
        regionCells.push({
          x,
          z,
          region: inputs.classify(centerX, centerZ),
        });
      }
    }
  }
  return { outline, regionGrid: regionCells };
}

function scenePlacements(
  scene: THREE.Scene,
  classify: (x: number, z: number) => string
) {
  const records: Record<string, unknown>[] = [];
  scene.traverse((object) => {
    if ((object as THREE.InstancedMesh).isInstancedMesh) {
      const instanced = object as THREE.InstancedMesh;
      const metadata = runtimePlacementMetadata.get(instanced);
      const parentWorld = readWorldMatrix(instanced, scene);
      const local = new THREE.Matrix4();
      for (let index = 0; index < instanced.count; index++) {
        instanced.getMatrixAt(index, local);
        const transform = transformRecord(
          new THREE.Matrix4().multiplyMatrices(parentWorld, local)
        );
        records.push({
          id: `${metadata?.id || `scene-instances:${objectPath(instanced, scene)}`}:${index}`,
          objectType: 'instanced-prop',
          propType: metadata?.type || 'unclassified',
          batchId: metadata?.id || objectPath(instanced, scene),
          instanceIndex: index,
          ...transform,
          region: classify(transform.position.x, transform.position.z),
        });
      }
      return;
    }

    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.runtimeManifestExclude) return;
    const metadata = runtimePlacementMetadata.get(mesh);
    const semantic = metadata?.type ||
      (mesh.userData.tree ? `tree:${mesh.userData.tree.type}` :
        mesh.userData.node ? `resource:${mesh.userData.node.res}` :
          mesh.userData.wolf !== undefined ? 'enemy-part' :
            mesh.userData.use ? 'interactive-environment' : 'environment-mesh');
    const transform = transformRecord(readWorldMatrix(mesh, scene));
    records.push({
      id: metadata?.id || `scene-mesh:${objectPath(mesh, scene)}`,
      objectType: 'mesh',
      propType: semantic,
      name: mesh.name || null,
      visible: mesh.visible,
      properties: metadata?.properties || undefined,
      ...transform,
      region: classify(transform.position.x, transform.position.z),
    });
  });
  return records;
}

export async function createIslandRuntimeManifest(inputs: IslandManifestInputs) {
  const geometry = geometrySnapshot(inputs);
  let baselineComparison: Record<string, unknown> = {
    status: 'unavailable',
    reason: 'Preservation baseline could not be loaded.',
  };

  try {
    const response = await fetch(inputs.baselineUrl || '/docs/island-preservation-v1-baseline.json');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const baseline = await response.json();

    const outlineMismatches: number[] = [];
    const baselineOutline = baseline.outlineVerticesXZ as number[][];
    if (baselineOutline.length !== geometry.outline.length) {
      outlineMismatches.push(-1);
    } else {
      for (let i = 0; i < geometry.outline.length; i++) {
        const [x, z] = geometry.outline[i];
        if (
          Math.abs(x - baselineOutline[i][0]) > 1e-6 ||
          Math.abs(z - baselineOutline[i][1]) > 1e-6
        ) outlineMismatches.push(i);
      }
    }

    const baselineCells = baseline.regionGrid.entries as {
      x: number; z: number; region: string;
    }[];
    const runtimeCells = new Map(
      geometry.regionGrid.map((cell) => [`${cell.x},${cell.z}`, cell.region])
    );
    const regionMismatches = baselineCells.flatMap((cell) => {
      const actual = runtimeCells.get(`${cell.x},${cell.z}`);
      return actual === cell.region ? [] : [{ ...cell, actual: actual ?? null }];
    });
    const anchorMismatches = (baseline.anchors as RuntimeAnchor[]).flatMap((expected) => {
      const actual = inputs.anchors.find((anchor) => anchor.id === expected.id);
      return actual && actual.x === expected.x && actual.z === expected.z
        ? []
        : [{ expected, actual: actual || null }];
    });

    baselineComparison = {
      status:
        outlineMismatches.length === 0 && regionMismatches.length === 0 &&
        anchorMismatches.length === 0 ? 'match' : 'mismatch',
      baselineId: baseline.baselineId,
      outlineToleranceWorldUnits: 1e-6,
      outlineSampleCount: geometry.outline.length,
      outlineMismatchIndexes: outlineMismatches,
      regionGridStep: baseline.regionGrid.step,
      baselineRegionCellCount: baselineCells.length,
      runtimeRegionCellCount: geometry.regionGrid.length,
      regionMismatchCount: regionMismatches.length,
      regionMismatches,
      anchorMismatchCount: anchorMismatches.length,
      anchorMismatches,
    };
  } catch (error) {
    baselineComparison = {
      status: 'unavailable',
      reason: error instanceof Error ? error.message : String(error),
    };
  }

  const placements = scenePlacements(inputs.scene, inputs.classify);
  const semanticEntities = inputs.entities.map((entity) => ({
    ...entity,
    region: entity.region || inputs.classify(entity.position.x, entity.position.z),
  }));

  return {
    schemaVersion: 1,
    manifestId: 'avallon-island-runtime-v1',
    generatedAt: new Date().toISOString(),
    project: 'Avallon World / Shattered World',
    captureMode: 'development-only, read-only scene inspection',
    generator: {
      seed: inputs.seed,
      randomAlgorithm: 'seed = (seed * 16807) % 2147483647; output = seed / 2147483647',
      islandIndex: inputs.islandIndex,
      note: 'Export does not call or advance the island random generator.',
    },
    preservationBaseline: {
      id: 'avallon-island-v1',
      comparison: baselineComparison,
      outlineSampleCount: geometry.outline.length,
      outlineVerticesXZ: geometry.outline,
      regionGrid: geometry.regionGrid,
    },
    anchors: inputs.anchors,
    generatedEntities: semanticEntities,
    scenePlacements: placements,
    counts: {
      anchors: inputs.anchors.length,
      generatedEntities: semanticEntities.length,
      scenePlacements: placements.length,
      instancedPlacements: placements.filter((item) => item.objectType === 'instanced-prop').length,
      meshPlacements: placements.filter((item) => item.objectType === 'mesh').length,
    },
  };
}

export function downloadIslandRuntimeManifest(manifest: unknown): void {
  const blob = new Blob([JSON.stringify(manifest, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'island-runtime-manifest.json';
  link.click();
  URL.revokeObjectURL(url);
}
