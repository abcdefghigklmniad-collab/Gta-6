import { DistrictInfo, InteractiveZone, VehicleKind } from './types';

export const WATER_Y = 0;
export const WORLD_HALF = 760;
export const ROAD_WIDTH = 14;
export const BRIDGE_Z = 20;
export const BRIDGE_X_START = 145;
export const BRIDGE_X_END = 275;
export const BRIDGE_HALF_WIDTH = 8.5;
export const HOUSE_POS = { x: -315, z: -42 }; // Lucas's Home · Casa Solis
export const MAYA_HOME_POS = { x: 355, z: -48 }; // Maya's Home · Marina Villa

export type SurfaceType = 'asphalt' | 'sand' | 'mud' | 'grass' | 'water' | 'interior';

export interface TeleportSpot {
  id: string;
  label: string;
  subtitle: string;
  x: number;
  z: number;
  yaw?: number;
  color: string;
}

export const FAST_TELEPORT_LOCATIONS: TeleportSpot[] = [
  { id: 'lucas_home', label: "Lucas's Home · Casa Solis", subtitle: 'Oceanfront Villa, Pool, Rooms & Armory', x: HOUSE_POS.x + 15, z: HOUSE_POS.z, yaw: -Math.PI / 2, color: '#f59e0b' },
  { id: 'maya_home', label: "Maya's Home · Marina Villa", subtitle: 'Bay Terrace Residence, Garage & Rooms', x: MAYA_HOME_POS.x - 16, z: MAYA_HOME_POS.z, yaw: Math.PI / 2, color: '#14b8a6' },
  { id: 'mirage', label: 'Club Mirage (Interior)', subtitle: 'VIP Neon Lounge', x: 76, z: -125, yaw: -Math.PI / 2, color: '#c084fc' },
  { id: 'diner', label: 'Palms Diner (Interior)', subtitle: 'Coastal Diner & Booths', x: -152, z: -18, yaw: Math.PI, color: '#22c55e' },
  { id: 'downtown', label: 'Downtown Skyline', subtitle: 'Skyscrapers & Garage', x: -20, z: -10, yaw: 0, color: '#38bdf8' },
  { id: 'beach', label: 'Bayfront Beach', subtitle: 'Sand, Waves & Sunset Strip', x: 132, z: -18, yaw: Math.PI / 2, color: '#fbbf24' },
  { id: 'airport', label: 'Solaris Airport', subtitle: 'Runway & Helipad', x: 82, z: -268, yaw: -Math.PI / 2, color: '#94a3b8' },
  { id: 'port', label: 'Harbor Port', subtitle: 'Docks & Cargo Cranes', x: 28, z: 222, yaw: 0, color: '#fb923c' },
  { id: 'marina', label: 'Marina Island', subtitle: 'Lighthouse & Yacht Bay', x: 336, z: 24, yaw: 0, color: '#06b6d4' },
  { id: 'palmkey', label: 'Palm Key South', subtitle: 'Tropical Resort Island', x: 388, z: 268, yaw: 0, color: '#2dd4bf' },
  { id: 'bayou', label: 'Cypress Bayou', subtitle: 'Mud Marsh & Alligators', x: -265, z: 218, yaw: Math.PI, color: '#14b8a6' },
  { id: 'ridge', label: 'Pine Ridge Bluffs', subtitle: 'Forest Hills Overlook', x: -292, z: -288, yaw: 0, color: '#84cc16' },
];

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  label?: string;
}

export interface RoadSegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
  isHighway?: boolean;
}

export interface BuildingDef {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  style: 'skyscraper' | 'deco' | 'house' | 'industrial' | 'mall' | 'terminal' | 'hotel';
  color: string;
  accent?: string;
  yaw?: number;
}

export interface ParkedVehicleSpawn {
  kind: VehicleKind;
  x: number;
  z: number;
  yaw: number;
  paint?: string;
}

export interface TrafficRoute {
  points: [number, number][];
  closed: boolean;
}

export const DISTRICTS: DistrictInfo[] = [
  { id: 'downtown', name: 'Downtown Skyline', x: -20, z: -40, radius: 145, color: '#38bdf8' },
  { id: 'sunset', name: 'Sunset Deco Strip', x: 105, z: -20, radius: 115, color: '#f97316' },
  { id: 'beach', name: 'Bayfront Beach', x: 148, z: -90, radius: 95, color: '#fbbf24' },
  { id: 'suburbs', name: 'Palm Suburbs', x: -210, z: -40, radius: 115, color: '#84cc16' },
  { id: 'estates', name: 'Casa Solis Estates', x: -320, z: -42, radius: 105, color: '#f59e0b' },
  { id: 'airport', name: 'Solaris Airport', x: -10, z: -315, radius: 155, color: '#94a3b8' },
  { id: 'bluffs', name: 'Canyon Bluffs', x: -455, z: -320, radius: 145, color: '#a3e635' },
  { id: 'forest', name: 'Pine Ridge Forest', x: -315, z: -320, radius: 145, color: '#22c55e' },
  { id: 'bayou', name: 'Cypress Bayou', x: -310, z: 260, radius: 150, color: '#14b8a6' },
  { id: 'port', name: 'Harbor Port', x: -15, z: 235, radius: 145, color: '#f59e0b' },
  { id: 'south_docks', name: 'South Industrial Docks', x: -20, z: 385, radius: 120, color: '#fb923c' },
  { id: 'marina', name: 'Marina Island', x: 355, z: 5, radius: 135, color: '#06b6d4' },
  { id: 'palm_key', name: 'Palm Key South', x: 390, z: 275, radius: 135, color: '#2dd4bf' },
];

