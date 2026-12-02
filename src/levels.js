import * as THREE from "three";

export const LEVEL_DEFS = [
  {
    title: "Heart Meadow",
    instruction: "Step on golden speed flowers and collect 5 meadow hearts!",
    target: 5,
    bg: 0x1d2e38,
    groundColor: 0x2e6b54,
    accent: 0x7be0ad,
  },
  {
    title: "Moonlit Maze",
    instruction: "Navigate the glowing labyrinth to find all 6 moon-hearts!",
    target: 6,
    bg: 0x131b3a,
    groundColor: 0x2a3b63,
    accent: 0x8fb5ff,
  },
  {
    title: "Crystal Bridge",
    instruction: "Jump across floating sky islands and moving bridges for 6 crystals!",
    target: 6,
    bg: 0x1f143b,
    groundColor: 0x523b78,
    accent: 0xb79cff,
  },
  {
    title: "Starry Garden",
    instruction: "Chase and catch 7 moving shooting stars across the garden!",
    target: 7,
    bg: 0x12263a,
    groundColor: 0x2d5366,
    accent: 0xffb8d9,
  },
  {
    title: "Cloud Kingdom",
    instruction: "Bounce on glowing cloud trampolines to reach 7 sky hearts!",
    target: 7,
    bg: 0x241948,
    groundColor: 0x4b437a,
    accent: 0xd4c2ff,
  },
  {
    title: "Rainbow River",
    instruction: "Ride moving rainbow rafts across the rushing river for 8 gems!",
    target: 8,
    bg: 0x142c3b,
    groundColor: 0x2b5f69,
    accent: 0x7de8ea,
  },
  {
    title: "Castle of Promises",
    instruction: "Collect 4 keys to lower the gate, dodge sentinels, and claim 4 royal hearts!",
    target: 8,
    bg: 0x241335,
    groundColor: 0x4d3a68,
    accent: 0xf4a9d1,
  },
  {
    title: "The Meeting Place",
    instruction: "Cross the final twilight bridge for 8 hearts, then enter the Meeting Gate!",
    target: 8,
    bg: 0x2c1230,
    groundColor: 0x62395b,
    accent: 0xff9ec8,
  },
];

function makeHeartMesh(color = 0xff73b0, emissive = 0x7a1647, scale = 1) {
  const mesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.4 * scale, 1),
    new THREE.MeshStandardMaterial({
      color,
      emissive,
      emissiveIntensity: 0.75,
      metalness: 0.2,
      roughness: 0.22,
    })
  );
  mesh.rotation.z = Math.PI / 4;
  mesh.castShadow = true;
  return mesh;
}

