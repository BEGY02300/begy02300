/* ==========================================================================
   Scènes 3D modulaires — Three.js r187 servi localement (assets/js/vendor/)
   --------------------------------------------------------------------------
   Ce module exporte :
   - initHeroScene(canvas)          → scène principale du hero (plein écran)
   - initCardScene(canvas, config)  → scène miniature dans une carte projet
   - initModalScene(canvas, config) → scène plein écran dans la modale
   - destroyScene(controller)       → nettoyage complet (geometry, materials, renderer)

   Chaque scène est pilotée par un "preset" défini dans data.js :
   - "code-terminal"    : lignes de code qui s'écrivent (terminal simulé)
   - "particle-flow"    : flux de particules (paquets réseau, data)
   - "geometry-lab"     : grille de voxels, cube RVB, matrice de pixels
   - "print-bed"        : simulation plateau imprimante 3D (tête, couches)

   Aucune dépendance réseau : Three.js copié dans vendor/, CSP script-src 'self'.
   ========================================================================== */

import * as THREE from "./vendor/three.module.js";

/* --------------------------------------------------------------------------
   Utilitaires communs
   -------------------------------------------------------------------------- */
const VIOLET = 0x7c5cff;
const WHITE_SMOKE = 0xedf3f8;
const DARK_BG = 0x05070a;

/** Générateur pseudo-aléatoire déterministe (même graine = même scène) */
function alea(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Lit l'accent et le thème actuels depuis les variables CSS */
function readAppearance() {
  const styles = getComputedStyle(document.documentElement);
  const raw = styles.getPropertyValue("--accent-raw").trim()
    || styles.getPropertyValue("--accent").trim()
    || "#22d3ee";
  const dark = document.documentElement.getAttribute("data-theme") !== "light";
  let accent;
  try { accent = new THREE.Color(raw); } catch { accent = new THREE.Color("#22d3ee"); }
  return { accent, dark };
}

/** Clamp helper */
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

/** Crée les matériaux de base selon le thème */
function createMaterials(accentColor, dark) {
  const accent = new THREE.Color(accentColor);
  const dim = dark ? 0x1a2330 : 0xd0d8e0;
  const bright = dark ? 0xffffff : 0x0a1218;

  return {
    wire: new THREE.MeshBasicMaterial({
      color: accent, wireframe: true, transparent: true, opacity: 0.35, depthWrite: false,
    }),
    wireDim: new THREE.MeshBasicMaterial({
      color: accent, wireframe: true, transparent: true, opacity: 0.1, depthWrite: false,
    }),
    solid: new THREE.MeshStandardMaterial({
      color: accent, emissive: accent, emissiveIntensity: 0.3,
      roughness: 0.25, metalness: 0.5, flatShading: true,
    }),
    solidDim: new THREE.MeshStandardMaterial({
      color: dim, emissive: dim, emissiveIntensity: 0.1,
      roughness: 0.4, metalness: 0.3, flatShading: true,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0xffffff, transparent: true, opacity: 0.12,
      transmission: 0.85, thickness: 0.5, roughness: 0.05, metalness: 0,
      ior: 1.33, clearcoat: 1, clearcoatRoughness: 0.1,
    }),
    particle: new THREE.PointsMaterial({
      color: accent, size: 0.04, sizeAttenuation: true,
      transparent: true, opacity: 0.6, depthWrite: false,
    }),
    line: new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0.4 }),
    lineDim: new THREE.LineBasicMaterial({ color: dim, transparent: true, opacity: 0.15 }),
    ring: new THREE.MeshBasicMaterial({
      color: accent, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide,
    }),
    cursor: new THREE.MeshBasicMaterial({
      color: accent, transparent: true, opacity: 0.9,
    }),
  };
}

/** Crée renderer, scene, camera communs */
function createBaseScene(canvas) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas, alpha: true, antialias: true, powerPreference: "high-performance",
    });
  } catch (e) {
    console.warn("WebGL unavailable:", e.message);
    return null;
  }
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(0, 0, 8);

  // Lumières de base
  const ambient = new THREE.HemisphereLight(0xffffff, dark ? 0x0a1018 : 0xe0e8f0, 1.0);
  const dir = new THREE.DirectionalLight(0xffffff, 1.5);
  dir.position.set(-3, 5, 4);
  const accentLight = new THREE.PointLight(0x22d3ee, 40, 30, 2);
  accentLight.position.set(3, 2, 3);
  scene.add(ambient, dir, accentLight);

  return { renderer, scene, camera, ambient, dir, accentLight };
}

