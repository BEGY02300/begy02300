/* ==========================================================================
   Scène 3D du hero - Three.js r187 servi localement (assets/js/vendor/).
   --------------------------------------------------------------------------
   Sculpture technologique originale, construite entièrement en code :
   - noyau déformé par un shader (fresnel cyan, bruit, réaction au curseur) ;
   - coque filaire, anneaux orbitaux et satellites métalliques indépendants ;
   - champ de particules avec shader de scintillement ;
   - halo additif, grille holographique et éclairage studio (PMREM).
   Interactions : parallaxe souris (la sculpture suit le pointeur), distorsion
   à l'approche du noyau, élan au clic, rotation et plongée au défilement.
   Cycle de vie : pause hors écran/onglet caché, DPR plafonné, arrêt propre
   en mode léger, image fixe si mouvement réduit, scène allégée sur appareil
   modeste (data-qualite="reduite"), aucun blocage du contenu.
   ========================================================================== */

import * as THREE from "./vendor/three.module.js";
import { RoomEnvironment } from "./vendor/RoomEnvironment.js";

const ACCENT_DEFAUT = "#22d3ee";

/* Lit l'accent et le thème courants dans les variables CSS du document. */
function lireApparence() {
  const styles = getComputedStyle(document.documentElement);
  const brut = styles.getPropertyValue("--accent-raw").trim() || styles.getPropertyValue("--accent").trim() || ACCENT_DEFAUT;
  let accent;
  try {
    accent = new THREE.Color(brut);
  } catch {
    accent = new THREE.Color(ACCENT_DEFAUT);
  }
  return { accent, sombre: document.documentElement.getAttribute("data-theme") !== "light" };
}

/* Générateur pseudo-aléatoire déterministe : même composition à chaque visite. */
function alea(graine) {
  let etat = graine >>> 0;
  return () => {
    etat = (etat * 1664525 + 1013904223) >>> 0;
    return etat / 4294967296;
  };
}

/* Halo radial dessiné en canvas : évite un fichier texture et reste net. */
function textureHalo() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const degrade = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  degrade.addColorStop(0, "rgba(255,255,255,1)");
  degrade.addColorStop(0.22, "rgba(255,255,255,0.5)");
  degrade.addColorStop(0.55, "rgba(255,255,255,0.12)");
  degrade.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = degrade;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/* --------------------------------------------------------------------------
   Shaders
   -------------------------------------------------------------------------- */

const NOYAU_VERT = `
uniform float uTime;
uniform float uNear;
uniform float uPulse;
varying vec3 vNormale;
varying vec3 vVue;
varying float vBruit;

float hash(vec3 p) {
  return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
}

float bruit(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1.0, 0.0, 0.0)), f.x),
        mix(hash(i + vec3(0.0, 1.0, 0.0)), hash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(hash(i + vec3(0.0, 0.0, 1.0)), hash(i + vec3(1.0, 0.0, 1.0)), f.x),
        mix(hash(i + vec3(0.0, 1.0, 1.0)), hash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
    f.z);
}

void main() {
  vec3 pos = position;
  float n = bruit(normal * 2.1 + vec3(uTime * 0.28, uTime * 0.11, -uTime * 0.19));
  float amplitude = 0.035 + uNear * 0.11 + uPulse * 0.07;
  pos += normal * (n - 0.5) * amplitude * 2.4;
  vBruit = n;
  vec4 vue = modelViewMatrix * vec4(pos, 1.0);
  vNormale = normalize(normalMatrix * normal);
  vVue = normalize(-vue.xyz);
  gl_Position = projectionMatrix * vue;
}
`;