export const INTERACTIVE_ZONES: InteractiveZone[] = [
  { id: 'our_house', kind: 'house', label: "Lucas's Home · Rest, Outfit, Save & Armory", x: HOUSE_POS.x + 12, z: HOUSE_POS.z, radius: 10, color: '#f59e0b' },
  { id: 'maya_home', kind: 'safehouse', label: "Maya's Home · Rest, Outfit, Save & Garage", x: MAYA_HOME_POS.x - 14, z: MAYA_HOME_POS.z, radius: 10, color: '#14b8a6' },
  { id: 'garage_dt', kind: 'garage', label: 'Coastline Customs', x: -75, z: 58, radius: 11, color: '#f59e0b' },
  { id: 'boutique_deco', kind: 'boutique', label: 'Deco Apparel', x: 68, z: -35, radius: 9, color: '#fb7185' },
  { id: 'diner_sub', kind: 'diner', label: 'Palms Diner', x: -158, z: -12, radius: 9, color: '#22c55e' },
  { id: 'nightclub_strip', kind: 'nightclub', label: 'Club Mirage', x: 68, z: -125, radius: 10, color: '#c084fc' },
  { id: 'gas_hwy', kind: 'gas', label: 'Solis Fuel', x: -158, z: 85, radius: 11, color: '#38bdf8' },
  { id: 'marina_dock', kind: 'marina', label: 'Marina Boat Dock', x: 242, z: 68, radius: 12, color: '#06b6d4' },
  { id: 'helipad_port', kind: 'helipad', label: 'Port Helipad', x: 28, z: 235, radius: 13, color: '#eab308' },
  { id: 'helipad_air', kind: 'helipad', label: 'Airport Helipad', x: 88, z: -262, radius: 13, color: '#eab308' },
  { id: 'helipad_palm', kind: 'helipad', label: 'Palm Key Helipad', x: 390, z: 275, radius: 13, color: '#eab308' },
];

export const ROAD_SEGMENTS: RoadSegment[] = [
  // Outer West Coastal Highway & Casa Solis Estates loop
  { x1: -380, z1: -220, x2: -380, z2: 140, width: ROAD_WIDTH, isHighway: true },
  { x1: -380, z1: -180, x2: -240, z2: -180, width: ROAD_WIDTH, isHighway: true },
  { x1: -380, z1: -80, x2: -240, z2: -80, width: ROAD_WIDTH },
  { x1: -380, z1: 20, x2: -240, z2: 20, width: ROAD_WIDTH, isHighway: true },
  { x1: -380, z1: 120, x2: -240, z2: 120, width: ROAD_WIDTH },
  { x1: -292, z1: -180, x2: -292, z2: 120, width: 12 },

  // North-South avenues
  { x1: -240, z1: -220, x2: -240, z2: 140, width: ROAD_WIDTH },
  { x1: -120, z1: -220, x2: -120, z2: 390, width: ROAD_WIDTH },
  { x1: -40, z1: -220, x2: -40, z2: 390, width: ROAD_WIDTH },
  { x1: 40, z1: -220, x2: 40, z2: 390, width: ROAD_WIDTH },
  { x1: 92, z1: -260, x2: 92, z2: 390, width: ROAD_WIDTH, isHighway: true },

  // East-West streets
  { x1: -260, z1: -180, x2: 105, z2: -180, width: ROAD_WIDTH, isHighway: true },
  { x1: -260, z1: -80, x2: 105, z2: -80, width: ROAD_WIDTH },
  { x1: -260, z1: 20, x2: 150, z2: 20, width: ROAD_WIDTH, isHighway: true },
  { x1: -260, z1: 120, x2: 105, z2: 120, width: ROAD_WIDTH },
  { x1: -140, z1: 220, x2: 105, z2: 220, width: ROAD_WIDTH, isHighway: true },
  { x1: -140, z1: 385, x2: 105, z2: 385, width: ROAD_WIDTH, isHighway: true },

  // Marina Island loop road & South Causeway to Palm Key South
  { x1: 270, z1: 20, x2: 395, z2: 20, width: ROAD_WIDTH },
  { x1: 315, z1: -95, x2: 315, z2: 105, width: ROAD_WIDTH },
  { x1: 315, z1: -95, x2: 395, z2: -95, width: ROAD_WIDTH },
  { x1: 395, z1: -95, x2: 395, z2: 280, width: ROAD_WIDTH },
  { x1: 315, z1: 105, x2: 395, z2: 105, width: ROAD_WIDTH },
  { x1: 330, z1: 275, x2: 450, z2: 275, width: ROAD_WIDTH },

  // Airport access & Canyon Bluff connector
  { x1: -40, z1: -260, x2: 92, z2: -260, width: ROAD_WIDTH },
  { x1: -380, z1: -220, x2: -120, z2: -220, width: 12 },

  // Bayou scenic spur
  { x1: -240, z1: 120, x2: -240, z2: 215, width: 11 },
];

