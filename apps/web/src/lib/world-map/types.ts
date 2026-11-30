// Descriptor and model types for the deterministic world map (world-v1).
// Everything here is plain data; generation is pure and integer based.

export const W = 1024000;
export const H = 640000;
export const Q = 1000000;
export const VERSION = 'world-v1';

export interface WorldParams {
  landPermille: number;
  mountainPermille: number;
  settlementCount: number;
  widthKm: number;
}

export interface WorldDescriptor {
  seed: string;
  version: string;
  params: WorldParams;
}

export const DEFAULTS: Readonly<WorldParams> = Object.freeze({
  landPermille: 450,
  mountainPermille: 180,
  settlementCount: 24,
  widthKm: 1000,
});

export const BOUNDS: Readonly<Record<keyof WorldParams, readonly [number, number]>> = Object.freeze({
  landPermille: Object.freeze([200, 800] as const),
  mountainPermille: Object.freeze([0, 500] as const),
  settlementCount: Object.freeze([0, 64] as const),
  widthKm: Object.freeze([100, 10000] as const),
});

export type Biome = 'water' | 'snow' | 'alpine' | 'tundra' | 'desert' | 'forest' | 'grassland';

export interface Vertex {
  id: number;
  x: number;
  y: number;
  boundary: boolean;
  elevation: number;
  filledElevation: number;
  temperature: number;
  moisture: number;
  biome: Biome;
  receiverId: number | null;
  flow: number;
  floodOrder: number;
  land: boolean;
}

export interface Triangle {
  id: number;
  vertexIds: [number, number, number];
  edgeIds: number[];
}

export interface Edge {
  a: number;
  b: number;
  id: number;
  lengthMetres: number;
  cost: number | null;
  road: boolean;
}

export interface Pt {
  x: number;
  y: number;
}

/** A river point. `key` survives only where the prototype copied it from a coast point. */
export interface FlowPt extends Pt {
  flow: number;
  key?: string;
}

export interface CoastPt extends Pt {
  key: string;
}

export interface CoastSegment {
  id: number;
  points: [CoastPt, CoastPt];
  water: Pt;
}

export interface CoastLine {
  id: number;
  points: Pt[];
}

export interface River {
  id: number;
  vertexIds: number[];
  flow: number;
  mouth: FlowPt;
  points: FlowPt[];
}

export interface Site {
  id: string;
  vertexId: number;
  x: number;
  y: number;
  name: string;
  source: string;
  rank: number;
}

export interface Road {
  id: number;
  siteA: string;
  siteB: string;
  vertexIds: number[];
  edgeIds: number[];
}

export interface Blob {
  x: number;
  y: number;
  rx: number;
  ry: number;
  ux: number;
  uy: number;
  small: boolean;
}

export interface Bay {
  x: number;
  y: number;
  ex: number;
  ey: number;
  radius: number;
}

export interface LandShape {
  blobs: Blob[];
  bays: Bay[];
  filledInlandWaterVertices: number;
}

export interface World {
  descriptor: WorldDescriptor;
  name: string;
  vertices: Vertex[];
  triangles: Triangle[];
  edges: Edge[];
  coastSegments: CoastSegment[];
  coasts: CoastLine[];
  rivers: River[];
  sites: Site[];
  roads: Road[];
  components: { id: number; vertexIds: number[] }[];
  warnings: string[];
  seaLevel: number;
  landShape: LandShape;
  riverThreshold: number;
}

export type Steps<T> = Generator<string, T, undefined>;

export interface Neighbor {
  to: number;
  edge: Edge;
}

export interface RouteOk {
  status: 'ok';
  vertexIds: number[];
  edgeIds: number[];
  lengthMetres: number;
  effortMetres: number;
  hours: number;
  days: number;
}

export type RouteResult = RouteOk | { status: 'no-land-route' };

export interface Bounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Sample point of a refined region cell; interpolated fields exist only on unclipped points. */
export interface CellPoint extends Pt {
  elevation?: number;
  temperature?: number;
  moisture?: number;
  key?: string;
  weights?: number[];
}

export interface RegionCell {
  id: string;
  parentId: number;
  biome: Biome;
  points: CellPoint[];
}

export interface Region {
  tile: number;
  bounds: Bounds;
  cells: RegionCell[];
  overlays: {
    coasts: { id: number; points: Pt[]; water: Pt }[];
    rivers: (Omit<River, 'id' | 'points'> & { id: string; points: FlowPt[] })[];
    roads: { id: string; points: Pt[] }[];
  };
  sites: Site[];
}

export type WorldMapErrorCode =
  | 'InvalidSeed'
  | 'InvalidParams'
  | 'InvalidDescriptor'
  | 'UnsupportedWorldVersion'
  | 'UnsupportedStyle'
  | 'InvalidTile'
  | 'UnknownSite'
  | 'NameCapacity'
  | 'LabelCapacity'
  | 'InvalidPins'
  | 'InvalidSeedList';

/** Every error the library throws. Branch on `code`; `message` is for humans and may carry detail. */
export class WorldMapError extends Error {
  readonly code: WorldMapErrorCode;
  constructor(code: WorldMapErrorCode, message: string = code) {
    super(message);
    this.name = 'WorldMapError';
    this.code = code;
  }
}