/* --------------------------------------------------------------------------
   PRESET 1 : CODE TERMINAL — lignes qui s'écrivent, curseur clignotant
   -------------------------------------------------------------------------- */
function buildCodeTerminal(scene, materials, config, rng) {
  const group = new THREE.Group();
  const lines = config.terminal?.lines || [
    "> git status", "  M src/main.py", "  M src/api.py", "?? dist/",
    "> pytest --cov=src", "  87% coverage ✓", "> build --release", "  done (18 MB)",
  ];
  const typeSpeed = config.terminal?.typeSpeed || 30;
  const cursorBlink = config.terminal?.cursorBlink || 530;

  // Plan "écran" semi-transparent
  const screenGeo = new THREE.PlaneGeometry(6, 4.5);
  const screen = new THREE.Mesh(screenGeo, materials.glass);
  screen.position.z = -0.1;
  group.add(screen);

  // Grille de fond subtile
  const grid = new THREE.GridHelper(8, 20, 0x73859a, 0x33414f);
  grid.position.y = -2.5;
  grid.material.opacity = 0.15;
  grid.material.transparent = true;
  grid.material.depthWrite = false;
  group.add(grid);

  // Texte simulé : on crée une texture canvas qu'on met à jour
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext("2d");
  const fontSize = 14;
  const lineHeight = fontSize * 1.6;
  const fontFamily = '"JetBrains Mono", "Cascadia Code", "Fira Code", monospace';

  let currentLine = 0;
  let currentChar = 0;
  let charTimer = 0;
  let cursorOn = true;
  let cursorTimer = 0;
  let finished = false;

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;

  const textPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 4.2),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })
  );
  textPlane.position.z = 0.05;
  group.add(textPlane);

  function drawFrame() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = `${fontSize}px ${fontFamily}`;
    ctx.fillStyle = "#edf3f8";
    ctx.textBaseline = "top";

    const accentHex = "#" + materials.wire.color.getHexString();
    const mutedHex = "#93a4b6";

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const y = 20 + i * lineHeight;
      if (i < currentLine) {
        // Ligne terminée
        ctx.fillStyle = line.startsWith(">") ? accentHex : mutedHex;
        ctx.fillText(line, 20, y);
      } else if (i === currentLine && !finished) {
        // Ligne en cours de frappe
        ctx.fillStyle = line.startsWith(">") ? accentHex : mutedHex;
        const visible = line.slice(0, currentChar);
        ctx.fillText(visible, 20, y);
        // Curseur
        if (cursorOn) {
          const metrics = ctx.measureText(visible);
          ctx.fillStyle = accentHex;
          ctx.fillRect(20 + metrics.width, y, 2, fontSize);
        }
      }
    }
    texture.needsUpdate = true;
  }

  function update(dt) {
    if (finished) return;
    charTimer += dt * 1000;
    cursorTimer += dt * 1000;

    if (cursorTimer >= cursorBlink) {
      cursorOn = !cursorOn;
      cursorTimer = 0;
    }

    if (currentLine < lines.length) {
      const charsPerSec = 1000 / typeSpeed;
      const targetChar = Math.floor(charTimer * charsPerSec / 1000);
      if (targetChar >= lines[currentLine].length) {
        currentLine++;
        currentChar = 0;
        charTimer = 0;
        if (currentLine >= lines.length) {
          finished = true;
          // Redémarre après une pause
          setTimeout(() => {
            currentLine = 0;
            currentChar = 0;
            finished = false;
            charTimer = 0;
          }, 2000);
        }
      } else {
        currentChar = targetChar;
      }
    }
    drawFrame();
  }

  // Rotation lente du groupe
  group.rotation.y = 0.15;
  group.rotation.x = -0.08;

  return { group, update, drawFrame };
}

