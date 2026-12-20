/* ==========================================================================
   Décor 3D procédural - Auguste (BEGY02300)
   --------------------------------------------------------------------------
   Petites scènes Three.js réutilisables, sans aucune image : cristal de la
   navbar, filet de nœuds du centre, frise séparatrice et diorama de contact.
   Règles communes :
   - DPR plafonné (1.5 par défaut, 2 maximum) ;
   - repli silencieux si WebGL est indisponible (le CSS reste lisible) ;
   - boucle coupée quand l'onglet est caché ou la zone hors écran ;
   - `prefers-reduced-motion` : une seule image, pas de boucle continue ;
   - démontage propre : observateurs coupés, géométries/matériaux libérés.
   ========================================================================== */

import * as THREE from "./vendor/three.module.js";

export const PALETTE = {
  fond: 0x060c11,
  sol: 0x0b1824,
  cyan: 0x22d3ee,
  acier: 0x93b3c6,
  clair: 0xe8f6fb,
  sombre: 0x070d14,
};

const mouvementReduit = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* Base commune : rendu, caméra, lumières, pointeur, défilement, boucle et
   démontage. Chaque scène n'a plus qu'à remplir `groupe` et fournir `animer`. */
export function creerScene(canvas, options = {}) {
  if (!canvas) return null;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
  } catch {
    canvas.classList.add("sans-webgl");
    return null;
  }
  const config = {
    fov: 34,
    camera: [0, 4, 15],
    cible: [0, 0.6, 0],
    dprMax: 1.5,
    ...options,
  };
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(config.fov, 1, 0.1, 200);
  camera.position.set(...config.camera);
  camera.lookAt(...config.cible);
  const groupe = new THREE.Group();
  scene.add(groupe);

  scene.add(new THREE.HemisphereLight(0xbfe9ff, 0x081018, 1.05));
  const soleil = new THREE.DirectionalLight(0xffffff, 1.2);
  soleil.position.set(-6, 9, 7);
  scene.add(soleil);
  const lueur = new THREE.PointLight(PALETTE.cyan, 26, 40, 2);
  lueur.position.set(4, 3, 5);
  scene.add(lueur);

  const pointeur = { x: 0, y: 0, actif: false };
  canvas.addEventListener("pointermove", (evenement) => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    pointeur.x = ((evenement.clientX - rect.left) / rect.width) * 2 - 1;
    pointeur.y = ((evenement.clientY - rect.top) / rect.height) * 2 - 1;
    pointeur.actif = true;
  }, { passive: true });
  canvas.addEventListener("pointerleave", () => { pointeur.actif = false; }, { passive: true });
  canvas.addEventListener("pointercancel", () => { pointeur.actif = false; }, { passive: true });

  let defilement = 0;
  const lireDefilement = () => {
    const rect = canvas.getBoundingClientRect();
    const h = window.innerHeight || 1;
    defilement = Math.max(0, Math.min(1, 1 - (rect.top + rect.height / 2) / (h + rect.height)));
  };

  const reduit = mouvementReduit();
  let actif = true;
  let visible = true;
  let raf = 0;
  let dernier = 0;
  let temps = 0;
  let animer = null;

  function redimensionner() {
    const l = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!l || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, config.dprMax));
    renderer.setSize(l, h, false);
    camera.aspect = l / h;
    camera.updateProjectionMatrix();
    rendre(0);
  }
  if ("ResizeObserver" in window) new ResizeObserver(redimensionner).observe(canvas);
  else window.addEventListener("resize", redimensionner);

  function rendre(dt) {
    temps += dt;
    lireDefilement();
    if (animer) animer({ dt, temps, pointeur, defilement, camera, lueur });
    renderer.render(scene, camera);
  }

  function boucle(ts) {
    raf = 0;
    if (!actif || !visible) return;
    const dt = dernier ? Math.min(0.05, (ts - dernier) / 1000) : 0;
    dernier = ts;
    rendre(dt);
    raf = requestAnimationFrame(boucle);
  }
  function demarrer() {
    if (raf || reduit || !actif || !visible) return;
    dernier = 0;
    raf = requestAnimationFrame(boucle);
  }
  function arreter() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  // Mouvement réduit : une image, et on ne redessine qu'au survol/resize.
  canvas.addEventListener("pointermove", () => { if (reduit) rendre(0); }, { passive: true });

  document.addEventListener("visibilitychange", () => {
    actif = !document.hidden;
    if (actif) demarrer();
    else arreter();
  });
  let observateur = null;
  if ("IntersectionObserver" in window) {
    observateur = new IntersectionObserver(([entree]) => {
      visible = entree.isIntersecting;
      if (visible) demarrer();
      else arreter();
    }, { threshold: 0 });
    observateur.observe(canvas);
  }

  redimensionner();

  return {
    THREE, scene, camera, groupe, pointeur, renderer, lueur, reduit,
    get defilement() { return defilement; },
    definirAnimation(fonction) {
      animer = fonction;
      rendre(0);
      demarrer();
    },
    demarrer,
    arreter,
    detruire() {
      arreter();
      observateur?.disconnect();
      scene.traverse((objet) => {
        objet.geometry?.dispose?.();
        const matieres = Array.isArray(objet.material) ? objet.material : [objet.material];
        matieres.forEach((matiere) => matiere?.dispose?.());
      });
      renderer.dispose();
    },
  };
}