const NOYAU_FRAG = `
uniform vec3 uAccent;
uniform float uTime;
uniform float uNear;
uniform float uPulse;
varying vec3 vNormale;
varying vec3 vVue;
varying float vBruit;

void main() {
  float fresnel = pow(1.0 - clamp(dot(normalize(vNormale), normalize(vVue)), 0.0, 1.0), 2.3);
  float lignes = smoothstep(0.44, 0.5, abs(sin(vBruit * 24.0 + uTime * 1.1)));
  vec3 base = mix(vec3(0.012, 0.026, 0.04), uAccent * 0.45, fresnel);
  vec3 couleur = base + uAccent * fresnel * (0.8 + uNear * 1.2 + uPulse * 0.9);
  couleur += uAccent * lignes * (0.1 + uNear * 0.18);
  gl_FragColor = vec4(couleur, 1.0);
}
`;

const PARTICULES_VERT = `
attribute float aTaille;
attribute float aPhase;
uniform float uTime;
uniform float uPixelRatio;
varying float vAlpha;

void main() {
  vec3 p = position;
  p.y += sin(uTime * 0.45 + aPhase) * 0.14;
  p.x += cos(uTime * 0.3 + aPhase * 1.7) * 0.1;
  p.z += sin(uTime * 0.24 + aPhase * 0.6) * 0.12;
  vec4 vue = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = aTaille * uPixelRatio * (22.0 / max(0.2, -vue.z));
  gl_Position = projectionMatrix * vue;
  vAlpha = 0.3 + 0.7 * (0.5 + 0.5 * sin(uTime * 1.15 + aPhase * 2.3));
}
`;

const PARTICULES_FRAG = `
uniform vec3 uAccent;
varying float vAlpha;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  if (d > 0.5) discard;
  float halo = smoothstep(0.5, 0.0, d);
  gl_FragColor = vec4(uAccent, halo * vAlpha);
}
`;

/* --------------------------------------------------------------------------
   Initialisation
   -------------------------------------------------------------------------- */

/**
 * Initialise la scène 3D du hero.
 * @param {HTMLCanvasElement} canvas
 * @returns {{ setEnabled: (actif: boolean) => void, destroy: () => void } | null}
 */