export const TRAFFIC_LIGHT_POSITIONS: [number, number][] = [
  [-40, -80],
  [40, -80],
  [92, -80],
  [-40, 20],
  [40, 20],
  [92, 20],
  [-40, 120],
  [40, 120],
];

export const TRAFFIC_ROUTES: TrafficRoute[] = [
  // Ocean Blvd & Downtown inner loop
  {
    closed: true,
    points: [
      [92, -180],
      [92, 120],
      [-40, 120],
      [-40, -180],
    ],
  },
  // Wide state loop
  {
    closed: true,
    points: [
      [92, -180],
      [-240, -180],
      [-240, 120],
      [-120, 120],
      [-120, 220],
      [92, 220],
    ],
  },
  // Bridge shuttle across to Marina Island
  {
    closed: true,
    points: [
      [-120, 20],
      [395, 20],
      [395, -95],
      [315, -95],
      [315, 20],
      [-120, 20],
    ],
  },
  // Suburbs & Midtown crosstown
  {
    closed: true,
    points: [
      [40, -80],
      [-240, -80],
      [-240, 20],
      [40, 20],
    ],
  },
];

export const PARKED_VEHICLES: ParkedVehicleSpawn[] = [
  // Hero sports car right next to starting spot on Sunset Strip
  { kind: 'sports', x: 85, z: -8, yaw: Math.PI, paint: '#f97316' },
  // Personal fleet parked in Casa Solis driveway (Our House!)
  { kind: 'sports', x: HOUSE_POS.x + 15, z: HOUSE_POS.z - 14, yaw: Math.PI / 2, paint: '#f43f5e' },
  { kind: 'suv', x: HOUSE_POS.x + 15, z: HOUSE_POS.z + 14, yaw: Math.PI / 2, paint: '#f8fafc' },
  { kind: 'motorcycle', x: HOUSE_POS.x + 22, z: HOUSE_POS.z - 6, yaw: Math.PI / 2, paint: '#fbbf24' },
  // Across the state
  { kind: 'motorcycle', x: 102, z: -38, yaw: 0, paint: '#14b8a6' },
  { kind: 'suv', x: 52, z: -135, yaw: Math.PI / 2, paint: '#e2e8f0' },
  { kind: 'sports', x: -16, z: -55, yaw: Math.PI / 2, paint: '#ef4444' },
  { kind: 'truck', x: -168, z: 72, yaw: 0, paint: '#f59e0b' },
  { kind: 'suv', x: -175, z: -42, yaw: Math.PI, paint: '#334155' },
  { kind: 'truck', x: -205, z: 195, yaw: 0.4, paint: '#3f6212' },
  { kind: 'sports', x: 335, z: -32, yaw: Math.PI / 2, paint: '#0ea5e9' },
  // Personal fleet parked at Maya's Home (Marina Villa garage/driveway!)
  { kind: 'suv', x: MAYA_HOME_POS.x - 22, z: MAYA_HOME_POS.z - 14, yaw: -Math.PI / 2, paint: '#14b8a6' },
  { kind: 'motorcycle', x: MAYA_HOME_POS.x - 22, z: MAYA_HOME_POS.z + 10, yaw: -Math.PI / 2, paint: '#f43f5e' },
  { kind: 'motorcycle', x: -64, z: 48, yaw: -Math.PI / 2, paint: '#eab308' },
  { kind: 'police', x: 25, z: 32, yaw: Math.PI, paint: '#0f172a' },
  { kind: 'truck', x: -68, z: 355, yaw: 0, paint: '#475569' },
  // Speedboats floating in the ocean/marina & bayou
  { kind: 'boat', x: 195, z: 88, yaw: 0, paint: '#f8fafc' },
  { kind: 'boat', x: 248, z: 82, yaw: -Math.PI / 2, paint: '#06b6d4' },
  { kind: 'boat', x: 195, z: -90, yaw: Math.PI, paint: '#f97316' },
  { kind: 'boat', x: -295, z: 245, yaw: Math.PI / 2, paint: '#84cc16' },
  { kind: 'boat', x: 320, z: 235, yaw: Math.PI, paint: '#f43f5e' },
  // Flyable helicopters at Port, Airport & Palm Key South
  { kind: 'helicopter', x: 28, z: 235, yaw: Math.PI, paint: '#1e293b' },
  { kind: 'helicopter', x: 88, z: -262, yaw: Math.PI, paint: '#f59e0b' },
  { kind: 'helicopter', x: 390, z: 275, yaw: Math.PI, paint: '#06b6d4' },
];