/* --------------------------------------------------------------------------
   Outils de construction low poly (partagés par toutes les scènes)
   -------------------------------------------------------------------------- */
export function matiere(couleur, options = {}) {
  return new THREE.MeshStandardMaterial({ color: couleur, flatShading: true, roughness: 0.78, metalness: 0.12, ...options });
}

export function neon(couleur = PALETTE.cyan, intensite = 0.9) {
  return matiere(couleur, { emissive: couleur, emissiveIntensity: intensite, roughness: 0.4 });
}

/* Petit cristal réutilisable : facettes translucides + arêtes filaires. */
export function creerCristal(rayon = 0.5) {
  const groupe = new THREE.Group();
  const facettes = new THREE.Mesh(
    new THREE.IcosahedronGeometry(rayon, 0),
    matiere(PALETTE.cyan, { transparent: true, opacity: 0.28, emissive: PALETTE.cyan, emissiveIntensity: 0.35 })
  );
  const aretes = new THREE.LineSegments(
    new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(rayon * 1.15, 0)),
    new THREE.LineBasicMaterial({ color: PALETTE.cyan, transparent: true, opacity: 0.75 })
  );
  const noyau = new THREE.Mesh(new THREE.OctahedronGeometry(rayon * 0.42, 0), neon());
  groupe.add(facettes, aretes, noyau);
  groupe.userData.facettes = facettes;
  groupe.userData.aretes = aretes;
  return groupe;
}

/* Anneau incliné fin, pour les frises et le pont orbital. */
export function creerAnneau(rayon = 1, couleur = PALETTE.cyan) {
  const anneau = new THREE.Mesh(
    new THREE.TorusGeometry(rayon, 0.012, 4, 64),
    new THREE.MeshBasicMaterial({ color: couleur, transparent: true, opacity: 0.55 })
  );
  return anneau;
}

/* Ligne lumineuse entre deux points. */
export function creerLigne(a, b, couleur = PALETTE.cyan, opacite = 0.5) {
  const geo = new THREE.BufferGeometry().setFromPoints([a, b]);
  return new THREE.Line(geo, new THREE.LineBasicMaterial({ color: couleur, transparent: true, opacity: opacite }));
}

/* --------------------------------------------------------------------------
   1. Cristal de la navbar : icosaèdre filaire + facettes translucides,
   rotation douce, réaction au survol.
   -------------------------------------------------------------------------- */
