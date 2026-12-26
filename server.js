// server.ts
import http from "http";
import path from "path";
import fs from "fs";
import express from "express";
import { Server as SocketIOServer } from "socket.io";
import { createServer as createViteServer } from "vite";

// src/game/data/cars.ts
var CARS = [
  {
    id: "street_viper",
    name: "Street Viper",
    tagline: "Balanced rookie coupe built for tight corners.",
    shape: "coupe",
    defaultColor: "#EF4444",
    accentColor: "#FDE047",
    price: 0,
    unlockWorld: 1,
    stats: { topSpeed: 62, acceleration: 65, handling: 72, braking: 70 }
  },
  {
    id: "dune_runner",
    name: "Dune Runner",
    tagline: "High-clearance desert buggy that shrugs off rough edges.",
    shape: "buggy",
    defaultColor: "#F59E0B",
    accentColor: "#1E293B",
    price: 350,
    unlockWorld: 1,
    stats: { topSpeed: 65, acceleration: 74, handling: 70, braking: 68 }
  },
  {
    id: "rally_fox",
    name: "Rally Fox RS",
    tagline: "All-wheel drift machine tuned for hairpin turns.",
    shape: "rally",
    defaultColor: "#3B82F6",
    accentColor: "#FFFFFF",
    price: 600,
    unlockWorld: 1,
    stats: { topSpeed: 69, acceleration: 76, handling: 82, braking: 75 }
  },
  {
    id: "cobalt_muscle",
    name: "Cobalt V8",
    tagline: "Heavy American muscle with thunderous straight-line torque.",
    shape: "muscle",
    defaultColor: "#1D4ED8",
    accentColor: "#F8FAFC",
    price: 850,
    unlockWorld: 2,
    stats: { topSpeed: 76, acceleration: 72, handling: 64, braking: 66 }
  },
  {
    id: "drift_samurai",
    name: "Drift Samurai",
    tagline: "Featherweight JDM tuner engineered for precision slides.",
    shape: "drift",
    defaultColor: "#EC4899",
    accentColor: "#0F172A",
    price: 1100,
    unlockWorld: 2,
    stats: { topSpeed: 74, acceleration: 79, handling: 88, braking: 80 }
  },
  {
    id: "frost_brawler",
    name: "Frost Brawler",
    tagline: "Armored stadium truck that bullies rivals off the line.",
    shape: "truck",
    defaultColor: "#06B6D4",
    accentColor: "#E2E8F0",
    price: 1450,
    unlockWorld: 3,
    stats: { topSpeed: 75, acceleration: 75, handling: 69, braking: 74 }
  },
  {
    id: "neon_phantom",
    name: "Neon Phantom",
    tagline: "Sleek night-circuit interceptor with rapid nitro recovery.",
    shape: "coupe",
    defaultColor: "#8B5CF6",
    accentColor: "#22D3EE",
    price: 1850,
    unlockWorld: 4,
    stats: { topSpeed: 81, acceleration: 82, handling: 80, braking: 78 }
  },
  {
    id: "tropic_gt",
    name: "Tropic GT-R",
    tagline: "Coastal grand tourer blending blistering pace with poise.",
    shape: "hyper",
    defaultColor: "#10B981",
    accentColor: "#FEF08A",
    price: 2300,
    unlockWorld: 5,
    stats: { topSpeed: 84, acceleration: 83, handling: 81, braking: 82 }
  },
  {
    id: "magma_f1",
    name: "Magma Formula",
    tagline: "Open-wheel track weapon with razor-sharp aero grip.",
    shape: "formula",
    defaultColor: "#DC2626",
    accentColor: "#FACC15",
    price: 2800,
    unlockWorld: 6,
    stats: { topSpeed: 87, acceleration: 86, handling: 91, braking: 89 }
  },
  {
    id: "canyon_hawk",
    name: "Canyon Hawk",
    tagline: "Twin-turbo rally raid beast built for red-rock speed.",
    shape: "rally",
    defaultColor: "#EA580C",
    accentColor: "#18181B",
    price: 3300,
    unlockWorld: 7,
    stats: { topSpeed: 88, acceleration: 88, handling: 84, braking: 84 }
  },
  {
    id: "iron_titan",
    name: "Titan Prototype",
    tagline: "Factory endurance racer with ferocious high-RPM pull.",
    shape: "prototype",
    defaultColor: "#475569",
    accentColor: "#F97316",
    price: 3900,
    unlockWorld: 8,
    stats: { topSpeed: 91, acceleration: 87, handling: 86, braking: 87 }
  },
  {
    id: "cyber_blade",
    name: "Cyber Blade X",
    tagline: "Angular future wedge slicing through wind resistance.",
    shape: "cyber",
    defaultColor: "#0EA5E9",
    accentColor: "#F43F5E",
    price: 4500,
    unlockWorld: 8,
    stats: { topSpeed: 93, acceleration: 90, handling: 88, braking: 88 }
  },
  {
    id: "sky_valkyrie",
    name: "Sky Valkyrie",
    tagline: "High-altitude hypercar with blistering terminal velocity.",
    shape: "hyper",
    defaultColor: "#F8FAFC",
    accentColor: "#38BDF8",
    price: 5200,
    unlockWorld: 9,
    stats: { topSpeed: 96, acceleration: 92, handling: 90, braking: 91 }
  },
  {
    id: "apex_monarch",
    name: "Apex Monarch",
    tagline: "Carbon-shelled championship prototype built to dominate.",
    shape: "prototype",
    defaultColor: "#FACC15",
    accentColor: "#0F172A",
    price: 6200,
    unlockWorld: 9,
    stats: { topSpeed: 98, acceleration: 95, handling: 94, braking: 93 }
  },
  {
    id: "omega_zenith",
    name: "Omega Zenith",
    tagline: "Ultimate grand prix hyper-formula. Unmatched speed and control.",
    shape: "formula",
    defaultColor: "#18181B",
    accentColor: "#F59E0B",
    price: 7500,
    unlockWorld: 10,
    stats: { topSpeed: 100, acceleration: 98, handling: 98, braking: 97 }
  },
  {
    id: "yt_creator_gt",
    name: "Creator YT-R",
    tagline: "Exclusive red & white creator hypercar built for verified YouTubers & Owner.",
    shape: "hyper",
    defaultColor: "#EF4444",
    accentColor: "#FFFFFF",
    price: 0,
    unlockWorld: 1,
    requiredRole: "yt",
    stats: { topSpeed: 99, acceleration: 97, handling: 96, braking: 95 }
  }
];