/* --------------------------------------------------------------------------
   PRESET 2 : PARTICLE FLOW — flux de particules vertical
   -------------------------------------------------------------------------- */
function buildParticleFlow(scene, materials, config, rng) {
  const group = new THREE.Group();
  const count = Math.floor((config.particles?.count || 120) * (config.density || 1));
  const style = config.particles?.style || "data-packets";
  const direction = config.particles?.flowDirection || "vertical";

  let geometry, positions, velocities, sizes, colors;

  if (style === "data-packets") {
    // Cubes filaires qui montent/descendent
    geometry = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.08, 0.08, 0.08),
      materials.wire,
      count
    );
    positions = new Float32Array(count * 3);
    velocities = new Float32Array(count);
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const x = (rng() - 0.5) * 5;
      const z = (rng() - 0.5) * 5;
      const y = direction === "vertical" ? -3 + rng() * 6 : (rng() - 0.5) * 4;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      velocities[i] = 0.3 + rng() * 0.7;
      const scale = 0.5 + rng() * 1.0;
      matrix.makeScale(scale, scale, scale);
      matrix.setPosition(x, y, z);
      geometry.setMatrixAt(i, matrix);
    }
    geometry.instanceMatrix.needsUpdate = true;
    group.add(geometry);

    return {
      group,
      update(dt) {
        const speed = (config.speed || 1) * dt;
        for (let i = 0; i < count; i++) {
          const y = positions[i * 3 + 1] + velocities[i] * speed * (direction === "vertical" ? 1 : 0);
          const x = positions[i * 3] + velocities[i] * speed * (direction === "horizontal" ? 1 : 0);
          let nz = positions[i * 3 + 2];
          if (direction === "vertical") {
            if (y > 3) { positions[i * 3 + 1] = -3; positions[i * 3] = (rng() - 0.5) * 5; }
            else positions[i * 3 + 1] = y;
          }
          const matrix = new THREE.Matrix4();
          const s = geometry.getMatrixAt(i, matrix).decompose().scale.x; // hack: on récupère l'échelle
          matrix.makeScale(s, s, s);
          matrix.setPosition(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
          geometry.setMatrixAt(i, matrix);
        }
        geometry.instanceMatrix.needsUpdate = true;
        group.rotation.y += dt * 0.02;
      },
    };
  } else if (style === "mesh-nodes") {
    // Sphères connectées par des lignes (réseau)
    const nodes = Math.floor(Math.sqrt(count));
    positions = new Float32Array(nodes * 3);
    const nodeGeo = new THREE.SphereGeometry(0.04, 8, 6);
    const nodeMesh = new THREE.InstancedMesh(nodeGeo, materials.solid, nodes);
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < nodes; i++) {
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(2 * rng() - 1);
      const r = 1.5 + rng() * 2;
      const x = r * Math.sin(phi) * Math.cos(theta);
      const y = r * Math.cos(phi) * 0.8;
      const z = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      matrix.makeScale(1, 1, 1);
      matrix.setPosition(x, y, z);
      nodeMesh.setMatrixAt(i, matrix);
    }
    nodeMesh.instanceMatrix.needsUpdate = true;
    group.add(nodeMesh);

    // Lignes entre nœuds proches
    const lineGeo = new THREE.BufferGeometry();
    const linePositions = [];
    for (let i = 0; i < nodes; i++) {
      for (let j = i + 1; j < nodes; j++) {
        const dx = positions[i * 3] - positions[j * 3];
        const dy = positions[i * 3 + 1] - positions[j * 3 + 1];
        const dz = positions[i * 3 + 2] - positions[j * 3 + 2];
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (dist < 1.8) {
          linePositions.push(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
          linePositions.push(positions[j * 3], positions[j * 3 + 1], positions[j * 3 + 2]);
        }
      }
    }
    lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(linePositions, 3));
    const lines = new THREE.LineSegments(lineGeo, materials.lineDim);
    group.add(lines);

    return {
      group,
      update(dt) {
        group.rotation.y += dt * 0.03;
        group.rotation.x += dt * 0.01;
        nodes.forEach((_, i) => {
          positions[i * 3 + 1] += Math.sin(Date.now() * 0.001 + i) * dt * 0.1;
        });
        nodeMesh.instanceMatrix.needsUpdate = true;
      },
    };
  } else {
    // wire-cubes : cubes filaires qui pulsent
    geometry = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.12, 0.12, 0.12),
      materials.wire,
      count
    );
    positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const x = (rng() - 0.5) * 6;
      const y = (rng() - 0.5) * 4;
      const z = (rng() - 0.5) * 6;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      phases[i] = rng() * Math.PI * 2;
      matrix.makeScale(1, 1, 1);
      matrix.setPosition(x, y, z);
      geometry.setMatrixAt(i, matrix);
    }
    geometry.instanceMatrix.needsUpdate = true;
    group.add(geometry);

    return {
      group,
      update(dt) {
        const t = Date.now() * 0.001;
        for (let i = 0; i < count; i++) {
          const scale = 0.6 + 0.4 * Math.sin(t * 1.5 + phases[i]);
          const matrix = new THREE.Matrix4();
          matrix.makeScale(scale, scale, scale);
          matrix.setPosition(
            positions[i * 3],
            positions[i * 3 + 1] + Math.sin(t + phases[i]) * 0.05,
            positions[i * 3 + 2]
          );
          geometry.setMatrixAt(i, matrix);
        }
        geometry.instanceMatrix.needsUpdate = true;
        group.rotation.y += dt * 0.015;
      },
    };
  }
}