export function initNavCristal(canvas) {
  const base = creerScene(canvas, { camera: [0, 0, 6], cible: [0, 0, 0], fov: 40 });
  if (!base) return null;
  const cristal = creerCristal(1.25);
  base.groupe.add(cristal);
  const anneau = creerAnneau(1.9);
  anneau.rotation.x = Math.PI * 0.42;
  base.groupe.add(anneau);
  base.definirAnimation(({ dt, temps, pointeur }) => {
    const survol = pointeur.actif ? 1 : 0;
    cristal.rotation.y += dt * (0.45 + survol * 0.6);
    cristal.rotation.x = Math.sin(temps * 0.5) * 0.18 + pointeur.y * 0.35;
    cristal.position.y = Math.sin(temps * 0.9) * 0.06 + pointeur.y * 0.08;
    cristal.scale.setScalar(1 + survol * 0.12);
    anneau.rotation.z += dt * 0.3;
    anneau.rotation.y = temps * 0.2;
    base.camera.position.x = pointeur.x * 0.5;
    base.camera.position.y = -pointeur.y * 0.35;
    base.camera.lookAt(0, 0, 0);
  });
  return base;
}

/* --------------------------------------------------------------------------
   2. Filet de nœuds du centre de la navbar : points reliés qui ondulent
   avec le défilement et s'écartent du pointeur.
   -------------------------------------------------------------------------- */
export function initNavNoeuds(canvas) {
  const base = creerScene(canvas, { camera: [0, 0.6, 9], cible: [0, 0, 0], fov: 42 });
  if (!base) return null;
  const nombre = 16;
  const noeuds = [];
  for (let i = 0; i < nombre; i += 1) {
    const x = (i / (nombre - 1) - 0.5) * 9;
    noeuds.push({ base: new THREE.Vector3(x, Math.sin(i * 1.7) * 0.5, Math.cos(i * 0.9) * 0.6), mesh: null });
  }
  const geoPoint = new THREE.IcosahedronGeometry(0.085, 0);
  for (const noeud of noeuds) {
    noeud.mesh = new THREE.Mesh(geoPoint, neon());
    base.groupe.add(noeud.mesh);
  }
  const segments = [];
  const paires = [];
  for (let i = 0; i < nombre - 1; i += 1) paires.push([i, i + 1]);
  for (let i = 0; i < nombre - 2; i += 2) paires.push([i, i + 2]);
  for (const [a, b] of paires) {
    const ligne = creerLigne(noeuds[a].base, noeuds[b].base, PALETTE.cyan, a + 1 === b ? 0.45 : 0.22);
    base.groupe.add(ligne);
    segments.push({ ligne, a, b });
  }
  base.definirAnimation(({ temps, pointeur, defilement }) => {
    // Le filet occupe toute la largeur disponible, quelle que soit la taille de l'en-tete.
    base.groupe.scale.x = base.camera.aspect * 0.69;
    const positions = noeuds.map((noeud, i) => {
      const x = noeud.base.x;
      const y = noeud.base.y + Math.sin(temps * 0.8 + i * 0.6 + defilement * 6) * 0.22;
      const z = noeud.base.z + Math.cos(temps * 0.5 + i * 0.4) * 0.25;
      const repulsion = pointeur.actif ? Math.max(0, 1 - Math.abs(x - pointeur.x * 4.5) / 2.4) : 0;
      return new THREE.Vector3(x, y + pointeur.y * repulsion * 0.6, z - repulsion * 0.5);
    });
    positions.forEach((p, i) => noeuds[i].mesh.position.copy(p));
    for (const { ligne, a, b } of segments) {
      ligne.geometry.setFromPoints([positions[a], positions[b]]);
    }
    base.camera.position.x = pointeur.x * 0.4;
    base.camera.lookAt(0, 0, 0);
  });
  return base;
}

/* --------------------------------------------------------------------------
   3. Frise séparatrice : polyèdres orbitaux, anneaux inclinés, micro-cubes
   et liens lumineux ; réagit au défilement (progression) et à la souris.
   -------------------------------------------------------------------------- */