export const BUILDINGS: BuildingDef[] = [
  // Downtown Skyline Glass Towers (between x=-112..32, z=-170..110)
  { x: -82, z: -130, w: 32, d: 30, h: 78, style: 'skyscraper', color: '#3b6787', accent: '#f59e0b' },
  { x: -82, z: -30, w: 34, d: 32, h: 96, style: 'skyscraper', color: '#2b4f6c', accent: '#38bdf8' },
  { x: -82, z: 70, w: 28, d: 24, h: 14, style: 'mall', color: '#d6d3d1', accent: '#f59e0b' }, // Garage block adjacent
  { x: 0, z: -130, w: 34, d: 30, h: 88, style: 'skyscraper', color: '#335c7d', accent: '#fb7185' },
  { x: 0, z: -30, w: 38, d: 34, h: 112, style: 'skyscraper', color: '#1e3a52', accent: '#14b8a6' },
  { x: 0, z: 70, w: 32, d: 28, h: 66, style: 'skyscraper', color: '#2f5370', accent: '#f59e0b' },

  // Sunset Deco Strip (pastel hotels, clubs, restaurants facing beach at x=66)
  { x: 66, z: -132, w: 22, d: 32, h: 24, style: 'deco', color: '#f4c7ab', accent: '#c084fc' }, // Club Mirage
  { x: 66, z: -36, w: 22, d: 34, h: 30, style: 'deco', color: '#b5ead7', accent: '#fb7185' }, // Boutique & Hotel
  { x: 66, z: 70, w: 24, d: 34, h: 36, style: 'hotel', color: '#fde68a', accent: '#14b8a6' },
  { x: 66, z: 168, w: 24, d: 36, h: 28, style: 'hotel', color: '#fbcfe8', accent: '#f97316' },

  // Residential Suburbs (houses between x=-230..-130)
  { x: -182, z: -135, w: 18, d: 14, h: 8, style: 'house', color: '#f2e8dc', accent: '#b45309' },
  { x: -152, z: -135, w: 16, d: 14, h: 7.5, style: 'house', color: '#e6ded2', accent: '#0f766e' },
  { x: -206, z: -118, w: 16, d: 15, h: 7, style: 'house', color: '#d8e2dc', accent: '#9a3412' },
  { x: -182, z: -32, w: 18, d: 15, h: 8, style: 'house', color: '#fce7d2', accent: '#b91c1c' },
  { x: -152, z: -32, w: 18, d: 14, h: 6.5, style: 'mall', color: '#f8fafc', accent: '#22c55e' }, // Diner
  { x: -206, z: -12, w: 17, d: 14, h: 7.5, style: 'house', color: '#e2e8f0', accent: '#0369a1' },
  { x: -195, z: 68, w: 26, d: 22, h: 10, style: 'mall', color: '#e7e5e4', accent: '#f97316' }, // Shopping plaza
  { x: -155, z: 88, w: 16, d: 12, h: 5.5, style: 'industrial', color: '#e2e8f0', accent: '#38bdf8' }, // Gas Station

  // Industrial Harbor Port (z=140..205)
  { x: -82, z: 168, w: 38, d: 22, h: 14, style: 'industrial', color: '#64748b', accent: '#f59e0b' },
  { x: -20, z: 168, w: 42, d: 24, h: 16, style: 'industrial', color: '#475569', accent: '#06b6d4' },
  { x: 24, z: 168, w: 24, d: 22, h: 12, style: 'industrial', color: '#52525b', accent: '#ef4444' },

  // Solaris Airport Terminal & Hangars
  { x: -12, z: -248, w: 58, d: 20, h: 15, style: 'terminal', color: '#e2e8f0', accent: '#38bdf8' },
  { x: -95, z: -252, w: 34, d: 24, h: 13, style: 'industrial', color: '#94a3b8', accent: '#f59e0b' },

  // Marina Island Resort & Safehouse
  { x: 355, z: -48, w: 26, d: 22, h: 11, style: 'hotel', color: '#fef3c7', accent: '#14b8a6' },
  { x: 355, z: 65, w: 28, d: 22, h: 18, style: 'deco', color: '#e0f2fe', accent: '#06b6d4' },

  // Neighboring luxury villas around Casa Solis Estates
  { x: -340, z: -130, w: 22, d: 18, h: 9.5, style: 'house', color: '#f8fafc', accent: '#0f766e' },
  { x: -340, z: 72, w: 22, d: 18, h: 9.5, style: 'house', color: '#fef3c7', accent: '#b45309' },

  // South Industrial Docks Warehouses
  { x: -85, z: 325, w: 46, d: 28, h: 16, style: 'industrial', color: '#475569', accent: '#f97316' },
  { x: -12, z: 325, w: 50, d: 28, h: 18, style: 'industrial', color: '#334155', accent: '#38bdf8' },
  { x: 52, z: 325, w: 32, d: 24, h: 14, style: 'industrial', color: '#52525b', accent: '#eab308' },

  // Palm Key South Resort Tower
  { x: 425, z: 242, w: 26, d: 24, h: 28, style: 'hotel', color: '#ffedd5', accent: '#06b6d4' },
  { x: 425, z: 315, w: 24, d: 20, h: 14, style: 'deco', color: '#e0f2fe', accent: '#f43f5e' },
];