/* --------------------------------------------------------------------------
   PRESET 3 : GEOMETRY LAB — grille de voxels, cube RVB, matrice pixels
   -------------------------------------------------------------------------- */
function buildGeometryLab(scene, materials, config, rng) {
  const group = new THREE.Group();
  const shape = config.geometry?.shape || "voxel-grid";
  const gridSize = config.geometry?.gridSize || 16;
  const animateColors = config.geometry?.animateColors ?? true;

  if (shape === "voxel-grid") {
    // Grille de petits cubes qui montent/descendent (équaliseur 3D)
    const count = gridSize * gridSize;
    const geo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
    const mesh = new THREE.InstancedMesh(geo, materials.solid, count);
    const matrix = new THREE.Matrix4();
    const baseHeights = new Float32Array(count);
    const phases = new Float32Array(count);

    for (let i = 0; i < gridSize; i++) {
      for (let j = 0; j < gridSize; j++) {
        const idx = i * gridSize + j;
        const x = (i - gridSize / 2 + 0.5) * 0.28;
        const z = (j - gridSize / 2 + 0.5) * 0.28;
        baseHeights[idx] = 0.1 + rng() * 0.3;
        phases[idx] = rng() * Math.PI * 2;
        matrix.makeScale(1, baseHeights[idx], 1);
        matrix.setPosition(x, baseHeights[idx] / 2, z);
        mesh.setMatrixAt(idx, matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);

    return {
      group,
      update(dt) {
        const t = Date.now() * 0.001 * (config.speed || 1);
        for (let i = 0; i < count; i++) {
          const h = baseHeights[i] + Math.sin(t * 2 + phases[i]) * 0.15;
          const x = (Math.floor(i / gridSize) - gridSize / 2 + 0.5) * 0.28;
          const z = (i % gridSize - gridSize / 2 + 0.5) * 0.28;
          matrix.makeScale(1, h, 1);
          matrix.setPosition(x, h / 2, z);
          mesh.setMatrixAt(i, matrix);
          // Couleur selon hauteur
          if (animateColors) {
            const hue = 0.55 + (h - 0.1) * 0.5; // cyan vers violet
            const color = new THREE.Color().setHSL(hue, 0.8, 0.5);
            mesh.setColorAt(i, color);
          }
        }
        mesh.instanceMatrix.needsUpdate = true;
        if (animateColors) mesh.instanceColor.needsUpdate = true;
        group.rotation.y += dt * 0.02;
      },
    };
  } else if (shape === "rgb-cube") {
    // Cube RGB décomposé en plans R, G, B
    const planes = [];
    const colors = [0xff0000, 0x00ff00, 0x00ffff];
    const axes = ["x", "y", "z"];
    colors.forEach((color, idx) => {
      const geo = new THREE.PlaneGeometry(2.5, 2.5, 8, 8);
      const mat = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false,
      });
      const plane = new THREE.Mesh(geo, mat);
      plane.rotation[axes[idx]] = Math.PI / 2;
      plane.position[axes[idx]] = (idx - 1) * 0.4;
      group.add(plane);
      planes.push({ mesh: plane, axis: axes[idx], basePos: (idx - 1) * 0.4 });
    });

    // Points aux intersections
    const ptsGeo = new THREE.BufferGeometry();
    const ptsPos = [];
    for (let i = 0; i < 50; i++) {
      ptsPos.push((rng() - 0.5) * 3, (rng() - 0.5) * 3, (rng() - 0.5) * 3);
    }
    ptsGeo.setAttribute("position", new THREE.Float32BufferAttribute(ptsPos, 3));
    const pts = new THREE.Points(ptsGeo, materials.particle);
    group.add(pts);

    return {
      group,
      update(dt) {
        const t = Date.now() * 0.001;
        planes.forEach((p, i) => {
          p.mesh.position[p.axis] = p.basePos + Math.sin(t * 0.8 + i) * 0.3;
          p.mesh.rotation[p.axis] = t * 0.15;
        });
        pts.rotation.y += dt * 0.02;
        pts.rotation.x += dt * 0.01;
      },
    };
  } else {
    // pixel-matrix : grille de pixels qui changent de couleur
    const count = gridSize * gridSize;
    const geo = new THREE.BoxGeometry(0.24, 0.24, 0.08);
    const mesh = new THREE.InstancedMesh(geo, materials.solid, count);
    const matrix = new THREE.Matrix4();
    const pixelColors = [];

    for (let i = 0; i < gridSize; i++) {
      for (let j = 0; j < gridSize; j++) {
        const idx = i * gridSize + j;
        const x = (i - gridSize / 2 + 0.5) * 0.28;
        const y = (j - gridSize / 2 + 0.5) * 0.28;
        const color = new THREE.Color().setHSL(rng(), 0.7, 0.5);
        pixelColors.push(color);
        matrix.makeScale(1, 1, 1);
        matrix.setPosition(x, y, 0);
        mesh.setMatrixAt(idx, matrix);
        mesh.setColorAt(idx, color);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    group.add(mesh);

    return {
      group,
      update(dt) {
        const t = Date.now() * 0.001;
        for (let i = 0; i < count; i++) {
          const hue = (pixelColors[i].getHSL({}).h + dt * 0.1) % 1;
          pixelColors[i].setHSL(hue, 0.7, 0.5);
          mesh.setColorAt(i, pixelColors[i]);
        }
        mesh.instanceColor.needsUpdate = true;
        group.rotation.z += dt * 0.03;
      },
    };
  }
}

/* --------------------------------------------------------------------------
   PRESET 4 : PRINT BED — simulation plateau imprimante 3D
   -------------------------------------------------------------------------- */
function buildPrintBed(scene, materials, config, rng) {
  const group = new THREE.Group();

  // Plateau chauffant
  const bedGeo = new THREE.BoxGeometry(5, 0.15, 5);
  const bedMat = new THREE.MeshStandardMaterial({
    color: 0x1a1a2e, roughness: 0.3, metalness: 0.7,
  });
  const bed = new THREE.Mesh(bedGeo, bedMat);
  bed.position.y = -0.5;
  group.add(bed);

  // Grille de calibration
  const grid = new THREE.GridHelper(5, 20, 0x22d3ee, 0x7c5cff);
  grid.position.y = -0.42;
  grid.material.opacity = 0.3;
  grid.material.transparent = true;
  grid.material.depthWrite = false;
  group.add(grid);

  // Tête d'impression (hotend + ventilateurs)
  const headGroup = new THREE.Group();
  const nozzleGeo = new THREE.ConeGeometry(0.08, 0.3, 16);
  const nozzleMat = new THREE.MeshStandardMaterial({ color: 0x333, roughness: 0.2, metalness: 0.8 });
  const nozzle = new THREE.Mesh(nozzleGeo, nozzleMat);
  nozzle.rotation.x = Math.PI;
  nozzle.position.y = -0.15;
  headGroup.add(nozzle);

  const blockGeo = new THREE.BoxGeometry(0.5, 0.4, 0.5);
  const blockMat = new THREE.MeshStandardMaterial({ color: 0x444, roughness: 0.3, metalness: 0.6 });
  const block = new THREE.Mesh(blockGeo, blockMat);
  block.position.y = 0.15;
  headGroup.add(block);

  // Ventilateurs
  for (let i = 0; i < 2; i++) {
    const fanGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.08, 16);
    const fanMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.6 });
    const fan = new THREE.Mesh(fanGeo, fanMat);
    fan.position.set((i - 0.5) * 0.35, 0.25, 0.3);
    headGroup.add(fan);
  }

  headGroup.position.y = 2.5;
  group.add(headGroup);

  // Filament entrant
  const filamentGeo = new THREE.CylinderGeometry(0.015, 0.015, 4, 8);
  const filamentMat = new THREE.MeshStandardMaterial({ color: 0xf0c25c, roughness: 0.1, metalness: 0 });
  const filament = new THREE.Mesh(filamentGeo, filamentMat);
  filament.position.set(0.4, 1.5, -0.4);
  filament.rotation.z = Math.PI / 2;
  group.add(filament);

  // Objet en cours d'impression (couches qui apparaissent)
  const printGroup = new THREE.Group();
  const layerCount = 25;
  const layers = [];
  for (let i = 0; i < layerCount; i++) {
    const r = 0.8 - i * 0.02;
    const geo = new THREE.RingGeometry(r * 0.7, r, 32);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false,
    });
    const ring = new THREE.Mesh(geo, mat);
    ring.position.y = -0.4 + i * 0.04;
    printGroup.add(ring);
    layers.push({ mesh: ring, targetOpacity: 0.6, currentOpacity: 0, delay: i * 0.15 });
  }
  printGroup.position.y = -0.4;
  group.add(printGroup);

  let printProgress = 0;
  let printing = true;

  return {
    group,
    update(dt) {
      const t = Date.now() * 0.001;

      // Tête se déplace en X/Y
      headGroup.position.x = Math.sin(t * 0.7) * 1.8;
      headGroup.position.z = Math.cos(t * 0.5) * 1.8;
      headGroup.rotation.y = t * 0.3;

      // Ventilateurs tournent
      headGroup.children.forEach((c, i) => {
        if (c.geometry instanceof THREE.CylinderGeometry) {
          c.rotation.y += dt * 20;
        }
      });

      // Filament "avance"
      filament.position.x = 0.4 + Math.sin(t * 2) * 0.02;

      // Impression : couches apparaissent une par une
      if (printing) {
        printProgress += dt * 0.8;
        const layerIdx = Math.floor(printProgress);
        if (layerIdx < layers.length) {
          const layer = layers[layerIdx];
          layer.currentOpacity = Math.min(layer.targetOpacity, layer.currentOpacity + dt * 3);
          layer.mesh.material.opacity = layer.currentOpacity;
        } else {
          printing = false;
          // Reset après pause
          setTimeout(() => {
            layers.forEach(l => { l.currentOpacity = 0; l.mesh.material.opacity = 0; });
            printProgress = 0;
            printing = true;
          }, 3000);
        }
      }

      group.rotation.y += dt * 0.005;
    },
  };
}