export function initFrise(canvas) {
  const base = creerScene(canvas, { camera: [0, 2.2, 13], cible: [0, 0, 0], fov: 36 });
  if (!base) return null;
  const pieces = [];
  const nombre = 7;
  const formes = [
    () => new THREE.IcosahedronGeometry(0.62, 0),
    () => new THREE.OctahedronGeometry(0.7, 0),
    () => new THREE.DodecahedronGeometry(0.58, 0),
    () => new THREE.TetrahedronGeometry(0.72),
  ];
  for (let i = 0; i < nombre; i += 1) {
    const groupe = new THREE.Group();
    const geo = formes[i % formes.length]();
    const aretes = new THREE.LineSegments(
      new THREE.WireframeGeometry(geo),
      new THREE.LineBasicMaterial({ color: PALETTE.cyan, transparent: true, opacity: 0.7 })
    );
    const facettes = new THREE.Mesh(geo, matiere(PALETTE.cyan, { transparent: true, opacity: 0.14, emissive: PALETTE.cyan, emissiveIntensity: 0.25 }));
    const anneau = creerAnneau(1.05 + (i % 3) * 0.18);
    anneau.rotation.set(Math.PI * 0.3 + i * 0.2, i * 0.4, 0);
    const cube = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), neon(i % 2 ? PALETTE.clair : PALETTE.cyan));
    groupe.add(facettes, aretes, anneau, cube);
    groupe.position.set((i - (nombre - 1) / 2) * 2.05, Math.sin(i * 1.3) * 0.35, 0);
    groupe.userData = { anneau, cube, phase: i * 0.7, base: groupe.position.clone() };
    base.groupe.add(groupe);
    pieces.push(groupe);
  }
  const liens = [];
  for (let i = 0; i < pieces.length - 1; i += 1) {
    const ligne = creerLigne(pieces[i].position, pieces[i + 1].position, PALETTE.cyan, 0.3);
    base.groupe.add(ligne);
    liens.push(ligne);
  }
  let dernierAspect = 0;
  base.definirAnimation(({ dt, temps, pointeur, defilement }) => {
    // La frise occupe la largeur disponible : on écarte les pièces (sans les
    // déformer) quand l'écran est large.
    if (base.camera.aspect !== dernierAspect) {
      dernierAspect = base.camera.aspect;
      const etalement = Math.max(1, dernierAspect * 0.42);
      pieces.forEach((piece) => { piece.position.x = piece.userData.base.x * etalement; });
      liens.forEach((ligne, i) => ligne.geometry.setFromPoints([pieces[i].position, pieces[i + 1].position]));
    }
    pieces.forEach((piece, i) => {
      const d = piece.userData;
      const repulsionX = pointeur.actif ? Math.max(0, 1 - Math.abs(piece.position.x / 7 - pointeur.x * 0.5) * 2) : 0;
      piece.rotation.y += dt * (0.25 + i * 0.03);
      piece.rotation.x = Math.sin(temps * 0.4 + d.phase) * 0.3 + pointeur.y * 0.25 * repulsionX;
      piece.position.y = d.base.y + Math.sin(temps * 0.7 + d.phase + defilement * 5) * 0.22;
      piece.position.z = d.base.z + Math.cos(temps * 0.5 + d.phase) * 0.3 - repulsionX * 0.8;
      d.anneau.rotation.z += dt * 0.35;
      d.cube.rotation.x += dt * 1.2;
      d.cube.rotation.y += dt * 0.9;
      d.cube.position.set(Math.cos(temps * 0.9 + d.phase) * 1.1, Math.sin(temps * 1.2 + d.phase) * 0.5, Math.sin(temps * 0.8) * 0.4);
    });
    base.camera.position.x = pointeur.x * 0.7;
    base.camera.position.y = 2.2 - pointeur.y * 0.4;
    base.camera.lookAt(0, 0, 0);
  });
  return base;
}