// src/game/data/tracks.ts
var TRACKS = [
  {
    id: "jungle_valley",
    worldIndex: 1,
    name: "Jungle Valley",
    subtitle: "Lush dirt-asphalt bends surrounded by palms & festival banners",
    roadWidth: 210,
    waypoints: [
      { x: 520, y: 380 },
      { x: 1120, y: 310 },
      { x: 1780, y: 360 },
      { x: 2040, y: 660 },
      { x: 1920, y: 1060 },
      { x: 1520, y: 1180 },
      { x: 1480, y: 1460 },
      { x: 1040, y: 1520 },
      { x: 580, y: 1380 },
      { x: 360, y: 1040 },
      { x: 400, y: 660 }
    ],
    palette: {
      ground: "#5A3A1E",
      groundDetail: "#1B5E20",
      road: "#A97850",
      roadEdge: "#3B2313",
      laneMark: "#E8C59B",
      curbA: "#EF4444",
      curbB: "#FFFFFF",
      bannerColors: ["#DC2626", "#EAB308", "#2563EB", "#16A34A"]
    },
    props: ["palm", "tire_stack", "tent"],
    hazards: ["oil", "barrel", "rock_hazard"],
    musicTempo: 132,
    musicRootHz: 220,
    musicScale: [0, 3, 5, 7, 10, 12],
    sponsorNames: ["APEX", "TURBO", "NITRO", "SPEED"]
  },
  {
    id: "desert_storm",
    worldIndex: 2,
    name: "Desert Storm",
    subtitle: "Scorching sandstone sweepers and dusty oasis hairpins",
    roadWidth: 205,
    waypoints: [
      { x: 460, y: 420 },
      { x: 1020, y: 300 },
      { x: 1580, y: 450 },
      { x: 1980, y: 350 },
      { x: 2080, y: 780 },
      { x: 1740, y: 1050 },
      { x: 1960, y: 1420 },
      { x: 1420, y: 1540 },
      { x: 860, y: 1340 },
      { x: 420, y: 1440 },
      { x: 300, y: 920 }
    ],
    palette: {
      ground: "#D99B52",
      groundDetail: "#B87A35",
      road: "#6B5848",
      roadEdge: "#2D2118",
      laneMark: "#FDE68A",
      curbA: "#F59E0B",
      curbB: "#1E293B",
      bannerColors: ["#EA580C", "#0284C7", "#FACC15"]
    },
    props: ["cactus", "rock", "tent"],
    hazards: ["oil", "rock_hazard", "barrel"],
    musicTempo: 136,
    musicRootHz: 196,
    musicScale: [0, 1, 4, 5, 7, 8, 10],
    sponsorNames: ["DUNES", "SOLAR", "HEAT", "RALLY"]
  },
  {
    id: "snow_mountain",
    worldIndex: 3,
    name: "Snow Mountain",
    subtitle: "Icy alpine switchbacks framed by frosted evergreens",
    roadWidth: 198,
    waypoints: [
      { x: 480, y: 360 },
      { x: 1200, y: 290 },
      { x: 1920, y: 380 },
      { x: 2060, y: 720 },
      { x: 1580, y: 880 },
      { x: 1980, y: 1240 },
      { x: 1620, y: 1520 },
      { x: 960, y: 1460 },
      { x: 760, y: 1120 },
      { x: 380, y: 1340 },
      { x: 310, y: 780 }
    ],
    palette: {
      ground: "#DCE8F5",
      groundDetail: "#94B4D4",
      road: "#475569",
      roadEdge: "#0F172A",
      laneMark: "#E0F2FE",
      curbA: "#0284C7",
      curbB: "#FFFFFF",
      bannerColors: ["#0EA5E9", "#1D4ED8", "#F43F5E"]
    },
    props: ["pine", "rock", "tire_stack"],
    hazards: ["oil", "spikes", "barrier"],
    musicTempo: 138,
    musicRootHz: 246.94,
    musicScale: [0, 2, 3, 7, 9, 12],
    sponsorNames: ["FROST", "ALPINE", "GRIP", "ZERO"]
  },
  {
    id: "neon_city",
    worldIndex: 4,
    name: "Neon City",
    subtitle: "Midnight downtown grid with glowing apex curbs and chicanes",
    roadWidth: 196,
    waypoints: [
      { x: 420, y: 340 },
      { x: 1200, y: 320 },
      { x: 1980, y: 340 },
      { x: 2040, y: 840 },
      { x: 1600, y: 860 },
      { x: 1600, y: 1180 },
      { x: 2020, y: 1220 },
      { x: 1980, y: 1540 },
      { x: 1100, y: 1540 },
      { x: 420, y: 1500 },
      { x: 360, y: 940 }
    ],
    palette: {
      ground: "#0F172A",
      groundDetail: "#1E293B",
      road: "#262F42",
      roadEdge: "#020617",
      laneMark: "#38BDF8",
      curbA: "#EC4899",
      curbB: "#22D3EE",
      bannerColors: ["#EC4899", "#8B5CF6", "#06B6D4"]
    },
    props: ["building", "grandstand", "tire_stack"],
    hazards: ["spikes", "barrier", "oil"],
    musicTempo: 142,
    musicRootHz: 164.81,
    musicScale: [0, 3, 5, 7, 10, 12],
    sponsorNames: ["HYPER", "PULSE", "CYBER", "VOLT"]
  },
  {
    id: "tropical_beach",
    worldIndex: 5,
    name: "Tropical Beach",
    subtitle: "Golden coastline boardwalk beside turquoise ocean surf",
    roadWidth: 202,
    waypoints: [
      { x: 500, y: 350 },
      { x: 1150, y: 280 },
      { x: 1840, y: 410 },
      { x: 2050, y: 820 },
      { x: 1760, y: 1160 },
      { x: 1920, y: 1480 },
      { x: 1320, y: 1540 },
      { x: 960, y: 1260 },
      { x: 540, y: 1480 },
      { x: 320, y: 1080 },
      { x: 360, y: 640 }
    ],
    palette: {
      ground: "#F3D08A",
      groundDetail: "#0EA5E9",
      road: "#52525B",
      roadEdge: "#27272A",
      laneMark: "#FEF08A",
      curbA: "#10B981",
      curbB: "#FFFFFF",
      waterOrVoid: "#0284C7",
      bannerColors: ["#10B981", "#F59E0B", "#0EA5E9"]
    },
    props: ["palm", "tent", "tire_stack"],
    hazards: ["oil", "barrel", "rock_hazard"],
    musicTempo: 134,
    musicRootHz: 261.63,
    musicScale: [0, 2, 4, 7, 9, 12],
    sponsorNames: ["COAST", "WAVE", "SUNNY", "DRIFT"]
  },
  {
    id: "volcano_island",
    worldIndex: 6,
    name: "Volcano Island",
    subtitle: "Charred basalt bends threading glowing magma calderas",
    roadWidth: 192,
    waypoints: [
      { x: 460, y: 360 },
      { x: 1050, y: 280 },
      { x: 1580, y: 480 },
      { x: 2020, y: 420 },
      { x: 2060, y: 920 },
      { x: 1620, y: 1080 },
      { x: 1880, y: 1480 },
      { x: 1260, y: 1520 },
      { x: 820, y: 1220 },
      { x: 420, y: 1420 },
      { x: 320, y: 840 }
    ],
    palette: {
      ground: "#29201E",
      groundDetail: "#EA580C",
      road: "#44403C",
      roadEdge: "#0C0A09",
      laneMark: "#FB923C",
      curbA: "#EF4444",
      curbB: "#FACC15",
      waterOrVoid: "#DC2626",
      bannerColors: ["#DC2626", "#F97316", "#FACC15"]
    },
    props: ["rock", "lava_pool", "tire_stack"],
    hazards: ["barrel", "rock_hazard", "spikes"],
    musicTempo: 146,
    musicRootHz: 146.83,
    musicScale: [0, 1, 5, 7, 8, 12],
    sponsorNames: ["MAGMA", "BLAZE", "IGNITE", "CORE"]
  },
  {
    id: "canyon_rush",
    worldIndex: 7,
    name: "Canyon Rush",
    subtitle: "High-speed red-rock straights and technical double hairpins",
    roadWidth: 192,
    waypoints: [
      { x: 440, y: 340 },
      { x: 1260, y: 310 },
      { x: 1980, y: 380 },
      { x: 2040, y: 780 },
      { x: 1420, y: 780 },
      { x: 1380, y: 1080 },
      { x: 2020, y: 1120 },
      { x: 1960, y: 1520 },
      { x: 1080, y: 1500 },
      { x: 420, y: 1380 },
      { x: 340, y: 820 }
    ],
    palette: {
      ground: "#9A3412",
      groundDetail: "#7C2D12",
      road: "#57534E",
      roadEdge: "#1C1917",
      laneMark: "#FDE047",
      curbA: "#F97316",
      curbB: "#FEF3C7",
      bannerColors: ["#EA580C", "#FACC15", "#1E293B"]
    },
    props: ["rock", "cactus", "grandstand"],
    hazards: ["rock_hazard", "barrier", "oil"],
    musicTempo: 144,
    musicRootHz: 174.61,
    musicScale: [0, 3, 5, 6, 7, 10],
    sponsorNames: ["MESA", "RUSH", "NITRO", "APEX"]
  },
  {
    id: "industrial_zone",
    worldIndex: 8,
    name: "Industrial Zone",
    subtitle: "Steel foundry yard packed with moving gates and hazard barrels",
    roadWidth: 188,
    waypoints: [
      { x: 420, y: 340 },
      { x: 1140, y: 320 },
      { x: 1540, y: 580 },
      { x: 1980, y: 400 },
      { x: 2060, y: 920 },
      { x: 1740, y: 1240 },
      { x: 1940, y: 1520 },
      { x: 1160, y: 1520 },
      { x: 760, y: 1220 },
      { x: 400, y: 1480 },
      { x: 320, y: 860 }
    ],
    palette: {
      ground: "#334155",
      groundDetail: "#1E293B",
      road: "#475569",
      roadEdge: "#090D16",
      laneMark: "#FACC15",
      curbA: "#F59E0B",
      curbB: "#18181B",
      bannerColors: ["#F59E0B", "#EF4444", "#0F172A"]
    },
    props: ["crane", "building", "tire_stack"],
    hazards: ["barrier", "barrel", "spikes", "oil"],
    musicTempo: 148,
    musicRootHz: 130.81,
    musicScale: [0, 2, 3, 7, 8, 11],
    sponsorNames: ["STEEL", "FORGE", "TITAN", "HEAVY"]
  },
  {
    id: "sky_highway",
    worldIndex: 9,
    name: "Sky Highway",
    subtitle: "Stratosphere skybridge circuit floating above sunlit clouds",
    roadWidth: 186,
    waypoints: [
      { x: 480, y: 350 },
      { x: 1180, y: 280 },
      { x: 1920, y: 360 },
      { x: 2060, y: 820 },
      { x: 1680, y: 1020 },
      { x: 1980, y: 1440 },
      { x: 1360, y: 1540 },
      { x: 880, y: 1340 },
      { x: 460, y: 1480 },
      { x: 320, y: 1020 },
      { x: 400, y: 600 }
    ],
    palette: {
      ground: "#38BDF8",
      groundDetail: "#E0F2FE",
      road: "#1E293B",
      roadEdge: "#0F172A",
      laneMark: "#FFFFFF",
      curbA: "#38BDF8",
      curbB: "#FFFFFF",
      waterOrVoid: "#0284C7",
      bannerColors: ["#0284C7", "#F8FAFC", "#F59E0B"]
    },
    props: ["cloud", "grandstand", "tire_stack"],
    hazards: ["barrier", "spikes", "oil"],
    musicTempo: 152,
    musicRootHz: 293.66,
    musicScale: [0, 2, 4, 7, 9, 12],
    sponsorNames: ["AERO", "STRATO", "ZENITH", "JET"]
  },
  {
    id: "grand_championship",
    worldIndex: 10,
    name: "Grand Championship",
    subtitle: "The ultimate floodlit world stadium finale under roaring crowds",
    roadWidth: 188,
    waypoints: [
      { x: 460, y: 340 },
      { x: 1220, y: 280 },
      { x: 1960, y: 350 },
      { x: 2060, y: 740 },
      { x: 1560, y: 840 },
      { x: 1620, y: 1140 },
      { x: 2020, y: 1260 },
      { x: 1820, y: 1540 },
      { x: 1080, y: 1520 },
      { x: 520, y: 1440 },
      { x: 320, y: 940 }
    ],
    palette: {
      ground: "#166534",
      groundDetail: "#14532D",
      road: "#1E293B",
      roadEdge: "#090D16",
      laneMark: "#FACC15",
      curbA: "#EF4444",
      curbB: "#FFFFFF",
      bannerColors: ["#FACC15", "#EF4444", "#2563EB", "#10B981"]
    },
    props: ["grandstand", "building", "tire_stack", "tent"],
    hazards: ["barrier", "spikes", "barrel", "oil"],
    musicTempo: 156,
    musicRootHz: 220,
    musicScale: [0, 2, 4, 5, 7, 9, 11],
    sponsorNames: ["CHAMPION", "APEX GP", "ULTIMATE", "GOLD"]
  }
];