/* --------------------------------------------------------------------------
   REGISTRE DES PRESETS
   -------------------------------------------------------------------------- */
const PRESET_BUILDERS = {
  "code-terminal": buildCodeTerminal,
  "particle-flow": buildParticleFlow,
  "geometry-lab": buildGeometryLab,
  "print-bed": buildPrintBed,
};

/* --------------------------------------------------------------------------
   CONTRÔLEUR DE SCÈNE GÉNÉRIQUE
   -------------------------------------------------------------------------- */
function createSceneController(canvas, presetName, userConfig = {}) {
  const base = createBaseScene(canvas);
  if (!base) return null;

  const { renderer, scene, camera, ambient, dir, accentLight } = base;
  const rng = alea(2300 + presetName.length * 7); // graine déterministe par preset

  // Config fusionnée : défauts du preset + config utilisateur
  const presetDefaults = {
    "code-terminal": { accent: "#22d3ee", speed: 1.0, density: 1.0 },
    "particle-flow": { accent: "#3ddc97", speed: 1.2, density: 1.3 },
    "geometry-lab": { accent: "#f0c25c", speed: 0.8, density: 1.0 },
    "print-bed": { accent: "#ef6b6b", speed: 0.7, density: 1.0 },
  }[presetName] || {};

  const config = { ...presetDefaults, ...userConfig };
  const builder = PRESET_BUILDERS[presetName];
  if (!builder) {
    console.warn(`Preset 3D inconnu: ${presetName}`);
    return null;
  }

  // Matériaux avec l'accent configuré
  const materials = createMaterials(config.accent, false);

  // Met à jour la lumière d'accent
  accentLight.color.set(materials.wire.color);

  // Construit le contenu du preset
  const preset = builder(scene, materials, config, rng);
  scene.add(preset.group);

  // État d'animation
  let running = true;
  let lastTime = 0;
  let rafId = 0;
  let visible = !document.hidden;
  let inView = true;

  // Responsive
  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const isCompact = w < 600;
    const dprMax = isCompact ? 1.25 : 1.75;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprMax));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = isCompact ? 55 : 45;
    camera.updateProjectionMatrix();
    // Ajuste la caméra pour les petits écrans
    if (isCompact) {
      camera.position.z = 10;
      preset.group.scale.setScalar(0.8);
    } else {
      camera.position.z = 8;
      preset.group.scale.setScalar(1);
    }
  }

  // Interaction souris (parallaxe subtile)
  let mouseX = 0, mouseY = 0, targetX = 0, targetY = 0;
  function onPointerMove(e) {
    const rect = canvas.getBoundingClientRect();
    targetX = clamp((e.clientX - rect.left) / rect.width * 2 - 1, -1, 1);
    targetY = clamp((e.clientY - rect.top) / rect.height * 2 - 1, -1, 1);
  }
  function onPointerLeave() { targetX = 0; targetY = 0; }

  // Boucle de rendu
  function render(time) {
    rafId = 0;
    if (!running || !visible || !inView) return;
    if (!lastTime) lastTime = time;
    const dt = Math.min(0.05, (time - lastTime) / 1000);
    lastTime = time;

    // Lissage souris
    mouseX += (targetX - mouseX) * 0.05;
    mouseY += (targetY - mouseY) * 0.05;

    // Animation preset
    preset.update?.(dt * (config.speed || 1));

    // Mouvement global doux
    preset.group.rotation.y += dt * 0.02 * (config.speed || 1);
    preset.group.rotation.x = -0.05 + mouseY * 0.15;
    preset.group.rotation.y += mouseX * 0.2;

    // Caméra suit légèrement la souris
    camera.position.x = mouseX * 0.5;
    camera.position.y = -mouseY * 0.3;
    camera.lookAt(0, 0, 0);

    // Lumière d'accent qui respire
    accentLight.position.x = 3 + Math.sin(time * 0.0006) * 1.5;
    accentLight.position.y = 2 + Math.cos(time * 0.00045) * 0.8;

    renderer.render(scene, camera);

    rafId = requestAnimationFrame(render);
  }

  function start() {
    if (rafId || !running || !visible || !inView) return;
    lastTime = 0;
    rafId = requestAnimationFrame(render);
  }

  function stop() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function setEnabled(enabled) {
    running = enabled;
    if (enabled) start(); else stop();
  }

  // Visibilité onglet
  function onVisibilityChange() {
    visible = !document.hidden;
    if (visible) start(); else stop();
  }

  // IntersectionObserver pour pause hors viewport
  let io = null;
  if ("IntersectionObserver" in window) {
    io = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      if (inView) start(); else stop();
    }, { threshold: 0.01 });
    io.observe(canvas);
  }

  // ResizeObserver
  let ro = null;
  if ("ResizeObserver" in window) {
    ro = new ResizeObserver(resize);
    ro.observe(canvas);
  }

  // Contexte WebGL perdu/restauré
  function onContextLost(e) { e.preventDefault(); stop(); }
  function onContextRestored() { start(); }
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);

  // Événements interaction
  canvas.addEventListener("pointermove", onPointerMove, { passive: true });
  canvas.addEventListener("pointerleave", onPointerLeave, { passive: true });

  // Apparence (thème/accent) — MutationObserver sur documentElement
  let mo = null;
  function applyAppearance() {
    const { accent, dark } = readAppearance();
    // Recrée les matériaux avec le nouvel accent
    // Note: pour simplicité, on met à jour les couleurs existantes
    const newMaterials = createMaterials(accent.getHexString(), dark);
    Object.keys(materials).forEach(key => {
      if (materials[key].color) materials[key].color.copy(newMaterials[key].color);
      if (materials[key].emissive) materials[key].emissive.copy(newMaterials[key].emissive || newMaterials[key].color);
    });
    accentLight.color.copy(materials.wire.color);
    // Met à jour les couleurs des meshes qui ont .setColorAt
    // (les presets qui utilisent instanceColor devront être rafraîchis)
    renderer.render(scene, camera);
  }
  mo = new MutationObserver(applyAppearance);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "style"] });

  // Reduced motion
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  function onReduceMotionChange(e) {
    if (e.matches) { running = false; stop(); }
    else if (inView && visible) start();
  }
  reduceMotion.addEventListener?.("change", onReduceMotionChange);

  // Nettoyage complet
  function destroy() {
    stop();
    mo?.disconnect();
    reduceMotion.removeEventListener?.("change", onReduceMotionChange);
    io?.disconnect();
    ro?.disconnect();
    document.removeEventListener("visibilitychange", onVisibilityChange);
    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerleave", onPointerLeave);
    canvas.removeEventListener("webglcontextlost", onContextLost);
    canvas.removeEventListener("webglcontextrestored", onContextRestored);

    scene.traverse(obj => {
      obj.geometry?.dispose?.();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach(m => m?.dispose?.());
    });
    renderer.dispose();
    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerleave", onPointerLeave);
  }

  // Initialisation
  resize();
  document.addEventListener("visibilitychange", onVisibilityChange);
  start();

  return {
    setEnabled,
    destroy,
    resize,
    getScene: () => scene,
    getCamera: () => camera,
    getRenderer: () => renderer,
  };
}