/* --------------------------------------------------------------------------
   4. Contact : îlot hexagonal flottant, antenne, avion en papier géométrique
   et cristaux cyan ; lévite et s'incline au survol.
   -------------------------------------------------------------------------- */
export function initContact3D(canvas) {
  const base = creerScene(canvas, { camera: [0, 3.4, 11], cible: [0, 0.8, 0], fov: 36 });
  if (!base) return null;
  const ile = new THREE.Group();
  base.groupe.add(ile);

  const socle = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 1.5, 0.5, 6), matiere(PALETTE.sol));
  const dessous = new THREE.Mesh(new THREE.ConeGeometry(1.5, 1.4, 6), matiere(PALETTE.sombre));
  dessous.position.y = -0.95;
  dessous.rotation.x = Math.PI;
  const anneau = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.03, 4, 36), neon());
  anneau.rotation.x = Math.PI / 2;
  anneau.position.y = 0.28;
  ile.add(socle, dessous, anneau);

  const antenne = new THREE.Group();
  const pied = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 1.1, 5), matiere(PALETTE.acier));
  pied.position.y = 0.55;
  const parabole = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 4, 0, Math.PI * 2, 0, Math.PI / 3), matiere(PALETTE.clair, { side: THREE.DoubleSide }));
  parabole.position.y = 1.2;
  parabole.rotation.x = Math.PI * 0.7;
  antenne.add(pied, parabole);
  antenne.position.set(-1.1, 0.25, 0.2);
  ile.add(antenne);

  // Avion en papier : deux triangles facettés.
  const avion = new THREE.Group();
  const aileG = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.9, 3), matiere(PALETTE.clair));
  aileG.rotation.z = Math.PI / 2;
  aileG.rotation.x = Math.PI / 2;
  avion.add(aileG);
  const aileD = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.62, 3), matiere(PALETTE.cyan));
  aileD.rotation.z = Math.PI / 2;
  aileD.rotation.x = -Math.PI / 2;
  aileD.position.z = 0.12;
  avion.add(aileD);
  avion.position.set(1.2, 1.5, 0.1);
  ile.add(avion);

  const cristaux = [];
  for (let i = 0; i < 3; i += 1) {
    const cristal = creerCristal(0.26 + i * 0.06);
    cristal.position.set(0.6 - i * 0.5, 0.5, 0.5 + (i % 2) * 0.4);
    ile.add(cristal);
    cristaux.push(cristal);
  }

  base.definirAnimation(({ dt, temps, pointeur }) => {
    const survol = pointeur.actif ? 1 : 0;
    ile.position.y = Math.sin(temps * 0.7) * 0.16 + 0.3;
    ile.rotation.y = Math.sin(temps * 0.25) * 0.25 + pointeur.x * 0.35 * survol;
    ile.rotation.x = Math.sin(temps * 0.4) * 0.05 - pointeur.y * 0.22 * survol;
    ile.rotation.z = Math.sin(temps * 0.3) * 0.04;
    ile.scale.setScalar(1 + survol * 0.05);
    antenne.rotation.y = temps * 0.4;
    avion.position.y = 1.5 + Math.sin(temps * 0.9) * 0.14;
    avion.position.x = 1.2 + Math.cos(temps * 0.7) * 0.25;
    avion.rotation.z = Math.sin(temps * 0.8) * 0.25;
    avion.rotation.y = temps * 0.3;
    cristaux.forEach((cristal, i) => {
      cristal.rotation.y += dt * (0.5 + i * 0.2);
      cristal.position.y = 0.5 + Math.sin(temps * 1.1 + i) * 0.08;
    });
    base.camera.position.x = pointeur.x * 0.8;
    base.camera.position.y = 3.4 - pointeur.y * 0.5;
    base.camera.lookAt(0, 0.8, 0);
  });
  return base;
}