export function buildLevel(levelNum, worldGroup) {
  const def = LEVEL_DEFS[levelNum - 1];
  const platforms = [];
  const walls = [];
  const collectibles = [];
  const hazards = [];
  const boostPads = [];
  const waterZones = [];
  const movers = [];
  let spawn = { x: 0, y: 0.5, z: 0 };
  let bounds = { minX: -8.4, maxX: 8.4, minZ: -8.4, maxZ: 8.4 };
  let hasVoid = false;
  let gate = null;

  const addPlat = (x, z, w, d, color, y = 0, opts = {}) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.5, d),
      new THREE.MeshStandardMaterial({
        color,
        roughness: opts.roughness ?? 0.75,
        emissive: opts.emissive ?? 0x000000,
        emissiveIntensity: opts.emissiveIntensity ?? 0,
      })
    );
    mesh.position.set(x, y - 0.25, z);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    worldGroup.add(mesh);
    const plat = { x, z, w, d, y, mesh, dx: 0, dz: 0, ...opts };
    platforms.push(plat);
    return plat;
  };

  const addWall = (x, z, w, d, h = 1.8, color = 0x3b4d7c, emissive = 0x101c3a) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 0.35, roughness: 0.65 })
    );
    mesh.position.set(x, h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    worldGroup.add(mesh);
    walls.push({ x, z, w, d, top: h, mesh });
    return mesh;
  };

  const addCollectible = (x, y, z, opts = {}) => {
    const mesh = makeHeartMesh(opts.color, opts.emissive, opts.scale ?? 1);
    mesh.position.set(x, y, z);
    worldGroup.add(mesh);
    const item = { mesh, baseX: x, baseY: y, baseZ: z, active: opts.active ?? true, ...opts };
    collectibles.push(item);
    return item;
  };

  const addHazard = (x, y, z, radius = 0.5, opts = {}) => {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 18, 14),
      new THREE.MeshStandardMaterial({
        color: 0xff4669,
        emissive: 0x9e0b2e,
        emissiveIntensity: 0.9,
        roughness: 0.25,
      })
    );
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    worldGroup.add(mesh);
    const hazard = { mesh, baseX: x, baseY: y, baseZ: z, radius, ...opts };
    hazards.push(hazard);
    return hazard;
  };

  if (levelNum === 1) {
    // LEVEL 1: Heart Meadow + Speed Flowers
    addPlat(0, 0, 18, 18, def.groundColor, 0);
    const spots = [[-5.5, -5.5], [5.5, -5], [-6, 4.5], [6, 5], [0, -6.8]];
    spots.forEach(([x, z], i) => addCollectible(x, 1.0 + (i % 2) * 0.4, z));

    const padCoords = [[-3, 0], [3, 0], [0, -3.5], [0, 4.5]];
    padCoords.forEach(([x, z]) => {
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(0.85, 0.95, 0.14, 16),
        new THREE.MeshStandardMaterial({ color: 0xffdc6b, emissive: 0x996d00, emissiveIntensity: 0.6 })
      );
      pad.position.set(x, 0.07, z);
      worldGroup.add(pad);
      boostPads.push({ x, z, radius: 0.95, mesh: pad });
    });

    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const r = 7.7;
      const tree = new THREE.Mesh(
        new THREE.ConeGeometry(0.6, 1.8, 7),
        new THREE.MeshStandardMaterial({ color: def.accent, roughness: 0.8 })
      );
      tree.position.set(Math.cos(angle) * r, 0.9, Math.sin(angle) * r);
      tree.castShadow = true;
      worldGroup.add(tree);
    }
  } else if (levelNum === 2) {
    // LEVEL 2: Moonlit Maze (9x9 guaranteed solvable grid)
    addPlat(0, 0, 18, 18, def.groundColor, 0);
    const grid = [
      "H..#H...H",
      "##.#.##.#",
      "......#..",
      ".####.##.",
      ".#H.S....",
      ".#####.##",
      "....#....",
      "##.##.##.",
      "H.....#H.",
    ];
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const ch = grid[r][c];
        const x = (c - 4) * 2;
        const z = (r - 4) * 2;
        if (ch === "#") {
          addWall(x, z, 1.92, 1.92, 1.9, 0x3b4d7c, 0x16244f);
        } else if (ch === "H") {
          addCollectible(x, 1.0, z, { color: 0x9cc8ff, emissive: 0x1d4b91 });
        } else if (ch === "S") {
          spawn = { x, y: 0.5, z };
        }
      }
    }
  } else if (levelNum === 3) {
    // LEVEL 3: Crystal Bridge (Floating Islands + Moving Bridges)
    hasVoid = true;
    bounds = { minX: -12, maxX: 12, minZ: -14, maxZ: 12 };
    spawn = { x: 0, y: 0.5, z: 7.5 };

    addPlat(0, 7.5, 4.2, 4.2, def.groundColor, 0);
    addPlat(-2.8, 3.6, 2.6, 2.6, 0x624791, 0.4);
    addPlat(2.8, 3.6, 2.6, 2.6, 0x624791, 0.4);
    addPlat(0, 0, 3.2, 2.8, 0x6c4fa0, 0.8);

    const bridge = addPlat(0, -3.7, 2.6, 2.2, 0x8964c4, 1.1, {
      emissive: 0x3a1c6e,
      emissiveIntensity: 0.45,
      moveAxis: "x",
      baseX: 0,
      amp: 3.4,
      speed: 1.35,
    });
    movers.push(bridge);

    addPlat(-3.8, -7.4, 2.8, 2.8, 0x624791, 1.3);
    addPlat(3.8, -7.4, 2.8, 2.8, 0x624791, 1.3);
    addPlat(0, -10.6, 3.6, 3.2, 0x7b56b3, 1.6);

    addCollectible(-2.8, 1.3, 3.6, { color: 0xd4b3ff, emissive: 0x581f9e });
    addCollectible(2.8, 1.3, 3.6, { color: 0xd4b3ff, emissive: 0x581f9e });
    addCollectible(0, 1.7, 0, { color: 0xd4b3ff, emissive: 0x581f9e });
    addCollectible(-3.8, 2.2, -7.4, { color: 0xd4b3ff, emissive: 0x581f9e });
    addCollectible(3.8, 2.2, -7.4, { color: 0xd4b3ff, emissive: 0x581f9e });
    addCollectible(0, 2.5, -10.6, { color: 0xff8ed0, emissive: 0x8b1457 });
  } else if (levelNum === 4) {
    // LEVEL 4: Starry Garden (Moving & Orbiting Shooting Stars)
    addPlat(0, 0, 18, 18, def.groundColor, 0);
    for (let i = 0; i < 7; i++) {
      const angle = (i / 7) * Math.PI * 2;
      const radius = 2.6 + (i % 3) * 2.1;
      addCollectible(Math.cos(angle) * radius, 1.05, Math.sin(angle) * radius, {
        color: 0xffe47a,
        emissive: 0x996e00,
        orbitRadius: radius,
        orbitSpeed: (i % 2 === 0 ? 1 : -1) * (0.9 + (i % 3) * 0.35),
        orbitPhase: angle,
      });
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.04, 8, 48),
        new THREE.MeshBasicMaterial({ color: 0xffb8d9, transparent: true, opacity: 0.22 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.05;
      worldGroup.add(ring);
    }
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const bush = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.55, 0),
        new THREE.MeshStandardMaterial({ color: 0xff9ec7, roughness: 0.7 })
      );
      bush.position.set(Math.cos(a) * 8, 0.45, Math.sin(a) * 8);
      worldGroup.add(bush);
    }
  } else if (levelNum === 5) {
    // LEVEL 5: Cloud Kingdom (Bouncy Cloud Trampolines + High Altitude Hearts)
    addPlat(0, 0, 18, 18, def.groundColor, 0);
    const cloudSpots = [
      [-5, -5],
      [5, -5],
      [-5, 5],
      [5, 5],
      [0, -6.2],
      [-6.2, 0],
      [6.2, 0],
    ];
    cloudSpots.forEach(([x, z], idx) => {
      addPlat(x, z, 2.5, 2.5, 0xf4eeff, 0.25, {
        emissive: 0x5c4a8a,
        emissiveIntensity: 0.35,
        bounce: 13.5,
      });
      addCollectible(x, 3.6 + (idx % 2) * 0.4, z, {
        color: 0xffe0f2,
        emissive: 0x9c2c6b,
      });
    });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.9, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xe6dcff, roughness: 0.9 })
      );
      puff.position.set(Math.cos(a) * 8.4, 0.3, Math.sin(a) * 8.4);
      worldGroup.add(puff);
    }
  } else if (levelNum === 6) {
    // LEVEL 6: Rainbow River (Moving Rafts across 2 River Lanes)
    spawn = { x: 0, y: 0.5, z: 7.4 };
    addPlat(0, 7.0, 18, 4.0, 0x2d695c, 0);
    addPlat(0, 0, 18, 2.6, 0x3b7870, 0);
    addPlat(0, -7.0, 18, 4.0, 0x2d695c, 0);

    [3.15, -3.15].forEach((rz) => {
      const water = new THREE.Mesh(
        new THREE.BoxGeometry(18, 0.2, 3.7),
        new THREE.MeshStandardMaterial({
          color: 0x1b80b5,
          emissive: 0x0b3a66,
          emissiveIntensity: 0.5,
          roughness: 0.2,
        })
      );
      water.position.set(0, -0.25, rz);
      worldGroup.add(water);
      waterZones.push({ minZ: rz - 1.65, maxZ: rz + 1.65 });
    });

    const raftColors = [0xff85b9, 0xffd166, 0x70e6b4];
    for (let i = 0; i < 3; i++) {
      const r1 = addPlat(-6 + i * 6, 3.15, 3.0, 2.4, raftColors[i], 0.05, {
        wrapSpeed: 2.8,
        wrapRange: 9.5,
      });
      const r2 = addPlat(6 - i * 6, -3.15, 3.0, 2.4, raftColors[(i + 1) % 3], 0.05, {
        wrapSpeed: -3.2,
        wrapRange: 9.5,
      });
      movers.push(r1, r2);
    }

    [
      [-5.5, 1.0, 6.8],
      [5.5, 1.0, 6.8],
      [-3.5, 1.2, 3.15],
      [3.5, 1.2, 0],
      [-3.5, 1.2, 0],
      [3.5, 1.2, -3.15],
      [-5.5, 1.0, -7.0],
      [5.5, 1.0, -7.0],
    ].forEach(([x, y, z]) => addCollectible(x, y, z, { color: 0x7df9ff, emissive: 0x0d6b80 }));
  } else if (levelNum === 7) {
    // LEVEL 7: Castle of Promises (4 Keys unlock Inner Gate + Patrolling Sentinels)
    spawn = { x: 0, y: 0.5, z: 7.4 };
    addPlat(0, 0, 18, 18, def.groundColor, 0);

    addWall(-6.5, -3.2, 5.0, 0.8, 2.0, 0x674b8c);
    addWall(6.5, -3.2, 5.0, 0.8, 2.0, 0x674b8c);
    addWall(-4.5, -6.0, 0.8, 5.8, 2.0, 0x674b8c);
    addWall(4.5, -6.0, 0.8, 5.8, 2.0, 0x674b8c);

    const gateMesh = addWall(0, -3.2, 8.2, 0.6, 2.0, 0xff85b9, 0x80184a);
    const gateWallObj = walls[walls.length - 1];
    gate = { unlocked: false, wall: gateWallObj, mesh: gateMesh, keysNeeded: 4 };

    [
      [-6.8, 1.0, 5.5],
      [6.8, 1.0, 5.5],
      [-6.8, 1.0, -0.5],
      [6.8, 1.0, -0.5],
    ].forEach(([x, y, z]) =>
      addCollectible(x, y, z, { isKey: true, color: 0xffd86b, emissive: 0x996d00 })
    );

    [
      [-2.3, 1.0, -5.2],
      [2.3, 1.0, -5.2],
      [-2.3, 1.0, -7.4],
      [2.3, 1.0, -7.4],
    ].forEach(([x, y, z]) =>
      addCollectible(x, y, z, {
        requiresGate: true,
        active: false,
        color: 0xff73b0,
        emissive: 0x8f104a,
      })
    );

    addHazard(0, 0.7, 3.2, 0.55, { moveAxis: "x", amp: 6.5, speed: 2.1, phase: 0 });
    addHazard(0, 0.7, 0.2, 0.55, { moveAxis: "x", amp: 6.5, speed: 2.5, phase: Math.PI });
    addHazard(0, 0.7, -6.2, 0.5, { moveAxis: "x", amp: 3.1, speed: 2.2, phase: 1.0 });
  } else if (levelNum === 8) {
    // LEVEL 8: The Meeting Place (Final Twilight Bridge + Meeting Gate)
    hasVoid = true;
    bounds = { minX: -9, maxX: 9, minZ: -16, maxZ: 10 };
    spawn = { x: 0, y: 0.5, z: 7.5 };

    addPlat(0, 6.2, 6.2, 5.4, def.groundColor, 0);
    const bridge1 = addPlat(0, 1.4, 3.6, 2.8, 0x7c4674, 0.2, {
      moveAxis: "x",
      baseX: 0,
      amp: 2.8,
      speed: 1.5,
    });
    movers.push(bridge1);
    addPlat(0, -3.5, 6.6, 5.4, def.groundColor, 0.3);
    addPlat(0, -10.8, 7.6, 7.6, 0x78426f, 0.5);

    [
      [-2.0, 1.0, 5.2],
      [2.0, 1.0, 5.2],
      [0, 1.2, 1.4],
      [-2.2, 1.3, -2.2],
      [2.2, 1.3, -2.2],
      [0, 1.3, -4.8],
      [-2.3, 1.5, -9.2],
      [2.3, 1.5, -9.2],
    ].forEach(([x, y, z]) => addCollectible(x, y, z, { color: 0xff8cc4, emissive: 0x991656 }));

    addHazard(0, 0.9, -3.5, 0.5, { moveAxis: "x", amp: 2.6, speed: 2.3, phase: 0 });
    addHazard(0, 1.1, -9.2, 0.5, { moveAxis: "x", amp: 2.8, speed: 2.6, phase: Math.PI });

    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(1.75, 0.22, 14, 48),
      new THREE.MeshStandardMaterial({
        color: 0xff85b9,
        emissive: 0x551234,
        emissiveIntensity: 0.6,
      })
    );
    arch.position.set(0, 2.2, -13.2);
    worldGroup.add(arch);
    gate = {
      isExitGate: true,
      ready: false,
      x: 0,
      z: -13.2,
      radius: 1.6,
      mesh: arch,
    };
  }

  const extraUpdate = (dt, time, player, playerVelocity, notifyToast) => {
    for (const m of movers) {
      const prevX = m.x;
      const prevZ = m.z;
      if (m.moveAxis === "x") {
        m.x = m.baseX + Math.sin(time * m.speed) * m.amp;
      } else if (m.wrapSpeed) {
        m.x += m.wrapSpeed * dt;
        if (m.x > m.wrapRange) m.x = -m.wrapRange;
        if (m.x < -m.wrapRange) m.x = m.wrapRange;
      }
      m.dx = m.x - prevX;
      m.dz = m.z - prevZ;
      m.mesh.position.x = m.x;
      m.mesh.position.z = m.z;
    }

    for (const c of collectibles) {
      if (!c.active || !c.mesh.visible) continue;
      if (c.orbitRadius) {
        const a = c.orbitPhase + time * c.orbitSpeed;
        c.mesh.position.x = Math.cos(a) * c.orbitRadius;
        c.mesh.position.z = Math.sin(a) * c.orbitRadius;
      }
    }

    for (const h of hazards) {
      if (h.moveAxis === "x") {
        h.mesh.position.x = h.baseX + Math.sin(time * h.speed + (h.phase ?? 0)) * h.amp;
      }
      const dx = player.position.x - h.mesh.position.x;
      const dz = player.position.z - h.mesh.position.z;
      const dy = Math.abs(player.position.y - h.mesh.position.y);
      if (Math.hypot(dx, dz) < h.radius + 0.42 && dy < 1.05) {
        player.position.set(spawn.x, spawn.y + 0.2, spawn.z);
        playerVelocity.set(0, 0, 0);
        notifyToast("Oops! Touched a sentinel — back to start!");
      }
    }

    if (gate && gate.wall && gate.unlocked && gate.mesh.position.y > -1.3) {
      gate.mesh.position.y = Math.max(-1.3, gate.mesh.position.y - dt * 2.5);
      gate.wall.top = gate.mesh.position.y + 1.0;
    }

    if (gate && gate.isExitGate) {
      gate.mesh.rotation.y = Math.sin(time * 0.8) * 0.18;
      if (gate.ready) {
        gate.mesh.material.emissive.setHex(0x63f5b8);
        gate.mesh.material.emissiveIntensity = 1.1;
      }
    }
  };

  const onItemCollected = (item, collectedCount, notifyToast) => {
    if (levelNum === 7 && gate && !gate.unlocked) {
      const keysFound = collectibles.filter((c) => c.isKey && !c.mesh.visible).length;
      if (keysFound >= gate.keysNeeded) {
        gate.unlocked = true;
        collectibles.forEach((c) => {
          if (c.requiresGate) c.active = true;
        });
        notifyToast("Castle Gate unlocked! Collect the 4 Royal Hearts inside!");
      } else {
        notifyToast(`Key ${keysFound} / ${gate.keysNeeded} found!`);
      }
    } else if (levelNum === 8 && gate?.isExitGate && collectedCount >= def.target) {
      gate.ready = true;
      notifyToast("All 8 hearts gathered! Step into the glowing Meeting Gate!");
    }
  };

  return {
    def,
    platforms,
    walls,
    collectibles,
    boostPads,
    waterZones,
    spawn,
    bounds,
    hasVoid,
    gate,
    extraUpdate,
    onItemCollected,
  };
}