/* --------------------------------------------------------------------------
   EXPORTS PUBLICS
   -------------------------------------------------------------------------- */

/** Scène hero (plein écran, preset par défaut "code-terminal") */
export function initHeroScene(canvas) {
  return createSceneController(canvas, "code-terminal", {
    accent: "#22d3ee",
    speed: 1.0,
    density: 1.0,
    interactive: true,
  });
}

/** Scène pour carte projet (miniature, preset selon projet) */
export function initCardScene(canvas, projectConfig) {
  const preset = projectConfig?.scene3d?.preset || "geometry-lab";
  return createSceneController(canvas, preset, {
    accent: projectConfig?.scene3d?.accent,
    speed: projectConfig?.scene3d?.speed,
    density: projectConfig?.scene3d?.density,
    interactive: projectConfig?.scene3d?.interactive !== false,
    terminal: projectConfig?.scene3d?.terminal,
    particles: projectConfig?.scene3d?.particles,
    geometry: projectConfig?.scene3d?.geometry,
  });
}

/** Scène pour modale détail (plus grande, interactive) */
export function initModalScene(canvas, projectConfig) {
  const preset = projectConfig?.scene3d?.preset || "geometry-lab";
  return createSceneController(canvas, preset, {
    accent: projectConfig?.scene3d?.accent,
    speed: projectConfig?.scene3d?.speed,
    density: (projectConfig?.scene3d?.density || 1) * 1.2,
    interactive: true,
    terminal: projectConfig?.scene3d?.terminal,
    particles: projectConfig?.scene3d?.particles,
    geometry: projectConfig?.scene3d?.geometry,
  });
}

/** Détruit proprement un contrôleur de scène */
export function destroyScene(controller) {
  if (controller && typeof controller.destroy === "function") {
    controller.destroy();
  }
}