// src/game/logic/physics.ts
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3)
  };
}
function buildTrackGeometry(waypoints, roadWidth, stepsPerSegment = 28) {
  const n = waypoints.length;
  const rawPoints = [];
  for (let i = 0; i < n; i++) {
    const p0 = waypoints[(i - 1 + n) % n];
    const p1 = waypoints[i];
    const p2 = waypoints[(i + 1) % n];
    const p3 = waypoints[(i + 2) % n];
    for (let s = 0; s < stepsPerSegment; s++) {
      rawPoints.push(catmullRom(p0, p1, p2, p3, s / stepsPerSegment));
    }
  }
  const samples = [];
  let accumDist = 0;
  const m = rawPoints.length;
  for (let i = 0; i < m; i++) {
    const curr = rawPoints[i];
    const prev = rawPoints[(i - 1 + m) % m];
    const next = rawPoints[(i + 1) % m];
    if (i > 0) {
      accumDist += Math.hypot(curr.x - prev.x, curr.y - prev.y);
    }
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;
    samples.push({
      x: curr.x,
      y: curr.y,
      tx,
      ty,
      nx: -ty,
      ny: tx,
      angle: Math.atan2(ty, tx),
      distFromStart: accumDist
    });
  }
  const closingDist = Math.hypot(
    rawPoints[0].x - rawPoints[m - 1].x,
    rawPoints[0].y - rawPoints[m - 1].y
  );
  return {
    samples,
    totalLength: accumDist + closingDist,
    roadWidth
  };
}
function projectPointToTrack(x, y, geometry, hintIndex) {
  const { samples, roadWidth } = geometry;
  const n = samples.length;
  let bestIdx = 0;
  let bestDistSq = Infinity;
  if (typeof hintIndex === "number" && hintIndex >= 0 && hintIndex < n) {
    const window = 22;
    for (let offset = -window; offset <= window; offset++) {
      const idx = (hintIndex + offset + n) % n;
      const dx2 = x - samples[idx].x;
      const dy2 = y - samples[idx].y;
      const d2 = dx2 * dx2 + dy2 * dy2;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = idx;
      }
    }
  }
  const fallbackThresh = roadWidth * 0.9;
  if (bestDistSq > fallbackThresh * fallbackThresh) {
    for (let i = 0; i < n; i++) {
      const dx2 = x - samples[i].x;
      const dy2 = y - samples[i].y;
      const d2 = dx2 * dx2 + dy2 * dy2;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }
  }
  const s = samples[bestIdx];
  const dx = x - s.x;
  const dy = y - s.y;
  const signedOffset = dx * s.nx + dy * s.ny;
  return {
    sampleIndex: bestIdx,
    trackDist: s.distFromStart,
    lateralDist: Math.sqrt(bestDistSq),
    signedOffset,
    sample: s
  };
}
function stepRaceLapProgress(state, currTrackDist, totalLength, targetLaps) {
  if (state.raceState === "FINISHED") {
    return {
      nextState: {
        ...state,
        lap: targetLaps,
        totalProgress: targetLaps * totalLength
      },
      crossedFinishForward: false,
      justFinished: false
    };
  }
  let { lap, checkpointsCleared } = state;
  let raceState = state.raceState;
  const prev = state.prevTrackDist;
  const crossedForward = prev > totalLength * 0.75 && currTrackDist < totalLength * 0.25;
  const crossedBackward = prev < totalLength * 0.25 && currTrackDist > totalLength * 0.75;
  let crossedFinishForward = false;
  let justFinished = false;
  if (crossedForward) {
    if (lap < 0) {
      lap = 0;
      checkpointsCleared = 0;
    } else if (checkpointsCleared === 3) {
      lap += 1;
      checkpointsCleared = 0;
      crossedFinishForward = true;
      if (lap >= targetLaps) {
        lap = targetLaps;
        raceState = "FINISHED";
        justFinished = true;
      }
    }
  } else if (!crossedBackward && lap >= 0) {
    const frac = totalLength > 0 ? currTrackDist / totalLength : 0;
    if (checkpointsCleared === 0 && frac >= 0.2 && frac < 0.52) {
      checkpointsCleared = 1;
    } else if (checkpointsCleared === 1 && frac >= 0.45 && frac < 0.78) {
      checkpointsCleared = 2;
    } else if (checkpointsCleared === 2 && frac >= 0.7) {
      checkpointsCleared = 3;
    }
  }
  let totalProgress;
  if (raceState === "FINISHED") {
    totalProgress = targetLaps * totalLength;
  } else if (lap < 0) {
    totalProgress = currTrackDist - totalLength;
  } else if (checkpointsCleared === 0 && currTrackDist > totalLength * 0.75) {
    totalProgress = lap * totalLength + (currTrackDist - totalLength);
  } else {
    totalProgress = lap * totalLength + currTrackDist;
  }
  return {
    nextState: {
      lap,
      prevTrackDist: currTrackDist,
      checkpointsCleared,
      totalProgress,
      raceState
    },
    crossedFinishForward,
    justFinished
  };
}

// src/shared/roles.ts
function sanitizeRole(raw) {
  if (raw === "owner" || raw === "admin" || raw === "yt" || raw === "player") {
    return raw;
  }
  return "player";
}
var ALLOWED_YOUTUBE_HOSTS = /* @__PURE__ */ new Set(["youtube.com", "www.youtube.com", "m.youtube.com"]);
function validateYouTubeChannelUrl(raw) {
  if (typeof raw !== "string") {
    return { valid: false, normalizedUrl: "", handleOrId: "", error: "Enter a YouTube channel URL." };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, normalizedUrl: "", handleOrId: "", error: "Enter a YouTube channel URL." };
  }
  if (trimmed.length > 256) {
    return { valid: false, normalizedUrl: "", handleOrId: "", error: "URL is too long (max 256 characters)." };
  }
  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    if (candidate.startsWith("@")) {
      candidate = `https://www.youtube.com/${candidate}`;
    } else if (/^(www\.|m\.)?youtube\.com\//i.test(candidate)) {
      candidate = `https://${candidate}`;
    } else {
      return {
        valid: false,
        normalizedUrl: "",
        handleOrId: "",
        error: "Use a valid YouTube channel link like https://www.youtube.com/@YourChannel"
      };
    }
  }
  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      valid: false,
      normalizedUrl: "",
      handleOrId: "",
      error: "Invalid URL format. Example: https://www.youtube.com/@YourChannel"
    };
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { valid: false, normalizedUrl: "", handleOrId: "", error: "Only HTTPS YouTube links are allowed." };
  }
  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_YOUTUBE_HOSTS.has(host)) {
    return {
      valid: false,
      normalizedUrl: "",
      handleOrId: "",
      error: "Link must be on youtube.com (e.g. https://www.youtube.com/@YourChannel)."
    };
  }
  const path2 = parsed.pathname.replace(/\/+$/, "");
  const handleMatch = path2.match(/^\/@([A-Za-z0-9_.\-]{2,64})$/);
  const channelIdMatch = path2.match(/^\/channel\/(UC[A-Za-z0-9_\-]{10,48})$/);
  const customMatch = path2.match(/^\/c\/([A-Za-z0-9_.\-]{2,64})$/);
  const userMatch = path2.match(/^\/user\/([A-Za-z0-9_.\-]{2,64})$/);
  const matched = handleMatch ?? channelIdMatch ?? customMatch ?? userMatch;
  if (!matched) {
    return {
      valid: false,
      normalizedUrl: "",
      handleOrId: "",
      error: "Use a channel URL ending in /@handle, /channel/UC..., /c/name, or /user/name."
    };
  }
  const canonicalPath = handleMatch ? `/@${handleMatch[1]}` : channelIdMatch ? `/channel/${channelIdMatch[1]}` : customMatch ? `/c/${customMatch[1]}` : `/user/${userMatch[1]}`;
  return {
    valid: true,
    normalizedUrl: `https://www.youtube.com${canonicalPath}`,
    handleOrId: handleMatch ? `@${handleMatch[1]}` : matched[1]
  };
}