export function initHeroScene(canvas) {
  if (!canvas) return null;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
    });
  } catch (erreur) {
    console.warn("Scène 3D désactivée :", erreur.message);
    return null;
  }

  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 80);
  camera.position.set(0, 0.5, 10);

  let look = lireApparence();
  const accent = look.accent.clone();
  const compactInit = canvas.clientWidth > 0 && canvas.clientWidth < 900;
  // Appareil modeste (4 cœurs/mémoire) : la scène reste animée mais allégée
  // (moins de particules, tampon plus petit, 15 images/s sur écran étroit).
  const qualiteReduite = document.documentElement.dataset.qualite === "reduite";

  /* Environnement studio : reflets crédibles sur les satellites métalliques.
     Sur un écran étroit, on s'en passe : la génération PMREM coûte cher au
     démarrage et les lumières suffisent à la composition réduite. */
  let pmrem = null;
  let environnement = null;
  if (!compactInit) {
    pmrem = new THREE.PMREMGenerator(renderer);
    environnement = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = environnement;
  }

  const lumiereAmbiante = new THREE.HemisphereLight(0xdff6ff, 0x061018, 0.7);
  const lumiereCle = new THREE.DirectionalLight(0xffffff, 2.4);
  lumiereCle.position.set(-6, 8, 6);
  const lumiereAccent = new THREE.PointLight(accent, 60, 34, 2);
  lumiereAccent.position.set(4.5, 2.2, 4);
  const lumiereContre = new THREE.PointLight(0x3b82f6, 26, 26, 2);
  lumiereContre.position.set(-4, -1.5, -3);
  scene.add(lumiereAmbiante, lumiereCle, lumiereAccent, lumiereContre);

  const racine = new THREE.Group();
  scene.add(racine);

  /* Sol quadrillé : un plan holographique étendu sous la sculpture. */
  const sol = new THREE.GridHelper(48, 48, accent.clone(), 0x27394a);
  sol.position.set(0, -2.15, 0);
  sol.material.transparent = true;
  sol.material.opacity = 0.16;
  sol.material.depthWrite = false;
  scene.add(sol);

  /* ---------------------------------------------------------------------
     Noyau : sphère déformée par shader + coque filaire
     --------------------------------------------------------------------- */
  const noyauGroupe = new THREE.Group();
  racine.add(noyauGroupe);

  const uniformsNoyau = {
    uTime: { value: 0 },
    uNear: { value: 0 },
    uPulse: { value: 0 },
    uAccent: { value: accent.clone() },
  };

  const noyau = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.72, compactInit ? 3 : 4),
    new THREE.ShaderMaterial({
      uniforms: uniformsNoyau,
      vertexShader: NOYAU_VERT,
      fragmentShader: NOYAU_FRAG,
    })
  );
  noyau.rotation.set(0.4, 0.7, 0.1);
  noyauGroupe.add(noyau);

  const coque = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.22, 1),
    new THREE.MeshBasicMaterial({
      color: accent,
      wireframe: true,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  noyauGroupe.add(coque);

  const noyauInterieur = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.42, 1),
    new THREE.MeshBasicMaterial({
      color: 0xdffbff,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  noyauGroupe.add(noyauInterieur);

  /* Halo additif face caméra : donne la sensation d'émission lumineuse. */
  const haloTexture = textureHalo();
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: haloTexture,
    color: accent,
    transparent: true,
    opacity: 0.5,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  halo.scale.setScalar(7);
  racine.add(halo);

  /* ---------------------------------------------------------------------
     Anneaux orbitaux
     --------------------------------------------------------------------- */
  const anneaux = [];
  const defsAnneaux = [
    { rayon: 1.7, epaisseur: 0.008, inclinaison: [1.35, 0.1, 0.25], vitesse: 0.1, opacite: 0.4 },
    { rayon: 2.2, epaisseur: 0.006, inclinaison: [-0.5, 0.65, -0.2], vitesse: -0.07, opacite: 0.26 },
    { rayon: 2.7, epaisseur: 0.004, inclinaison: [0.35, -0.4, 0.8], vitesse: 0.045, opacite: 0.16 },
  ];
  for (const def of defsAnneaux) {
    const matiere = new THREE.MeshBasicMaterial({
      color: accent,
      transparent: true,
      opacity: def.opacite,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const anneau = new THREE.Mesh(new THREE.TorusGeometry(def.rayon, def.epaisseur, 4, compactInit ? 96 : 200), matiere);
    anneau.rotation.set(...def.inclinaison);
    anneau.userData = { vitesse: def.vitesse, base: def.inclinaison[2], opacite: def.opacite };
    racine.add(anneau);
    anneaux.push(anneau);
  }

  /* ---------------------------------------------------------------------
     Satellites métalliques en orbite
     --------------------------------------------------------------------- */
  const satellites = [];
  const formes = compactInit
    ? [
      () => new THREE.OctahedronGeometry(0.1, 0),
      () => new THREE.BoxGeometry(0.11, 0.11, 0.11),
      () => new THREE.TetrahedronGeometry(0.1),
    ]
    : [
      () => new THREE.OctahedronGeometry(0.11, 0),
      () => new THREE.TetrahedronGeometry(0.12),
      () => new THREE.BoxGeometry(0.13, 0.13, 0.13),
      () => new THREE.TorusGeometry(0.09, 0.025, 8, 24),
      () => new THREE.IcosahedronGeometry(0.09, 0),
      () => new THREE.ConeGeometry(0.09, 0.18, 6),
    ];
  const hasardSat = alea(9021);
  formes.forEach((forme, i) => {
    const matiere = new THREE.MeshStandardMaterial({
      color: 0xaec6d6,
      metalness: 0.92,
      roughness: 0.2,
      emissive: accent,
      emissiveIntensity: 0.25,
    });
    const mesh = new THREE.Mesh(forme(), matiere);
    mesh.userData = {
      rayon: 1.55 + i * 0.24,
      vitesse: 0.2 + hasardSat() * 0.18,
      phase: hasardSat() * Math.PI * 2,
      oscillation: 0.4 + hasardSat() * 0.6,
    };
    racine.add(mesh);
    satellites.push(mesh);
  });

  /* ---------------------------------------------------------------------
     Fragments filaires : petits morceaux de « matière web » (fenêtre, cube,
     équerre) qui flottent autour de la sculpture pour habiter l'espace vide.
     Quelques arêtes seulement, aucun éclairage : coût négligeable.
     --------------------------------------------------------------------- */
  const fragments = [];
  const defsFragments = [
    { geo: () => new THREE.EdgesGeometry(new THREE.PlaneGeometry(0.5, 0.32)), position: [3.2, 1.2, -1.1], vitesse: 0.2 },
    { geo: () => new THREE.EdgesGeometry(new THREE.BoxGeometry(0.24, 0.24, 0.24)), position: [-2.7, 1.7, -0.6], vitesse: -0.16 },
    { geo: () => new THREE.EdgesGeometry(new THREE.PlaneGeometry(0.36, 0.24)), position: [2.4, -1.4, 0.5], vitesse: 0.14 },
    { geo: () => new THREE.EdgesGeometry(new THREE.TetrahedronGeometry(0.18)), position: [-3.1, -1.1, 0.7], vitesse: -0.12 },
  ];
  const hasardFrag = alea(3311);
  for (const def of (compactInit ? defsFragments.slice(0, 2) : defsFragments)) {
    const matiere = new THREE.LineBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const lignes = new THREE.LineSegments(def.geo(), matiere);
    lignes.position.set(...def.position);
    lignes.userData = { base: def.position.slice(), vitesse: def.vitesse, phase: hasardFrag() * Math.PI * 2 };
    racine.add(lignes);
    fragments.push(lignes);
  }

  /* ---------------------------------------------------------------------
     Particules
     --------------------------------------------------------------------- */
  const etat = {
    actif: true,
    visible: !document.hidden,
    dansVue: true,
    compact: false,
    baseX: 2.4,
    baseY: 0,
    echelle: 1,
    survol: 0,
  };

  const particulesGroupe = new THREE.Group();
  racine.add(particulesGroupe);
  let particules = null;
  let uniformsParticules = null;

  function construireParticules(nombre) {
    const hasard = alea(4711);
    const positions = new Float32Array(nombre * 3);
    const tailles = new Float32Array(nombre);
    const phases = new Float32Array(nombre);
    for (let i = 0; i < nombre; i += 1) {
      const rayon = 1.4 + hasard() * 4.4;
      const theta = hasard() * Math.PI * 2;
      const phi = Math.acos(2 * hasard() - 1);
      positions[i * 3] = rayon * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = rayon * Math.cos(phi) * 0.66;
      positions[i * 3 + 2] = rayon * Math.sin(phi) * Math.sin(theta) - 1.2;
      tailles[i] = 0.5 + hasard() * 1.7;
      phases[i] = hasard() * Math.PI * 2;
    }
    const geometrie = new THREE.BufferGeometry();
    geometrie.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometrie.setAttribute("aTaille", new THREE.BufferAttribute(tailles, 1));
    geometrie.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
    uniformsParticules = {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uAccent: { value: accent.clone() },
    };
    const matiere = new THREE.ShaderMaterial({
      uniforms: uniformsParticules,
      vertexShader: PARTICULES_VERT,
      fragmentShader: PARTICULES_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    particules = new THREE.Points(geometrie, matiere);
    particulesGroupe.add(particules);
  }

  /* ---------------------------------------------------------------------
     Mise en page responsive
     --------------------------------------------------------------------- */

  function ajusterTaille() {
    const largeur = canvas.clientWidth;
    const hauteur = canvas.clientHeight;
    if (!largeur || !hauteur) return;
    etat.compact = window.innerWidth <= 1024 || largeur / hauteur < 1.15;
    // Tampon de rendu réduit sur écran étroit / appareil modeste : le coût
    // GPU baisse sans toucher à la géométrie ni à la composition.
    const facteur = etat.compact ? (qualiteReduite ? 0.62 : 0.72) : 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, etat.compact ? 1 : 1.75));
    renderer.setSize(Math.round(largeur * facteur), Math.round(hauteur * facteur), false);
    camera.aspect = largeur / hauteur;
    camera.fov = etat.compact ? 50 : 40;
    camera.updateProjectionMatrix();
    if (etat.compact) {
      etat.baseX = 0;
      etat.baseY = 0.45;
      etat.echelle = Math.min(1.0, Math.max(0.7, largeur / 620));
    } else {
      const demiLargeur = 10 * Math.tan((40 * Math.PI) / 360) * camera.aspect;
      etat.baseX = demiLargeur * 0.44;
      etat.baseY = 0.1;
      etat.echelle = Math.min(1.05, Math.max(0.8, camera.aspect / 1.85));
    }
    racine.scale.setScalar(etat.echelle);
    racine.position.x = etat.baseX;
    racine.position.y = etat.baseY;
    if (uniformsParticules) uniformsParticules.uPixelRatio.value = renderer.getPixelRatio();
    dessiner(0);
  }

  /* Niveau de détail : moins de particules sur un écran étroit ou modeste. */
  function ajusterNiveauDetail() {
    const nombre = etat.compact ? (qualiteReduite ? 96 : 180) : 720;
    if (particules && particules.geometry.getAttribute("position").count === nombre) return;
    if (particules) {
      particulesGroupe.remove(particules);
      particules.geometry.dispose();
      particules.material.dispose();
    }
    construireParticules(nombre);
    if (uniformsParticules) uniformsParticules.uPixelRatio.value = renderer.getPixelRatio();
  }

  /* ---------------------------------------------------------------------
     Interaction : souris, clic, défilement, visibilité
     --------------------------------------------------------------------- */

  const souris = { x: 0, y: 0, cibleX: 0, cibleY: 0 };
  let proche = 0;
  let procheCible = 0;
  let survolCible = 0;
  let defilement = 0;
  let defilementCible = 0;
  let rotation = 0;
  let impulsion = 0;
  let dragRotY = 0;
  let dragRotX = 0;
  let velY = 0;
  let velX = 0;
  let glisse = false;
  let dragX = 0;
  let dragY = 0;
  let dragDistance = 0;
  let dragId = null;
  let temps = 0;
  let dernier = 0;
  let dernierRendu = 0;
  let raf = 0;

  function surPointeur(evenement) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (evenement.clientX - rect.left) / rect.width;
    const py = (evenement.clientY - rect.top) / rect.height;
    souris.cibleX = Math.max(-1, Math.min(1, px * 2 - 1));
    souris.cibleY = Math.max(-1, Math.min(1, py * 2 - 1));
    // Proximité du noyau à l'écran (vers 72 % en grand écran, centré sur mobile).
    const cibleX = etat.compact ? 0.5 : 0.72;
    const distance = Math.hypot(px - cibleX, py - 0.5);
    procheCible = Math.max(0, Math.min(1, 1 - distance / 0.34));
    // Survol déduit de la distance à l'écran : aucun raycast par image.
    survolCible = procheCible > 0.25 ? Math.min(1, (procheCible - 0.25) * 2.2) : 0;

    if (glisse && (dragId === null || evenement.pointerId === dragId)) {
      const dx = evenement.clientX - dragX;
      const dy = evenement.clientY - dragY;
      dragX = evenement.clientX;
      dragY = evenement.clientY;
      dragDistance += Math.hypot(dx, dy);
      const vy = dx * 0.009;
      const vx = dy * 0.007;
      dragRotY += vy;
      dragRotX = Math.max(-1.1, Math.min(1.1, dragRotX + vx));
      velY = vy * 24;
      velX = vx * 24;
    }
  }

  function surSortie() {
    if (glisse) return;
    souris.cibleX = 0;
    souris.cibleY = 0;
    procheCible = 0;
    survolCible = 0;
  }

  function surPression(evenement) {
    if (evenement.button !== 0 && evenement.pointerType === "mouse") return;
    glisse = true;
    dragId = evenement.pointerId;
    dragX = evenement.clientX;
    dragY = evenement.clientY;
    dragDistance = 0;
    canvas.classList.add("is-dragging");
    canvas.setPointerCapture?.(evenement.pointerId);
  }

  function surRelachement() {
    if (!glisse) return;
    glisse = false;
    canvas.classList.remove("is-dragging");
    if (dragId !== null) {
      try { canvas.releasePointerCapture?.(dragId); } catch { /* ignore */ }
    }
    dragId = null;
    if (dragDistance < 6) impulsion = Math.min(2.8, impulsion + 1.25);
  }

  function surDefilement() {
    // Progression dans le hero (et non sur toute la page) : dès le premier
    // écran, défiler fait tourner et plonger la sculpture de façon lisible.
    const hero = canvas.parentElement;
    const hauteurHero = Math.max(1, hero?.offsetHeight || window.innerHeight);
    defilementCible = Math.max(0, Math.min(1, window.scrollY / hauteurHero));
  }

  function dessiner(dt) {
    temps += dt;
    souris.x += (souris.cibleX - souris.x) * Math.min(1, dt * 5 + 0.05);
    souris.y += (souris.cibleY - souris.y) * Math.min(1, dt * 5 + 0.05);
    proche += (procheCible - proche) * Math.min(1, dt * 6 + 0.06);
    defilement += (defilementCible - defilement) * Math.min(1, dt * 6 + 0.06);
    impulsion *= Math.pow(0.05, dt);
    etat.survol += (survolCible - etat.survol) * Math.min(1, dt * 8 + 0.08);

    rotation += dt * (0.14 + impulsion * 0.9);
    if (!glisse) {
      dragRotY += velY * dt;
      dragRotX = Math.max(-1.1, Math.min(1.1, dragRotX + velX * dt));
      const frein = Math.pow(0.05, dt);
      velY *= frein;
      velX *= frein;
    }

    /* Noyau : respiration organique, rotation lente, distorsion au curseur et au glisser. */
    noyau.rotation.y += dt * (0.22 + Math.sin(temps * 0.37) * 0.06);
    noyau.rotation.x += dt * (0.11 + Math.cos(temps * 0.29) * 0.04);
    const respiration = 1 + Math.sin(temps * 0.85) * 0.018 + etat.survol * 0.06 + impulsion * 0.03;
    noyauGroupe.scale.setScalar(respiration);
    noyauGroupe.rotation.y = dragRotY + souris.x * 0.7 + defilement * 2.4;
    noyauGroupe.rotation.x = dragRotX - souris.y * 0.4 - defilement * 0.55;
    noyauGroupe.position.y = Math.sin(temps * 0.55) * 0.06 - defilement * 0.95;
    // La sculpture suit le pointeur et s'enfonce au fil du défilement.
    racine.position.x = etat.baseX + souris.x * (etat.compact ? 0.14 : 0.45);
    racine.position.y = etat.baseY - souris.y * (etat.compact ? 0.1 : 0.28) - defilement * 0.35;
    racine.rotation.y = dragRotY * 0.45 + souris.x * 0.18;
    racine.rotation.x = dragRotX * 0.35;
    // Respiration très légère de l'ensemble : la scène ne paraît jamais figée.
    racine.scale.setScalar(etat.echelle * (1 + Math.sin(temps * 0.6) * 0.012 + impulsion * 0.08));

    coque.rotation.y -= dt * 0.16;
    coque.rotation.z += dt * 0.09;
    coque.material.opacity = 0.18 + etat.survol * 0.16 + Math.sin(temps * 0.7) * 0.03;
    noyauInterieur.scale.setScalar(1 + Math.sin(temps * 1.3) * 0.08 + impulsion * 0.1);
    noyauInterieur.rotation.y -= dt * 0.4;

    uniformsNoyau.uTime.value = temps;
    uniformsNoyau.uNear.value = proche;
    uniformsNoyau.uPulse.value = impulsion;
    if (uniformsParticules) uniformsParticules.uTime.value = temps;

    halo.material.opacity = 0.34 + Math.sin(temps * 0.8) * 0.06 + proche * 0.22 + impulsion * 0.12;
    halo.scale.setScalar(6.6 + Math.sin(temps * 0.6) * 0.3 + proche * 0.9 + defilement * 0.8);

    /* Anneaux : vitesses modulées, jamais deux fois le même rythme. */
    for (const anneau of anneaux) {
      anneau.rotation.z += dt * (anneau.userData.vitesse + Math.sin(temps * 0.33 + anneau.userData.base) * 0.02 + impulsion * 0.45);
      anneau.rotation.x += dt * anneau.userData.vitesse * 0.22;
      anneau.rotation.y = souris.x * 0.3 + defilement * 1.1;
      anneau.material.opacity = anneau.userData.opacite * (1 + etat.survol * 0.5 + proche * 0.4 + defilement * 0.3 + impulsion * 0.6);
    }

    /* Satellites : orbites indépendantes, inclinaison propre, rotation locale. */
    for (const satellite of satellites) {
      const d = satellite.userData;
      const angle = temps * d.vitesse + d.phase;
      satellite.position.set(
        Math.cos(angle) * d.rayon,
        Math.sin(angle * 1.27 + d.phase) * d.oscillation,
        Math.sin(angle) * d.rayon
      );
      satellite.rotation.x += dt * (0.5 + d.vitesse);
      satellite.rotation.y += dt * (0.35 + d.vitesse * 1.4);
      satellite.material.emissiveIntensity = 0.2 + etat.survol * 0.4 + Math.sin(temps * 1.4 + d.phase) * 0.08;
    }

    if (particules) {
      particules.rotation.y += dt * (0.02 + souris.x * 0.04 + defilement * 0.26);
      particules.rotation.x = Math.sin(temps * 0.2) * 0.05 - souris.y * 0.08;
    }

    for (const fragment of fragments) {
      const d = fragment.userData;
      fragment.rotation.x += dt * d.vitesse;
      fragment.rotation.y += dt * d.vitesse * 1.4;
      fragment.position.y = d.base[1] + Math.sin(temps * 0.5 + d.phase) * 0.14;
      fragment.material.opacity = 0.24 + Math.sin(temps * 0.8 + d.phase) * 0.08 + etat.survol * 0.1;
    }

    sol.rotation.y = temps * 0.02 + souris.x * 0.08;
    sol.material.opacity = 0.13 + defilement * 0.14 + proche * 0.05;

    camera.position.x = souris.x * 0.75;
    camera.position.y = 0.5 - souris.y * 0.4 - defilement * 0.55;
    camera.position.z = 10 - defilement * 2.4;
    camera.lookAt(0, -0.1 - defilement * 0.45, 0);

    lumiereAccent.position.x = 4.5 + Math.sin(temps * 0.55) * 1.4;
    lumiereAccent.position.y = 2.2 + Math.cos(temps * 0.42) * 0.8;
    lumiereContre.position.z = -3 + Math.sin(temps * 0.31) * 1.2;

    renderer.render(scene, camera);
  }

  function doitTourner() {
    return etat.actif && etat.visible && etat.dansVue;
  }

  function boucle(maintenant) {
    raf = 0;
    if (!doitTourner()) return;
    if (!dernier) dernier = maintenant;
    const dt = Math.min(0.05, Math.max(0, (maintenant - dernier) / 1000));
    // Écran étroit : 20 images/s (15 sur appareil modeste), largement assez
    // pour une scène lente, et cela laisse respirer le processeur principal.
    const intervalle = etat.compact ? (qualiteReduite ? 66 : 50) : 0;
    if (intervalle && maintenant - dernierRendu < intervalle) {
      raf = requestAnimationFrame(boucle);
      return;
    }
    dernier = maintenant;
    dernierRendu = maintenant;
    dessiner(dt);
    raf = requestAnimationFrame(boucle);
  }

  function demarrer() {
    if (raf || !doitTourner()) return;
    dernier = 0;
    raf = requestAnimationFrame(boucle);
  }

  function arreter() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  /* ---------------------------------------------------------------------
     Apparence (accent, thème) et cycle de vie
     --------------------------------------------------------------------- */

  function appliquerApparence() {
    look = lireApparence();
    accent.copy(look.accent);
    uniformsNoyau.uAccent.value.copy(accent);
    if (uniformsParticules) uniformsParticules.uAccent.value.copy(accent);
    halo.material.color.copy(accent);
    lumiereAccent.color.copy(accent);
    sol.material.color.copy(accent);
    for (const anneau of anneaux) anneau.material.color.copy(accent);
    for (const satellite of satellites) satellite.material.emissive.copy(accent);
    dessiner(0);
  }

  const observateurApparence = new MutationObserver(appliquerApparence);
  observateurApparence.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "style"] });

  const hero = canvas.parentElement;
  hero?.addEventListener("pointermove", surPointeur, { passive: true });
  hero?.addEventListener("pointerleave", surSortie, { passive: true });
  canvas.addEventListener("pointerdown", surPression, { passive: true });
  window.addEventListener("pointerup", surRelachement, { passive: true });
  window.addEventListener("pointercancel", surRelachement, { passive: true });
  window.addEventListener("scroll", surDefilement, { passive: true });
  window.addEventListener("resize", ajusterTaille, { passive: true });

  const surVisibilite = () => {
    etat.visible = !document.hidden;
    if (etat.visible) demarrer();
    else arreter();
  };
  document.addEventListener("visibilitychange", surVisibilite);

  let observateurVue = null;
  if ("IntersectionObserver" in window) {
    observateurVue = new IntersectionObserver(([entree]) => {
      etat.dansVue = entree.isIntersecting;
      if (etat.dansVue) demarrer();
      else arreter();
    }, { threshold: 0 });
    observateurVue.observe(canvas);
  }

  let observateurTaille = null;
  if ("ResizeObserver" in window) {
    observateurTaille = new ResizeObserver(() => {
      ajusterTaille();
      ajusterNiveauDetail();
    });
    observateurTaille.observe(canvas);
  }

  const surPerteContexte = (evenement) => {
    evenement.preventDefault();
    arreter();
  };
  canvas.addEventListener("webglcontextlost", surPerteContexte);
  canvas.addEventListener("webglcontextrestored", demarrer);

  ajusterTaille();
  ajusterNiveauDetail();
  surDefilement();
  demarrer();

  return {
    setEnabled(actif) {
      etat.actif = Boolean(actif);
      if (etat.actif) demarrer();
      else arreter();
    },
    destroy() {
      arreter();
      observateurApparence.disconnect();
      observateurVue?.disconnect();
      observateurTaille?.disconnect();
      hero?.removeEventListener("pointermove", surPointeur);
      hero?.removeEventListener("pointerleave", surSortie);
      canvas.removeEventListener("pointerdown", surPression);
      window.removeEventListener("pointerup", surRelachement);
      window.removeEventListener("pointercancel", surRelachement);
      window.removeEventListener("scroll", surDefilement);
      window.removeEventListener("resize", ajusterTaille);
      document.removeEventListener("visibilitychange", surVisibilite);
      canvas.removeEventListener("webglcontextlost", surPerteContexte);
      canvas.removeEventListener("webglcontextrestored", demarrer);
      haloTexture.dispose();
      pmrem?.dispose();
      environnement?.dispose();
      scene.traverse((objet) => {
        objet.geometry?.dispose?.();
        const matieres = Array.isArray(objet.material) ? objet.material : [objet.material];
        matieres.forEach((matiere) => matiere?.dispose?.());
      });
      renderer.dispose();
    },
  };
}