export interface GlbBuildingSpot {
  x: number;
  z: number;
  h: number;
  halfW: number;
  halfD: number;
  yaw: number;
  model: 'skyscraperA' | 'skyscraperB' | 'skyscraperC' | 'skyscraperD' | 'skyscraperE' | 'shopA' | 'shopB' | 'houseA' | 'houseB' | 'houseD' | 'houseF' | 'houseK' | 'warehouseA' | 'warehouseB' | 'industrialTank';
}

// Single source of truth for GLB buildings AND their exact solid collision boxes!
export const GLB_TOWER_SPOTS: GlbBuildingSpot[] = [
  { x: -115, z: -78, h: 56, halfW: 9.5, halfD: 9.5, yaw: 0, model: 'skyscraperA' },
  { x: -40, z: -146, h: 62, halfW: 9.5, halfD: 9.5, yaw: Math.PI / 2, model: 'skyscraperC' },
  { x: 28, z: -90, h: 50, halfW: 9.0, halfD: 9.0, yaw: Math.PI, model: 'skyscraperB' },
  { x: 34, z: 38, h: 44, halfW: 8.5, halfD: 8.5, yaw: -Math.PI / 2, model: 'skyscraperD' },
  { x: -92, z: -162, h: 66, halfW: 9.5, halfD: 9.5, yaw: 0, model: 'skyscraperE' },
  { x: -14, z: 102, h: 48, halfW: 9.0, halfD: 9.0, yaw: Math.PI, model: 'skyscraperB' },
  { x: 18, z: -158, h: 54, halfW: 9.5, halfD: 9.5, yaw: 0, model: 'skyscraperD' },
  { x: -58, z: 12, h: 42, halfW: 8.5, halfD: 8.5, yaw: Math.PI / 2, model: 'skyscraperE' },
];

export const GLB_SHOP_SPOTS: GlbBuildingSpot[] = [
  { x: 64, z: 18, h: 12, halfW: 7.2, halfD: 7.2, yaw: Math.PI / 2, model: 'shopA' },
  { x: 64, z: -84, h: 13.5, halfW: 7.4, halfD: 7.4, yaw: Math.PI / 2, model: 'shopB' },
  { x: -14, z: 4, h: 11, halfW: 7.0, halfD: 7.0, yaw: 0, model: 'shopA' },
  { x: -64, z: -102, h: 12.5, halfW: 7.2, halfD: 7.2, yaw: -Math.PI / 2, model: 'shopB' },
  { x: 368, z: 12, h: 11, halfW: 6.8, halfD: 6.8, yaw: -Math.PI / 2, model: 'shopA' },
];

export const GLB_VILLA_SPOTS: GlbBuildingSpot[] = [
  { x: -262, z: -118, h: 9.5, halfW: 7.2, halfD: 6.5, yaw: Math.PI / 2, model: 'houseA' },
  { x: -262, z: 54, h: 10.2, halfW: 7.5, halfD: 6.8, yaw: -Math.PI / 2, model: 'houseF' },
  { x: -355, z: -24, h: 9.2, halfW: 7.0, halfD: 6.4, yaw: 0, model: 'houseB' },
  { x: -355, z: -72, h: 10.0, halfW: 7.4, halfD: 6.6, yaw: Math.PI, model: 'houseD' },
  { x: -168, z: -104, h: 8.8, halfW: 6.8, halfD: 6.2, yaw: Math.PI / 2, model: 'houseK' },
  { x: -212, z: 48, h: 9.0, halfW: 7.0, halfD: 6.4, yaw: -Math.PI / 2, model: 'houseB' },
  { x: -268, z: -28, h: 9.4, halfW: 7.2, halfD: 6.5, yaw: Math.PI / 2, model: 'houseD' },
  { x: -348, z: 24, h: 9.6, halfW: 7.2, halfD: 6.5, yaw: 0, model: 'houseK' },
];

export const GLB_INDUSTRIAL_SPOTS: GlbBuildingSpot[] = [
  { x: -104, z: 268, h: 12, halfW: 8.8, halfD: 7.5, yaw: 0, model: 'warehouseA' },
  { x: -56, z: 268, h: 13.5, halfW: 9.0, halfD: 8.0, yaw: Math.PI, model: 'warehouseB' },
  { x: 4, z: 268, h: 11, halfW: 5.5, halfD: 5.5, yaw: 0, model: 'industrialTank' },
  { x: -106, z: 365, h: 12.5, halfW: 8.6, halfD: 7.5, yaw: Math.PI / 2, model: 'warehouseB' },
  { x: 24, z: 365, h: 10.5, halfW: 5.4, halfD: 5.4, yaw: 0, model: 'industrialTank' },
];

// Harbor shipping container boxes (shared between renderer & collider audit!)
export const SHIPPING_CONTAINERS: { x: number; z: number; colorIdx: number }[] = Array.from({ length: 12 }, (_, i) => ({
  x: -90 + (i % 6) * 14,
  z: 198 + Math.floor(i / 6) * 11,
  colorIdx: i % 5,
}));