// src/shared/multiplayer.ts
var AVATAR_OPTIONS = [
  { id: "helmet_apex", label: "Apex", symbol: "A", defaultColor: "#0EA5E9" },
  { id: "helmet_blaze", label: "Blaze", symbol: "B", defaultColor: "#F97316" },
  { id: "helmet_bolt", label: "Volt", symbol: "V", defaultColor: "#FACC15" },
  { id: "helmet_nitro", label: "Nitro", symbol: "N", defaultColor: "#EF4444" },
  { id: "helmet_drift", label: "Drift", symbol: "D", defaultColor: "#10B981" },
  { id: "helmet_turbo", label: "Turbo", symbol: "T", defaultColor: "#8B5CF6" },
  { id: "helmet_nova", label: "Nova", symbol: "X", defaultColor: "#EC4899" },
  { id: "helmet_titan", label: "Titan", symbol: "Z", defaultColor: "#06B6D4" }
];
var MIN_NAME_LENGTH = 2;
var MAX_NAME_LENGTH = 16;
function sanitizePlayerName(raw) {
  if (typeof raw !== "string") {
    return { valid: false, name: "", error: "Name must be text." };
  }
  const stripped = raw.replace(/<[^>]*>/g, "").replace(/[<>'"`\\\/{}\[\]]/g, "").replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim();
  if (stripped.length < MIN_NAME_LENGTH) {
    return {
      valid: false,
      name: stripped,
      error: `Name must be at least ${MIN_NAME_LENGTH} characters.`
    };
  }
  if (stripped.length > MAX_NAME_LENGTH) {
    return {
      valid: false,
      name: stripped.slice(0, MAX_NAME_LENGTH).trim(),
      error: `Name must be ${MAX_NAME_LENGTH} characters or fewer.`
    };
  }
  const safeOnly = stripped.replace(/[^a-zA-Z0-9 _\-.]/g, "").trim();
  if (safeOnly.length < MIN_NAME_LENGTH) {
    return {
      valid: false,
      name: safeOnly,
      error: "Use letters, numbers, spaces, - or _."
    };
  }
  return { valid: true, name: safeOnly };
}
function sanitizeHexColor(raw, fallback = "#0EA5E9") {
  if (typeof raw === "string" && /^#[0-9a-fA-F]{6}$/.test(raw)) {
    return raw.toUpperCase();
  }
  return fallback;
}
function sanitizeAvatarId(raw) {
  if (typeof raw === "string" && AVATAR_OPTIONS.some((a) => a.id === raw)) {
    return raw;
  }
  return AVATAR_OPTIONS[0].id;
}
function sanitizeRoomCode(raw) {
  if (typeof raw !== "string") return "";
  return raw.toUpperCase().replace(/\b(ROOM|CODE)\b/g, " ").replace(/[^A-Z0-9]/g, "").slice(0, 6);
}
function sanitizePlayerId(raw) {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim();
  if (/^[a-zA-Z0-9_-]{6,128}$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}
var MULTIPLAYER_DISCONNECT_GRACE_LOBBY_MS = 2e4;
var MULTIPLAYER_DISCONNECT_GRACE_RACE_MS = 3e4;
var MULTIPLAYER_FINISH_GRACE_MS = 25e3;
var MULTIPLAYER_COUNTDOWN_MS = 3e3;

// src/server/roomManager.ts
var VALID_SKINS = /* @__PURE__ */ new Set([
  "solid",
  "racing_stripes",
  "flames",
  "carbon",
  "neon_grid",
  "gold_chrome"
]);
var CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}
function getValidTrack(trackId) {
  return TRACKS.find((t) => t.id === trackId) ?? TRACKS[0];
}
function getValidCar(carId) {
  return CARS.find((c) => c.id === carId) ?? CARS[0];
}
var MultiplayerRoomManager = class {
  constructor() {
    this.rooms = /* @__PURE__ */ new Map();
    this.playerToRoom = /* @__PURE__ */ new Map();
    this.socketToPlayer = /* @__PURE__ */ new Map();
    this.leaderboard = /* @__PURE__ */ new Map();
    this.geometryCache = /* @__PURE__ */ new Map();
  }
  getGeometry(trackId) {
    let geom = this.geometryCache.get(trackId);
    if (!geom) {
      const track = getValidTrack(trackId);
      geom = buildTrackGeometry(track.waypoints, track.roadWidth);
      this.geometryCache.set(trackId, geom);
    }
    return geom;
  }
  normalizeSessionData(raw) {
    const playerId = sanitizePlayerId(raw.playerId);
    if (!playerId) {
      return { ok: false, error: "Invalid player ID." };
    }
    const nameCheck = sanitizePlayerName(raw.displayName);
    if (!nameCheck.valid) {
      return { ok: false, error: nameCheck.error ?? "Invalid display name." };
    }
    const car = getValidCar(raw.carId);
    const skinRaw = raw.carSkin;
    const carSkin = VALID_SKINS.has(skinRaw) ? skinRaw : "solid";
    return {
      ok: true,
      data: {
        playerId,
        displayName: nameCheck.name,
        avatarId: sanitizeAvatarId(raw.avatarId),
        avatarColor: sanitizeHexColor(raw.avatarColor, "#0EA5E9"),
        carId: car.id,
        carName: car.name,
        carColor: sanitizeHexColor(raw.carColor, car.defaultColor),
        carSkin,
        role: sanitizeRole(raw.role),
        nameTagColor: sanitizeHexColor(raw.nameTagColor, "#F8FAFC")
      }
    };
  }
  bindSocket(socketId, playerId) {
    this.socketToPlayer.set(socketId, playerId);
  }
  getPlayerIdBySocket(socketId) {
    return this.socketToPlayer.get(socketId);
  }
  getRoomCodeByPlayer(playerId) {
    return this.playerToRoom.get(playerId);
  }
  getRoomView(code) {
    const room = this.rooms.get(code);
    if (!room) return null;
    return this.toRoomStateView(room);
  }
  updateProfile(session, socketId) {
    this.bindSocket(socketId, session.playerId);
    const roomCode = this.playerToRoom.get(session.playerId);
    if (!roomCode) return null;
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    const player = room.players.get(session.playerId);
    if (!player) return null;
    player.socketId = socketId;
    player.connected = true;
    player.disconnectedAt = null;
    player.displayName = session.displayName;
    player.avatarId = session.avatarId;
    player.avatarColor = session.avatarColor;
    if (session.role) player.role = session.role;
    if (session.nameTagColor) player.nameTagColor = session.nameTagColor;
    if (room.status === "waiting" || room.status === "finished") {
      player.carId = session.carId;
      player.carName = session.carName;
      player.carColor = session.carColor;
      player.carSkin = session.carSkin;
    }
    return this.toRoomStateView(room);
  }
  listPublicRooms() {
    const list = [];
    for (const room of this.rooms.values()) {
      if (!room.settings.isPublic) continue;
      if (room.status !== "waiting") continue;
      const connectedPlayers = [...room.players.values()].filter((p) => p.connected);
      if (connectedPlayers.length === 0) continue;
      const host = room.players.get(room.hostPlayerId);
      list.push({
        code: room.code,
        hostName: host?.displayName ?? connectedPlayers[0].displayName,
        trackId: room.settings.trackId,
        laps: room.settings.laps,
        playerCount: room.players.size,
        maxPlayers: room.settings.maxPlayers,
        status: room.status
      });
    }
    return list;
  }
  getLeaderboard(limit = 50) {
    return [...this.leaderboard.values()].sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.wins !== a.wins) return b.wins - a.wins;
      return a.bestFinish - b.bestFinish;
    }).slice(0, limit);
  }
  generateRoomCode() {
    for (let attempt = 0; attempt < 100; attempt++) {
      let code = "";
      for (let i = 0; i < 6; i++) {
        code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return `R${Date.now().toString(36).toUpperCase().slice(-5)}`;
  }
  sanitizeSettings(raw) {
    const track = getValidTrack(raw.trackId);
    const laps = clamp(Math.round(Number(raw.laps ?? 2) || 2), 1, 5);
    const maxPlayers = clamp(Math.round(Number(raw.maxPlayers ?? 8) || 8), 2, 8);
    const isPublic = raw.isPublic !== false;
    return {
      trackId: track.id,
      laps,
      maxPlayers,
      isPublic
    };
  }
  makeInternalPlayer(session, socketId, isHost, gridIndex, geometry) {
    const n = geometry.samples.length;
    const row = Math.floor(gridIndex / 2);
    const col = gridIndex % 2 === 0 ? -1 : 1;
    const sampleIdx = (n - 6 - row * 4 + n) % n;
    const s = geometry.samples[sampleIdx];
    const lateral = col * (geometry.roadWidth * 0.18);
    return {
      ...session,
      socketId,
      isHost,
      ready: isHost,
      connected: true,
      disconnectedAt: null,
      gridIndex,
      x: s.x + s.nx * lateral,
      y: s.y + s.ny * lateral,
      vx: 0,
      vy: 0,
      angle: s.angle,
      speed: 0,
      isNitroActive: false,
      isDrifting: false,
      isSpinning: false,
      jumpTimer: 0,
      shieldTimer: 0,
      lap: -1,
      prevTrackDist: s.distFromStart,
      checkpointsCleared: 0,
      totalProgress: s.distFromStart - geometry.totalLength,
      position: gridIndex + 1,
      raceState: "RACING",
      finishTimeMs: 0,
      finishOrder: 0,
      lastUpdateAt: Date.now(),
      lastSeq: -1
    };
  }
  resetGridPositions(room) {
    const geometry = this.getGeometry(room.settings.trackId);
    room.geometry = geometry;
    const n = geometry.samples.length;
    let idx = 0;
    for (const p of room.players.values()) {
      const row = Math.floor(idx / 2);
      const col = idx % 2 === 0 ? -1 : 1;
      const sampleIdx = (n - 6 - row * 4 + n) % n;
      const s = geometry.samples[sampleIdx];
      const lateral = col * (geometry.roadWidth * 0.18);
      p.gridIndex = idx;
      p.x = s.x + s.nx * lateral;
      p.y = s.y + s.ny * lateral;
      p.vx = 0;
      p.vy = 0;
      p.angle = s.angle;
      p.speed = 0;
      p.isNitroActive = false;
      p.isDrifting = false;
      p.isSpinning = false;
      p.jumpTimer = 0;
      p.shieldTimer = 0;
      p.lap = -1;
      p.prevTrackDist = s.distFromStart;
      p.checkpointsCleared = 0;
      p.totalProgress = s.distFromStart - geometry.totalLength;
      p.position = idx + 1;
      p.raceState = "RACING";
      p.finishTimeMs = 0;
      p.finishOrder = 0;
      p.lastSeq = -1;
      p.lastUpdateAt = Date.now();
      idx++;
    }
  }
  createRoom(session, socketId, rawSettings, now = Date.now()) {
    const left = this.leaveRoom(session.playerId, now);
    this.bindSocket(socketId, session.playerId);
    const settings = this.sanitizeSettings(rawSettings);
    const code = this.generateRoomCode();
    const geometry = this.getGeometry(settings.trackId);
    const room = {
      code,
      hostPlayerId: session.playerId,
      status: "waiting",
      settings,
      players: /* @__PURE__ */ new Map(),
      raceStartAt: null,
      firstFinishAt: null,
      raceEndsAt: null,
      finishCount: 0,
      geometry,
      results: null,
      createdAt: now
    };
    const hostPlayer = this.makeInternalPlayer(session, socketId, true, 0, geometry);
    room.players.set(session.playerId, hostPlayer);
    this.rooms.set(code, room);
    this.playerToRoom.set(session.playerId, code);
    const previousRoom = left.roomCode && left.roomCode !== code ? { roomCode: left.roomCode, room: left.room, results: left.results } : void 0;
    return { ok: true, room: this.toRoomStateView(room), previousRoom };
  }
  joinRoom(session, socketId, rawCode, now = Date.now()) {
    const code = sanitizeRoomCode(rawCode);
    if (code.length < 4) {
      return { ok: false, error: "Enter a valid 6-character room code." };
    }
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: `Room "${code}" was not found.` };
    }
    this.bindSocket(socketId, session.playerId);
    const existing = room.players.get(session.playerId);
    if (existing) {
      existing.socketId = socketId;
      existing.connected = true;
      existing.disconnectedAt = null;
      existing.displayName = session.displayName;
      existing.avatarId = session.avatarId;
      existing.avatarColor = session.avatarColor;
      if (session.role) existing.role = session.role;
      if (session.nameTagColor) existing.nameTagColor = session.nameTagColor;
      if (room.status === "waiting" || room.status === "finished") {
        existing.carId = session.carId;
        existing.carName = session.carName;
        existing.carColor = session.carColor;
        existing.carSkin = session.carSkin;
      }
      this.playerToRoom.set(session.playerId, code);
      return { ok: true, room: this.toRoomStateView(room), rejoined: true };
    }
    if (room.status !== "waiting") {
      return { ok: false, error: "This race has already started." };
    }
    if (room.players.size >= room.settings.maxPlayers) {
      return { ok: false, error: `Room "${code}" is full (${room.players.size}/${room.settings.maxPlayers}).` };
    }
    const left = this.leaveRoom(session.playerId, now);
    const previousRoom = left.roomCode && left.roomCode !== code ? { roomCode: left.roomCode, room: left.room, results: left.results } : void 0;
    const player = this.makeInternalPlayer(
      session,
      socketId,
      false,
      room.players.size,
      room.geometry
    );
    room.players.set(session.playerId, player);
    this.playerToRoom.set(session.playerId, code);
    return { ok: true, room: this.toRoomStateView(room), rejoined: false, previousRoom };
  }
  quickMatch(session, socketId, now = Date.now()) {
    this.bindSocket(socketId, session.playerId);
    let candidate = null;
    for (const room of this.rooms.values()) {
      if (!room.settings.isPublic || room.status !== "waiting") continue;
      if (room.players.size >= room.settings.maxPlayers) continue;
      if (room.players.has(session.playerId)) {
        const rejoined = this.joinRoom(session, socketId, room.code, now);
        if (rejoined.ok && rejoined.room) {
          return { ok: true, matched: true, room: rejoined.room, previousRoom: rejoined.previousRoom };
        }
      }
      if (!candidate || room.players.size > candidate.players.size) {
        candidate = room;
      }
    }
    if (candidate) {
      const joined = this.joinRoom(session, socketId, candidate.code, now);
      if (joined.ok && joined.room) {
        return { ok: true, matched: true, room: joined.room, previousRoom: joined.previousRoom };
      }
    }
    const created = this.createRoom(
      session,
      socketId,
      { trackId: "jungle_valley", laps: 2, maxPlayers: 8, isPublic: true },
      now
    );
    return { ok: true, matched: false, room: created.room, previousRoom: created.previousRoom };
  }
  setReady(playerId, ready) {
    const code = this.playerToRoom.get(playerId);
    if (!code) return { ok: false, error: "You are not in a room." };
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: "Room not found." };
    const player = room.players.get(playerId);
    if (!player) return { ok: false, error: "Player not found in room." };
    if (room.status !== "waiting") {
      return { ok: false, error: "Cannot change ready status during a race." };
    }
    player.ready = Boolean(ready);
    return { ok: true, room: this.toRoomStateView(room) };
  }
  updateRoomSettings(playerId, rawSettings) {
    const code = this.playerToRoom.get(playerId);
    if (!code) return { ok: false, error: "You are not in a room." };
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: "Room not found." };
    if (room.hostPlayerId !== playerId) {
      return { ok: false, error: "Only the host can change race settings." };
    }
    if (room.status !== "waiting") {
      return { ok: false, error: "Cannot change settings while racing." };
    }
    const merged = this.sanitizeSettings({
      ...room.settings,
      ...rawSettings,
      maxPlayers: Math.max(room.players.size, Number(rawSettings.maxPlayers ?? room.settings.maxPlayers))
    });
    room.settings = merged;
    this.resetGridPositions(room);
    return { ok: true, room: this.toRoomStateView(room) };
  }
  startRace(playerId, now = Date.now()) {
    const code = this.playerToRoom.get(playerId);
    if (!code) return { ok: false, error: "You are not in a room." };
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: "Room not found." };
    if (room.hostPlayerId !== playerId) {
      return { ok: false, error: "Only the host can start the race." };
    }
    if (room.status !== "waiting") {
      return { ok: false, error: "Race is already in progress." };
    }
    const connected = [...room.players.values()].filter((p) => p.connected);
    if (connected.length < 2) {
      return {
        ok: false,
        error: "At least 2 connected players are required to start an online race."
      };
    }
    const unready = connected.filter((p) => !p.isHost && !p.ready);
    if (unready.length > 0) {
      return {
        ok: false,
        error: `Waiting for ${unready.map((p) => p.displayName).join(", ")} to be ready.`
      };
    }
    for (const [id, p] of room.players.entries()) {
      if (!p.connected) {
        room.players.delete(id);
        this.playerToRoom.delete(id);
      }
    }
    this.resetGridPositions(room);
    room.status = "countdown";
    room.raceStartAt = now + MULTIPLAYER_COUNTDOWN_MS;
    room.firstFinishAt = null;
    room.raceEndsAt = null;
    room.finishCount = 0;
    room.results = null;
    return { ok: true, room: this.toRoomStateView(room) };
  }
  returnToLobby(playerId) {
    const code = this.playerToRoom.get(playerId);
    if (!code) return { ok: false, error: "You are not in a room." };
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: "Room not found." };
    if (room.hostPlayerId !== playerId && room.status !== "finished") {
      return { ok: false, error: "Only the host can return to the lobby." };
    }
    for (const [id, p] of room.players.entries()) {
      if (!p.connected) {
        room.players.delete(id);
        this.playerToRoom.delete(id);
      }
    }
    this.ensureHostAssigned(room);
    room.status = "waiting";
    room.raceStartAt = null;
    room.firstFinishAt = null;
    room.raceEndsAt = null;
    room.finishCount = 0;
    room.results = null;
    for (const p of room.players.values()) {
      p.ready = p.isHost;
    }
    this.resetGridPositions(room);
    return { ok: true, room: this.toRoomStateView(room) };
  }
  leaveRoom(playerId, now = Date.now()) {
    const code = this.playerToRoom.get(playerId);
    if (!code) return { roomCode: null, room: null };
    const room = this.rooms.get(code);
    this.playerToRoom.delete(playerId);
    if (!room) return { roomCode: code, room: null };
    room.players.delete(playerId);
    if (room.players.size === 0) {
      this.rooms.delete(code);
      return { roomCode: code, room: null };
    }
    this.ensureHostAssigned(room);
    let results;
    if (room.status === "racing" || room.status === "countdown") {
      const maybeRes = this.checkRaceCompletion(room, now);
      if (maybeRes) results = maybeRes;
    }
    return { roomCode: code, room: this.toRoomStateView(room), results };
  }
  handleDisconnect(socketId, now = Date.now()) {
    const playerId = this.socketToPlayer.get(socketId);
    this.socketToPlayer.delete(socketId);
    if (!playerId) return {};
    const code = this.playerToRoom.get(playerId);
    if (!code) return { playerId };
    const room = this.rooms.get(code);
    if (!room) {
      this.playerToRoom.delete(playerId);
      return { playerId };
    }
    const player = room.players.get(playerId);
    if (!player || player.socketId !== socketId) {
      return { playerId, roomCode: code, room: this.toRoomStateView(room) };
    }
    player.connected = false;
    player.disconnectedAt = now;
    if (player.isHost) {
      this.ensureHostAssigned(room);
    }
    return { playerId, roomCode: code, room: this.toRoomStateView(room) };
  }
  sweepExpiredDisconnects(now = Date.now()) {
    const updates = [];
    for (const room of [...this.rooms.values()]) {
      const grace = room.status === "racing" || room.status === "countdown" ? MULTIPLAYER_DISCONNECT_GRACE_RACE_MS : MULTIPLAYER_DISCONNECT_GRACE_LOBBY_MS;
      let changed = false;
      for (const [id, p] of [...room.players.entries()]) {
        if (!p.connected && p.disconnectedAt !== null && now - p.disconnectedAt >= grace) {
          room.players.delete(id);
          this.playerToRoom.delete(id);
          changed = true;
        }
      }
      if (room.players.size === 0) {
        this.rooms.delete(room.code);
        updates.push({ roomCode: room.code, room: null });
        continue;
      }
      if (changed) {
        this.ensureHostAssigned(room);
      }
      let results;
      if (room.status === "racing" || room.status === "countdown") {
        const maybeRes = this.checkRaceCompletion(room, now);
        if (maybeRes) {
          results = maybeRes;
          changed = true;
        }
      }
      if (changed) {
        updates.push({ roomCode: room.code, room: this.toRoomStateView(room), results });
      }
    }
    return updates;
  }
  tickRooms(now = Date.now()) {
    const events = [];
    for (const room of this.rooms.values()) {
      if (room.status === "countdown" && room.raceStartAt !== null && now >= room.raceStartAt) {
        room.status = "racing";
        events.push({
          roomCode: room.code,
          statusChanged: this.toRoomStateView(room)
        });
      }
      if (room.status === "racing") {
        this.recomputePositions(room);
        const results = this.checkRaceCompletion(room, now);
        events.push({
          roomCode: room.code,
          snapshot: this.buildSnapshot(room, now),
          results: results ?? void 0,
          statusChanged: results ? this.toRoomStateView(room) : void 0
        });
      }
    }
    return events;
  }
  applyClientCarUpdate(playerId, payload, now = Date.now()) {
    const code = this.playerToRoom.get(playerId);
    if (!code) return {};
    const room = this.rooms.get(code);
    if (!room || room.status !== "racing" || room.raceStartAt === null) return {};
    const player = room.players.get(playerId);
    if (!player) return {};
    if (player.raceState === "FINISHED") {
      return { roomCode: code };
    }
    const seq = Number(payload.seq);
    if (!Number.isFinite(seq) || seq <= player.lastSeq) {
      return { roomCode: code };
    }
    const rawX = Number(payload.x);
    const rawY = Number(payload.y);
    if (!Number.isFinite(rawX) || !Number.isFinite(rawY)) return { roomCode: code };
    const clampedX = clamp(rawX, 40, 2360);
    const clampedY = clamp(rawY, 40, 1760);
    const dtSec = Math.max(0.02, Math.min(0.6, (now - player.lastUpdateAt) / 1e3));
    const movedDist = Math.hypot(clampedX - player.x, clampedY - player.y);
    const maxAllowedMove = 1050 * dtSec + 45;
    if (movedDist > maxAllowedMove && player.lastSeq >= 0) {
      return { roomCode: code };
    }
    player.x = clampedX;
    player.y = clampedY;
    player.vx = Number.isFinite(payload.vx) ? clamp(payload.vx, -1100, 1100) : 0;
    player.vy = Number.isFinite(payload.vy) ? clamp(payload.vy, -1100, 1100) : 0;
    player.angle = Number.isFinite(payload.angle) ? payload.angle : player.angle;
    player.speed = Number.isFinite(payload.speed) ? clamp(payload.speed, 0, 1100) : 0;
    player.isNitroActive = Boolean(payload.isNitroActive);
    player.isDrifting = Boolean(payload.isDrifting);
    player.isSpinning = Boolean(payload.isSpinning);
    player.jumpTimer = Number.isFinite(payload.jumpTimer) ? clamp(payload.jumpTimer, 0, 2) : 0;
    player.shieldTimer = Number.isFinite(payload.shieldTimer) ? clamp(payload.shieldTimer, 0, 15) : 0;
    player.lastSeq = seq;
    player.lastUpdateAt = now;
    const proj = projectPointToTrack(player.x, player.y, room.geometry);
    const lapStep = stepRaceLapProgress(
      {
        lap: player.lap,
        prevTrackDist: player.prevTrackDist,
        checkpointsCleared: player.checkpointsCleared,
        totalProgress: player.totalProgress,
        raceState: player.raceState
      },
      proj.trackDist,
      room.geometry.totalLength,
      room.settings.laps
    );
    player.lap = lapStep.nextState.lap;
    player.prevTrackDist = lapStep.nextState.prevTrackDist;
    player.checkpointsCleared = lapStep.nextState.checkpointsCleared;
    player.totalProgress = lapStep.nextState.totalProgress;
    let justFinished = false;
    if (lapStep.justFinished) {
      player.raceState = "FINISHED";
      player.lap = room.settings.laps;
      player.finishOrder = ++room.finishCount;
      player.finishTimeMs = Math.max(1e3, now - room.raceStartAt);
      justFinished = true;
      if (room.firstFinishAt === null) {
        room.firstFinishAt = now;
        room.raceEndsAt = now + MULTIPLAYER_FINISH_GRACE_MS;
      }
    }
    this.recomputePositions(room);
    const results = this.checkRaceCompletion(room, now) ?? void 0;
    return {
      roomCode: code,
      justFinished,
      results,
      roomView: justFinished || results ? this.toRoomStateView(room) : void 0
    };
  }
  ensureHostAssigned(room) {
    const currentHost = room.players.get(room.hostPlayerId);
    if (currentHost && currentHost.connected) {
      for (const p of room.players.values()) {
        p.isHost = p.playerId === currentHost.playerId;
      }
      return;
    }
    const candidates = [...room.players.values()];
    const nextHost = candidates.find((p) => p.connected) ?? candidates[0];
    if (!nextHost) return;
    room.hostPlayerId = nextHost.playerId;
    for (const p of room.players.values()) {
      p.isHost = p.playerId === nextHost.playerId;
      if (p.isHost && room.status === "waiting") {
        p.ready = true;
      }
    }
  }
  recomputePositions(room) {
    const sorted = [...room.players.values()].sort((a, b) => {
      if (a.raceState === "FINISHED" && b.raceState === "FINISHED") {
        if (a.finishTimeMs !== b.finishTimeMs) return a.finishTimeMs - b.finishTimeMs;
        return a.finishOrder - b.finishOrder;
      }
      if (a.raceState === "FINISHED") return -1;
      if (b.raceState === "FINISHED") return 1;
      return b.totalProgress - a.totalProgress;
    });
    sorted.forEach((p, idx) => {
      p.position = idx + 1;
    });
  }
  checkRaceCompletion(room, now) {
    if (room.status === "finished" || room.status === "waiting") return null;
    if (room.raceStartAt === null) return null;
    const allPlayers = [...room.players.values()];
    const connected = allPlayers.filter((p) => p.connected);
    const allConnectedFinished = connected.length > 0 && connected.every((p) => p.raceState === "FINISHED");
    const graceExpired = room.raceEndsAt !== null && now >= room.raceEndsAt;
    if (!allConnectedFinished && !graceExpired && connected.length > 0) {
      return null;
    }
    this.recomputePositions(room);
    room.status = "finished";
    const elapsedMs = Math.max(0, now - room.raceStartAt);
    const sorted = [...allPlayers].sort((a, b) => a.position - b.position);
    const standings = sorted.map((p, idx) => {
      const completedLaps = p.raceState === "FINISHED" ? room.settings.laps : Math.max(0, Math.min(room.settings.laps, p.lap));
      return {
        playerId: p.playerId,
        displayName: p.displayName,
        avatarId: p.avatarId,
        avatarColor: p.avatarColor,
        carId: p.carId,
        carName: p.carName,
        carColor: p.carColor,
        position: idx + 1,
        finishTimeMs: p.raceState === "FINISHED" ? p.finishTimeMs : elapsedMs,
        completedLaps,
        totalLaps: room.settings.laps,
        finished: p.raceState === "FINISHED",
        connected: p.connected,
        role: p.role,
        nameTagColor: p.nameTagColor
      };
    });
    const winner = standings[0];
    const results = {
      roomCode: room.code,
      trackId: room.settings.trackId,
      laps: room.settings.laps,
      finishedAt: now,
      winnerPlayerId: winner?.playerId ?? "",
      winnerName: winner?.displayName ?? "Unknown",
      winnerCarName: winner?.carName ?? "",
      standings
    };
    room.results = results;
    this.recordLeaderboardResults(results, now);
    return results;
  }
  recordLeaderboardResults(results, now) {
    const pointsTable = [25, 18, 15, 12, 10, 8, 6, 4];
    for (const row of results.standings) {
      const prev = this.leaderboard.get(row.playerId);
      const earnedPts = row.finished ? pointsTable[row.position - 1] ?? 2 : 1;
      const didWin = row.position === 1 && row.finished;
      const didPodium = row.position <= 3 && row.finished;
      if (prev) {
        prev.displayName = row.displayName;
        prev.avatarId = row.avatarId;
        prev.avatarColor = row.avatarColor;
        prev.lastCarName = row.carName;
        prev.races += 1;
        prev.wins += didWin ? 1 : 0;
        prev.podiums += didPodium ? 1 : 0;
        prev.bestFinish = Math.min(prev.bestFinish, row.position);
        prev.points += earnedPts;
        prev.updatedAt = now;
        prev.role = row.role;
        prev.nameTagColor = row.nameTagColor;
      } else {
        this.leaderboard.set(row.playerId, {
          playerId: row.playerId,
          displayName: row.displayName,
          avatarId: row.avatarId,
          avatarColor: row.avatarColor,
          lastCarName: row.carName,
          wins: didWin ? 1 : 0,
          races: 1,
          podiums: didPodium ? 1 : 0,
          bestFinish: row.position,
          points: earnedPts,
          updatedAt: now,
          role: row.role,
          nameTagColor: row.nameTagColor
        });
      }
    }
  }
  buildSnapshot(room, now) {
    const racers = [...room.players.values()].map((p) => ({
      playerId: p.playerId,
      displayName: p.displayName,
      x: p.x,
      y: p.y,
      vx: p.vx,
      vy: p.vy,
      angle: p.angle,
      speed: p.speed,
      isNitroActive: p.isNitroActive,
      isDrifting: p.isDrifting,
      isSpinning: p.isSpinning,
      jumpTimer: p.jumpTimer,
      shieldTimer: p.shieldTimer,
      lap: Math.max(0, p.lap),
      checkpointsCleared: p.checkpointsCleared,
      totalProgress: p.totalProgress,
      position: p.position,
      raceState: p.raceState,
      finishTimeMs: p.finishTimeMs,
      finishOrder: p.finishOrder,
      connected: p.connected,
      role: p.role,
      nameTagColor: p.nameTagColor
    }));
    return {
      roomCode: room.code,
      serverTime: now,
      elapsedMs: room.raceStartAt !== null ? Math.max(0, now - room.raceStartAt) : 0,
      racers
    };
  }
  toRoomStateView(room) {
    const players = [...room.players.values()].sort((a, b) => a.gridIndex - b.gridIndex).map((p) => ({
      playerId: p.playerId,
      displayName: p.displayName,
      avatarId: p.avatarId,
      avatarColor: p.avatarColor,
      carId: p.carId,
      carName: p.carName,
      carColor: p.carColor,
      carSkin: p.carSkin,
      isHost: p.isHost,
      ready: p.ready,
      connected: p.connected,
      gridIndex: p.gridIndex,
      lap: Math.max(0, p.lap),
      position: p.position,
      raceState: p.raceState,
      finishTimeMs: p.finishTimeMs,
      finishOrder: p.finishOrder,
      disconnectedAt: p.disconnectedAt,
      role: p.role,
      nameTagColor: p.nameTagColor
    }));
    return {
      code: room.code,
      hostPlayerId: room.hostPlayerId,
      status: room.status,
      settings: { ...room.settings },
      players,
      raceStartAt: room.raceStartAt,
      firstFinishAt: room.firstFinishAt,
      raceEndsAt: room.raceEndsAt,
      results: room.results,
      createdAt: room.createdAt
    };
  }
};