export const STATIC_COLLIDERS: BoxCollider[] = [
  ...BUILDINGS.filter(
    (b) =>
      // Exclude Club Mirage, Palms Diner & Maya's Marina Villa solid shells (built as full walk-in interiors!)
      !(b.x === 66 && b.z === -132) &&
      !(b.x === -152 && b.z === -32) &&
      !(b.x === MAYA_HOME_POS.x && b.z === MAYA_HOME_POS.z),
  ).map((b) => ({
    minX: b.x - b.w * 0.5,
    maxX: b.x + b.w * 0.5,
    minZ: b.z - b.d * 0.5,
    maxZ: b.z + b.d * 0.5,
    height: b.h,
  })),
  // Exact colliders for EVERY GLB skyscraper, shop, suburban villa & industrial structure!
  ...[...GLB_TOWER_SPOTS, ...GLB_SHOP_SPOTS, ...GLB_VILLA_SPOTS, ...GLB_INDUSTRIAL_SPOTS].map((s) => ({
    minX: s.x - s.halfW,
    maxX: s.x + s.halfW,
    minZ: s.z - s.halfD,
    maxZ: s.z + s.halfD,
    height: s.h,
    label: s.model,
  })),
  // Shipping containers at Harbor Port
  ...SHIPPING_CONTAINERS.map((c) => ({
    minX: c.x - 1.65,
    maxX: c.x + 1.65,
    minZ: c.z - 4.3,
    maxZ: c.z + 4.3,
    height: 3.1,
    label: 'Container',
  })),
  // Airport Control Tower & Parked Aircraft
  { minX: 29.8, maxX: 38.2, minZ: -256.2, maxZ: -247.8, height: 28, label: 'Control Tower' },
  { minX: -93.8, maxX: -82.2, minZ: -349.5, maxZ: -340.5, height: 4.0, label: 'Parked Plane' },
  // Gas Station Canopy columns
  { minX: -164.0, maxX: -163.0, minZ: 73.5, maxZ: 74.5, height: 5.5, label: 'Gas Pillar' },
  { minX: -153.0, maxX: -152.0, minZ: 73.5, maxZ: 74.5, height: 5.5, label: 'Gas Pillar' },
  // Club Mirage walk-in exterior walls + DJ booth + bar counter (east front stays wide open!)
  { minX: 54.6, maxX: 56.4, minZ: -148.2, maxZ: -115.8, height: 10, label: 'Club Mirage Back' },
  { minX: 54.6, maxX: 77.2, minZ: -148.2, maxZ: -146.2, height: 10, label: 'Club Mirage North' },
  { minX: 54.6, maxX: 77.2, minZ: -117.8, maxZ: -115.8, height: 10, label: 'Club Mirage South' },
  { minX: 57.2, maxX: 59.7, minZ: -134.8, maxZ: -129.2, height: 1.8, label: 'Club DJ Booth' },
  { minX: 60.2, maxX: 68.8, minZ: -144.4, maxZ: -142.6, height: 1.4, label: 'Club Bar' },
  // Palms Diner walk-in back wall & counter (front facing +Z stays open!)
  { minX: -161.6, maxX: -142.4, minZ: -39.3, maxZ: -37.7, height: 6, label: 'Palms Diner Back' },
  { minX: -159.3, maxX: -147.7, minZ: -35.9, maxZ: -34.5, height: 1.3, label: 'Palms Diner Counter' },
  // Lucas's Home (Casa Solis) exact walk-in walls + room partition (doorway kept wide open!)
  { minX: HOUSE_POS.x - 16.0, maxX: HOUSE_POS.x - 14.3, minZ: HOUSE_POS.z - 12.2, maxZ: HOUSE_POS.z + 12.2, height: 8.5, label: "Lucas's Home Back" },
  { minX: HOUSE_POS.x - 16.0, maxX: HOUSE_POS.x + 2.4, minZ: HOUSE_POS.z - 12.2, maxZ: HOUSE_POS.z - 10.6, height: 8.5, label: "Lucas's Home North" },
  { minX: HOUSE_POS.x - 16.0, maxX: HOUSE_POS.x + 2.4, minZ: HOUSE_POS.z + 10.6, maxZ: HOUSE_POS.z + 12.2, height: 8.5, label: "Lucas's Home South" },
  { minX: HOUSE_POS.x - 10.5, maxX: HOUSE_POS.x - 5.8, minZ: HOUSE_POS.z + 5.2, maxZ: HOUSE_POS.z + 7.2, height: 1.25, label: 'Kitchen Island' },
  { minX: HOUSE_POS.x - 2.3, maxX: HOUSE_POS.x - 0.8, minZ: HOUSE_POS.z + 6.5, maxZ: HOUSE_POS.z + 9.9, height: 2.7, label: 'Armory Locker' },
  // Subtle bathroom partition wall in Lucas's Home with wide doorway at z = -5.5..-1.5
  { minX: HOUSE_POS.x - 8.2, maxX: HOUSE_POS.x - 7.5, minZ: HOUSE_POS.z - 10.6, maxZ: HOUSE_POS.z - 6.0, height: 4.5, label: 'Bath Partition' },
  // Maya's Home (Marina Villa) exact walk-in walls (front facing -X Marina Road stays wide open!)
  { minX: MAYA_HOME_POS.x + 12.6, maxX: MAYA_HOME_POS.x + 14.3, minZ: MAYA_HOME_POS.z - 12.0, maxZ: MAYA_HOME_POS.z + 12.0, height: 9.0, label: "Maya's Home Back" },
  { minX: MAYA_HOME_POS.x - 11.2, maxX: MAYA_HOME_POS.x + 14.3, minZ: MAYA_HOME_POS.z - 12.0, maxZ: MAYA_HOME_POS.z - 10.4, height: 9.0, label: "Maya's Home North" },
  { minX: MAYA_HOME_POS.x - 11.2, maxX: MAYA_HOME_POS.x + 14.3, minZ: MAYA_HOME_POS.z + 10.4, maxZ: MAYA_HOME_POS.z + 12.0, height: 9.0, label: "Maya's Home South" },
  { minX: MAYA_HOME_POS.x + 2.5, maxX: MAYA_HOME_POS.x + 3.2, minZ: MAYA_HOME_POS.z - 10.4, maxZ: MAYA_HOME_POS.z - 4.2, height: 4.4, label: 'Maya Suite Partition' },
  { minX: MAYA_HOME_POS.x + 4.8, maxX: MAYA_HOME_POS.x + 9.2, minZ: MAYA_HOME_POS.z + 4.2, maxZ: MAYA_HOME_POS.z + 6.0, height: 1.25, label: 'Maya Kitchen Bar' },
  // Bridge side guardrails (keeps cars & players on deck over the bay!)
  { minX: BRIDGE_X_START + 2, maxX: BRIDGE_X_END - 2, minZ: BRIDGE_Z - BRIDGE_HALF_WIDTH - 0.5, maxZ: BRIDGE_Z - BRIDGE_HALF_WIDTH + 0.85, height: 14, label: 'Bridge North Rail' },
  { minX: BRIDGE_X_START + 2, maxX: BRIDGE_X_END - 2, minZ: BRIDGE_Z + BRIDGE_HALF_WIDTH - 0.85, maxZ: BRIDGE_Z + BRIDGE_HALF_WIDTH + 0.5, height: 14, label: 'Bridge South Rail' },
  // Lighthouse tower
  { minX: 390, maxX: 400, minZ: 110, maxZ: 120, height: 34, label: 'Lighthouse' },
];

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Computes arched bridge road deck height at world X, Z if on the bridge corridor.
 */
export function bridgeDeckHeightAt(x: number, z: number): number | null {
  if (x >= BRIDGE_X_START && x <= BRIDGE_X_END && Math.abs(z - BRIDGE_Z) <= BRIDGE_HALF_WIDTH) {
    const t = (x - BRIDGE_X_START) / (BRIDGE_X_END - BRIDGE_X_START);
    return 1.2 + Math.sin(t * Math.PI) * 9.5;
  }
  return null;
}

/**
 * Deterministic terrain elevation (Y up, sea level = 0).
 * Used for grounding every building, tree, vehicle, actor, and camera!
 */
export function groundHeightAt(x: number, z: number): number {
  // Marina Island plateau
  const iDx = (x - 355) / 96;
  const iDz = (z - 5) / 145;
  const iDist = Math.sqrt(iDx * iDx + iDz * iDz);
  if (iDist < 1.24) {
    const islandBlend = 1 - smoothstep(0.74, 1.18, iDist);
    return -3.2 + islandBlend * 4.4;
  }

  // Palm Key South island (connected south of Marina Island!)
  const pkDx = (x - 395) / 115;
  const pkDz = (z - 275) / 115;
  const pkDist = Math.sqrt(pkDx * pkDx + pkDz * pkDz);
  if (pkDist < 1.24) {
    const pkBlend = 1 - smoothstep(0.72, 1.18, pkDist);
    return -3.2 + pkBlend * 4.4;
  }

  // Narrow sandy causeway landbridge connecting Marina Island to Palm Key South
  if (x > 372 && x < 418 && z > 100 && z < 200) {
    return 1.2;
  }

  // Mainland base height = 1.2m
  let h = 1.2;

  // East coastline beach slope into Atlantic Ocean (around x = 148..178)
  const eastCoast = 152 + Math.sin(z * 0.012) * 14;
  if (x > eastCoast - 32) {
    const t = smoothstep(eastCoast - 32, eastCoast + 26, x);
    h = 1.2 * (1 - t) + -3.8 * t;
  }

  // South coastline slope pushed far south past South Industrial Docks (z = 445)
  const southCoast = 445 + Math.cos(x * 0.008) * 18;
  if (z > southCoast - 25) {
    const t = smoothstep(southCoast - 25, southCoast + 35, z);
    h = Math.min(h, 1.2 * (1 - t) + -3.8 * t);
  }

  // North coastline slope past Solaris Airport (z = -520)
  const northCoast = -520 + Math.sin(x * 0.008) * 20;
  if (z < northCoast + 28) {
    const t = smoothstep(northCoast + 28, northCoast - 35, z);
    h = Math.min(h, 1.2 * (1 - t) + -3.8 * t);
  }

  // West coastline fallback edge far beyond estates & canyon bluffs (x = -560)
  if (x < -560) {
    const t = smoothstep(-560, -630, x);
    h = Math.min(h, 1.2 * (1 - t) + -3.8 * t);
  }

  // Pine Ridge Forest & Canyon Bluffs gentle hills (north-west)
  if (x < -190 && z < -225 && h > 0.2) {
    const fx = smoothstep(-190, -295, x);
    const fz = smoothstep(-225, -310, z);
    const ridge = Math.sin(x * 0.022) * Math.cos(z * 0.02) * 6.5 + 9.5;
    h += fx * fz * Math.max(0, ridge);
  }

  // Cypress Bayou Swamp shallow dark water pools (south-west)
  if (x < -165 && x > -465 && z > 155 && z < 365 && h > -0.5) {
    const bx = Math.min(smoothstep(-165, -220, x), 1 - smoothstep(-400, -465, x));
    const bz = Math.min(smoothstep(155, 200, z), 1 - smoothstep(300, 365, z));
    const basin = Math.sin(x * 0.045) * Math.cos(z * 0.045);
    h -= bx * bz * (1.25 + basin * 0.55);
  }

  return h;
}