// server.ts
var PORT = Number(process.env.PORT ?? 3e3);
var isProduction = process.env.NODE_ENV === "production";
async function bootstrap() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "64kb" }));
  const roomManager = new MultiplayerRoomManager();
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, status: "ready" });
  });
  app.get("/api/multiplayer/rooms", (_req, res) => {
    res.json({ rooms: roomManager.listPublicRooms() });
  });
  app.get("/api/multiplayer/leaderboard", (_req, res) => {
    res.json({ entries: roomManager.getLeaderboard(50) });
  });
  app.post("/api/verify-youtube", async (req, res) => {
    const rawUrl = typeof req.body?.url === "string" ? req.body.url : "";
    const check = validateYouTubeChannelUrl(rawUrl);
    if (!check.valid) {
      res.status(400).json({
        ok: false,
        isYouTuber: false,
        channelUrl: "",
        channelName: "",
        reason: check.error ?? "Invalid YouTube channel URL."
      });
      return;
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5e3);
    try {
      const response = await fetch(check.normalizedUrl, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; UltimateSpeedRacersCheck/1.0)",
          "Accept-Language": "en-US,en;q=0.9"
        }
      });
      if (response.status >= 300 && response.status < 400) {
        const loc = response.headers.get("location") ?? "";
        if (loc.includes("consent.youtube.com")) {
          res.json({
            ok: true,
            isYouTuber: false,
            needsManualReview: true,
            channelUrl: check.normalizedUrl,
            channelName: check.handleOrId,
            reason: "YouTube requested consent verification. Sent for quick Owner/Admin review."
          });
          return;
        }
      }
      if (response.status === 404) {
        res.json({
          ok: true,
          isYouTuber: false,
          channelUrl: check.normalizedUrl,
          channelName: "",
          reason: "No YouTube channel was found at that URL."
        });
        return;
      }
      if (!response.ok) {
        res.json({
          ok: true,
          isYouTuber: false,
          needsManualReview: true,
          channelUrl: check.normalizedUrl,
          channelName: check.handleOrId,
          reason: "Could not reach YouTube right now. Saved for Owner/Admin approval."
        });
        return;
      }
      const reader = response.body?.getReader();
      let html = "";
      if (reader) {
        const decoder = new TextDecoder("utf-8");
        let bytesRead = 0;
        const maxBytes = 22e4;
        while (bytesRead < maxBytes) {
          const { value, done } = await reader.read();
          if (done) break;
          if (value) {
            bytesRead += value.byteLength;
            html += decoder.decode(value, { stream: true });
          }
        }
        try {
          await reader.cancel();
        } catch {
        }
      } else {
        html = (await response.text()).slice(0, 22e4);
      }
      const hasChannelMarker = /"externalId"\s*:\s*"UC[A-Za-z0-9_\-]+"/.test(html) || /property="og:url"\s+content="https:\/\/www\.youtube\.com\/(channel\/UC|@)/.test(html) || /"channelMetadataRenderer"/.test(html) || /rel="canonical"\s+href="https:\/\/www\.youtube\.com\/(channel\/UC|@)/.test(html);
      const ogTitleMatch = html.match(/<meta\s+property="og:title"\s+content="([^"]{1,100})"/i);
      const titleMatch = html.match(/<title>([^<]{1,120})<\/title>/i);
      const rawTitle = (ogTitleMatch?.[1] ?? titleMatch?.[1] ?? check.handleOrId).replace(/\s*-\s*YouTube\s*$/i, "").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/[<>"'`\\]/g, "").trim().slice(0, 64);
      const is404Title = /^404\b/i.test(rawTitle) || /page isn't available/i.test(html);
      if (is404Title || !hasChannelMarker) {
        res.json({
          ok: true,
          isYouTuber: false,
          channelUrl: check.normalizedUrl,
          channelName: rawTitle || check.handleOrId,
          reason: is404Title ? "This YouTube channel does not exist." : "Could not confirm this is an active YouTube channel page."
        });
        return;
      }
      res.json({
        ok: true,
        isYouTuber: true,
        channelUrl: check.normalizedUrl,
        channelName: rawTitle || check.handleOrId,
        reason: `Verified YouTube channel: ${rawTitle || check.handleOrId}`
      });
    } catch {
      res.json({
        ok: true,
        isYouTuber: false,
        needsManualReview: true,
        channelUrl: check.normalizedUrl,
        channelName: check.handleOrId,
        reason: "Channel check timed out. Saved for Owner/Admin manual review."
      });
    } finally {
      clearTimeout(timeout);
    }
  });
  const isAllowedOrigin = (origin, requestHost) => {
    if (!origin) return true;
    try {
      const parsed = new URL(origin);
      const host = parsed.hostname.toLowerCase();
      if (requestHost && parsed.host.toLowerCase() === requestHost.toLowerCase()) {
        return true;
      }
      if (host === "localhost" || host === "127.0.0.1" || host.endsWith(".run.app") || host.endsWith(".googleusercontent.com") || host.endsWith(".google.com") || host.endsWith(".web.app") || host.endsWith(".firebaseapp.com")) {
        return true;
      }
      if (process.env.APP_URL) {
        const appHost = new URL(process.env.APP_URL).hostname.toLowerCase();
        if (host === appHost) return true;
      }
    } catch {
      return false;
    }
    return false;
  };
  const httpServer = http.createServer(app);
  const io = new SocketIOServer(httpServer, {
    path: "/socket.io",
    allowRequest: (req, callback) => {
      const origin = req.headers.origin;
      const host = req.headers["x-forwarded-host"] ? String(req.headers["x-forwarded-host"]).split(",")[0].trim() : req.headers.host;
      const allowed = isAllowedOrigin(origin, host);
      if (!allowed) {
        console.warn(`Rejected Socket.IO request from origin="${origin}" host="${host}"`);
      }
      callback(null, allowed);
    },
    cors: {
      origin: (origin, callback) => {
        callback(null, isAllowedOrigin(origin));
      },
      methods: ["GET", "POST"]
    },
    pingInterval: 1e4,
    pingTimeout: 12e3,
    maxHttpBufferSize: 16 * 1024
  });
  const broadcastPublicRooms = () => {
    io.emit("rooms:list", roomManager.listPublicRooms());
  };
  io.on("connection", (socket) => {
    let lastStateEmitMs = 0;
    const resolveSession = (rawPayload) => {
      if (!rawPayload || typeof rawPayload !== "object") {
        return { ok: false, error: "Invalid player payload." };
      }
      return roomManager.normalizeSessionData(rawPayload);
    };
    const reply = (ack, response) => {
      if (typeof ack === "function") {
        ack(response);
      }
    };
    socket.on("player:hello", (payload, ack) => {
      const check = resolveSession(payload);
      if (!check.ok || !check.data) {
        return reply(ack, { ok: false, error: check.error ?? "Invalid profile." });
      }
      const updatedRoom = roomManager.updateProfile(check.data, socket.id);
      if (updatedRoom) {
        socket.join(updatedRoom.code);
        io.to(updatedRoom.code).emit("room:state", updatedRoom);
        broadcastPublicRooms();
      }
      return reply(ack, {
        ok: true,
        data: {
          playerId: check.data.playerId,
          displayName: check.data.displayName,
          room: updatedRoom,
          publicRooms: roomManager.listPublicRooms()
        }
      });
    });
    socket.on("rooms:list", (ack) => {
      reply(ack, { ok: true, data: roomManager.listPublicRooms() });
    });
    socket.on("leaderboard:get", (ack) => {
      reply(ack, { ok: true, data: roomManager.getLeaderboard(50) });
    });
    const emitPreviousRoomUpdate = (prev) => {
      if (!prev) return;
      if (prev.room) {
        io.to(prev.roomCode).emit("room:state", prev.room);
      }
      if (prev.results) {
        io.to(prev.roomCode).emit("race:results", prev.results);
        io.emit("leaderboard:updated", roomManager.getLeaderboard(50));
      }
    };
    socket.on(
      "room:create",
      (payload, ack) => {
        const check = resolveSession(payload?.profile);
        if (!check.ok || !check.data) {
          return reply(ack, { ok: false, error: check.error ?? "Invalid profile." });
        }
        const prevRoomCode = roomManager.getRoomCodeByPlayer(check.data.playerId);
        if (prevRoomCode) socket.leave(prevRoomCode);
        const created = roomManager.createRoom(check.data, socket.id, payload?.settings ?? {});
        emitPreviousRoomUpdate(created.previousRoom);
        socket.join(created.room.code);
        io.to(created.room.code).emit("room:state", created.room);
        broadcastPublicRooms();
        return reply(ack, { ok: true, data: created.room });
      }
    );
    socket.on(
      "room:join",
      (payload, ack) => {
        const check = resolveSession(payload?.profile);
        if (!check.ok || !check.data) {
          return reply(ack, { ok: false, error: check.error ?? "Invalid profile." });
        }
        const prevRoomCode = roomManager.getRoomCodeByPlayer(check.data.playerId);
        const res = roomManager.joinRoom(check.data, socket.id, String(payload?.code ?? ""));
        if (!res.ok || !res.room) {
          return reply(ack, { ok: false, error: res.error ?? "Could not join room." });
        }
        if (prevRoomCode && prevRoomCode !== res.room.code) {
          socket.leave(prevRoomCode);
        }
        emitPreviousRoomUpdate(res.previousRoom);
        socket.join(res.room.code);
        io.to(res.room.code).emit("room:state", res.room);
        broadcastPublicRooms();
        return reply(ack, { ok: true, data: { room: res.room, rejoined: Boolean(res.rejoined) } });
      }
    );
    socket.on("room:quick_match", (payload, ack) => {
      const check = resolveSession(payload?.profile);
      if (!check.ok || !check.data) {
        return reply(ack, { ok: false, error: check.error ?? "Invalid profile." });
      }
      const prevRoomCode = roomManager.getRoomCodeByPlayer(check.data.playerId);
      const res = roomManager.quickMatch(check.data, socket.id);
      if (prevRoomCode && prevRoomCode !== res.room.code) {
        socket.leave(prevRoomCode);
      }
      emitPreviousRoomUpdate(res.previousRoom);
      socket.join(res.room.code);
      io.to(res.room.code).emit("room:state", res.room);
      broadcastPublicRooms();
      return reply(ack, { ok: true, data: { room: res.room, matched: res.matched } });
    });
    socket.on("room:ready", (payload, ack) => {
      const playerId = roomManager.getPlayerIdBySocket(socket.id);
      if (!playerId) return reply(ack, { ok: false, error: "Not connected with a profile." });
      const res = roomManager.setReady(playerId, Boolean(payload?.ready));
      if (!res.ok || !res.room) {
        return reply(ack, { ok: false, error: res.error ?? "Could not update ready state." });
      }
      io.to(res.room.code).emit("room:state", res.room);
      return reply(ack, { ok: true, data: res.room });
    });
    socket.on("room:update_settings", (payload, ack) => {
      const playerId = roomManager.getPlayerIdBySocket(socket.id);
      if (!playerId) return reply(ack, { ok: false, error: "Not connected with a profile." });
      const res = roomManager.updateRoomSettings(playerId, payload ?? {});
      if (!res.ok || !res.room) {
        return reply(ack, { ok: false, error: res.error ?? "Could not update room settings." });
      }
      io.to(res.room.code).emit("room:state", res.room);
      broadcastPublicRooms();
      return reply(ack, { ok: true, data: res.room });
    });
    socket.on("room:start", (ack) => {
      const playerId = roomManager.getPlayerIdBySocket(socket.id);
      if (!playerId) return reply(ack, { ok: false, error: "Not connected with a profile." });
      const res = roomManager.startRace(playerId);
      if (!res.ok || !res.room) {
        return reply(ack, { ok: false, error: res.error ?? "Could not start race." });
      }
      io.to(res.room.code).emit("room:state", res.room);
      io.to(res.room.code).emit("race:countdown", {
        room: res.room,
        serverTime: Date.now()
      });
      broadcastPublicRooms();
      return reply(ack, { ok: true, data: res.room });
    });
    socket.on("room:return_to_lobby", (ack) => {
      const playerId = roomManager.getPlayerIdBySocket(socket.id);
      if (!playerId) return reply(ack, { ok: false, error: "Not connected with a profile." });
      const res = roomManager.returnToLobby(playerId);
      if (!res.ok || !res.room) {
        return reply(ack, { ok: false, error: res.error ?? "Could not return to lobby." });
      }
      io.to(res.room.code).emit("room:state", res.room);
      broadcastPublicRooms();
      return reply(ack, { ok: true, data: res.room });
    });
    socket.on("room:leave", (ack) => {
      const playerId = roomManager.getPlayerIdBySocket(socket.id);
      if (!playerId) return reply(ack, { ok: true });
      const res = roomManager.leaveRoom(playerId);
      if (res.roomCode) {
        socket.leave(res.roomCode);
        if (res.room) {
          io.to(res.roomCode).emit("room:state", res.room);
        }
        if (res.results) {
          io.to(res.roomCode).emit("race:results", res.results);
          io.emit("leaderboard:updated", roomManager.getLeaderboard(50));
        }
      }
      broadcastPublicRooms();
      return reply(ack, { ok: true });
    });
    socket.on("race:state", (payload) => {
      const now = Date.now();
      if (now - lastStateEmitMs < 28) return;
      lastStateEmitMs = now;
      const playerId = roomManager.getPlayerIdBySocket(socket.id);
      if (!playerId || !payload || typeof payload !== "object") return;
      const update = roomManager.applyClientCarUpdate(playerId, payload, now);
      if (update.roomCode && update.roomView) {
        io.to(update.roomCode).emit("room:state", update.roomView);
      }
      if (update.roomCode && update.results) {
        io.to(update.roomCode).emit("race:results", update.results);
        io.emit("leaderboard:updated", roomManager.getLeaderboard(50));
        broadcastPublicRooms();
      }
    });
    socket.on("disconnect", () => {
      const res = roomManager.handleDisconnect(socket.id);
      if (res.roomCode && res.room) {
        io.to(res.roomCode).emit("room:state", res.room);
        broadcastPublicRooms();
      }
    });
  });
  const raceTickTimer = setInterval(() => {
    const events = roomManager.tickRooms(Date.now());
    for (const ev of events) {
      if (ev.statusChanged) {
        io.to(ev.roomCode).emit("room:state", ev.statusChanged);
      }
      if (ev.snapshot) {
        io.to(ev.roomCode).emit("race:snapshot", ev.snapshot);
      }
      if (ev.results) {
        io.to(ev.roomCode).emit("race:results", ev.results);
        io.emit("leaderboard:updated", roomManager.getLeaderboard(50));
        broadcastPublicRooms();
      }
    }
  }, 50);
  const cleanupTimer = setInterval(() => {
    const updates = roomManager.sweepExpiredDisconnects(Date.now());
    if (updates.length > 0) {
      for (const u of updates) {
        if (u.room) {
          io.to(u.roomCode).emit("room:state", u.room);
        }
        if (u.results) {
          io.to(u.roomCode).emit("race:results", u.results);
          io.emit("leaderboard:updated", roomManager.getLeaderboard(50));
        }
      }
      broadcastPublicRooms();
    }
  }, 2e3);
  if (!isProduction) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== "true"
      },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build output not found. Run npm run build first.");
      }
    });
  }
  const shutdown = () => {
    clearInterval(raceTickTimer);
    clearInterval(cleanupTimer);
    io.close();
    httpServer.close(() => process.exit(0));
  };
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Ultimate Speed Racers server listening on http://localhost:${PORT}`);
  });
}
bootstrap().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