/**
 * Returns the surface Y an actor/vehicle drives or walks on, including bridge decks.
 */
export function surfaceHeightAt(x: number, z: number): number {
  const bridgeY = bridgeDeckHeightAt(x, z);
  const groundY = groundHeightAt(x, z);
  if (bridgeY !== null && bridgeY >= groundY - 0.5) {
    return bridgeY;
  }
  return groundY;
}

export function getDistrictAt(x: number, z: number): string {
  let best = 'Atlantic Ocean';
  let bestDist = Infinity;
  for (const d of DISTRICTS) {
    const dx = x - d.x;
    const dz = z - d.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < d.radius && dist < bestDist) {
      bestDist = dist;
      best = d.name;
    }
  }
  if (best === 'Atlantic Ocean' && groundHeightAt(x, z) > 0.1) {
    return 'Solaris Coast';
  }
  return best;
}

export function isOnRoad(x: number, z: number, pad = 0): boolean {
  if (bridgeDeckHeightAt(x, z) !== null) return true;
  for (const r of ROAD_SEGMENTS) {
    const vx = r.x2 - r.x1;
    const vz = r.z2 - r.z1;
    const len2 = vx * vx + vz * vz;
    if (len2 < 0.01) continue;
    const t = Math.max(0, Math.min(1, ((x - r.x1) * vx + (z - r.z1) * vz) / len2));
    const px = r.x1 + vx * t;
    const pz = r.z1 + vz * t;
    const dx = x - px;
    const dz = z - pz;
    const hw = r.width * 0.5 + pad;
    if (dx * dx + dz * dz <= hw * hw) return true;
  }
  return false;
}

/**
 * Synchronized ocean wave displacement math shared between the GPU ocean shader
 * and CPU buoyancy for boats, sailboats, and swimming characters.
 */
export function waveHeightAt(x: number, z: number, time: number, stormFactor = 0): number {
  const amp = 0.22 + stormFactor * 0.34;
  const w1 = Math.sin(x * 0.085 + time * 1.45) * Math.cos(z * 0.065 + time * 1.15);
  const w2 = Math.sin((x - z) * 0.14 - time * 1.85) * 0.45;
  return WATER_Y + (w1 + w2) * amp;
}

/**
 * Determines physical ground material under any world position for surface-specific
 * driving grip, footsteps, footprints, tire tracks, dust, and water splashes.
 */
export function getSurfaceType(x: number, z: number): SurfaceType {
  // Walk-in interiors (Lucas's Home, Maya's Home, Club Mirage, Palms Diner)
  if (x >= HOUSE_POS.x - 16 && x <= HOUSE_POS.x + 6 && Math.abs(z - HOUSE_POS.z) <= 12) {
    return 'interior';
  }
  if (x >= MAYA_HOME_POS.x - 12 && x <= MAYA_HOME_POS.x + 14 && Math.abs(z - MAYA_HOME_POS.z) <= 12) {
    return 'interior';
  }
  if (x >= 55 && x <= 78 && z >= -148 && z <= -116) {
    return 'interior';
  }
  if (x >= -162 && x <= -142 && z >= -39 && z <= -25) {
    return 'interior';
  }

  const gy = surfaceHeightAt(x, z);
  if (gy < WATER_Y - 0.18) return 'water';
  if (isOnRoad(x, z, 2.2)) return 'asphalt';
  // Airport tarmac
  if (x >= -135 && x <= 135 && z >= -332 && z <= -298) return 'asphalt';
  // Cypress Bayou mud/marsh
  if (x < -165 && x > -465 && z > 155 && z < 365) return 'mud';
  // Beach sand & island shorelines
  if (gy < 1.05 || (x > 112 && x < 165) || (x > 265 && gy < 1.28)) return 'sand';
  return 'grass';
}
