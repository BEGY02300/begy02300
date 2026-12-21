/* ==========================================================================
   Décor 3D procédural - Auguste (BEGY02300)
   --------------------------------------------------------------------------
   Scènes Three.js réutilisables, sans aucune image : motif orbital (dôme
   géodésique, noyau lumineux, anneaux, poussière), navbar, frise séparatrice,
   hero banner, diorama d'atelier et de contact.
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

/* Ligne lumineuse entre deux points. */
export function creerLigne(a, b, couleur = PALETTE.cyan, opacite = 0.5) {
  const geo = new THREE.BufferGeometry().setFromPoints([a, b]);
  return new THREE.Line(geo, new THREE.LineBasicMaterial({ color: couleur, transparent: true, opacity: opacite }));
}

/* --------------------------------------------------------------------------
   Motif orbital signature (référence : sphère géodésique + noyau lumineux +
   anneaux + poussière + éclats). Réutilisé par la navbar, la frise, le hero
   et le pont central de l'atelier. Tout est procédural.
   -------------------------------------------------------------------------- */
export function creerMotifOrbital(rayon = 1, options = {}) {
  const {
    anneaux = 2,
    particules = 120,
    eclats = 4,
    facettes = true,
    riche = true,
  } = options;
  const motif = new THREE.Group();

  // Dôme géodésique filaire (deux niveaux pour les grandes scènes).
  const geoDome = new THREE.IcosahedronGeometry(rayon, riche ? 2 : 1);
  const dome = new THREE.LineSegments(
    new THREE.WireframeGeometry(geoDome),
    new THREE.LineBasicMaterial({ color: 0x8be0f0, transparent: true, opacity: 0.55 })
  );
  motif.add(dome);
  if (facettes) {
    // Voile très léger : juste de quoi lire le volume sans l'alourdir.
    const voile = new THREE.Mesh(
      geoDome,
      new THREE.MeshBasicMaterial({ color: PALETTE.cyan, transparent: true, opacity: 0.035, side: THREE.DoubleSide, depthWrite: false })
    );
    motif.add(voile);
  }

  // Nœuds aux sommets de l'armature (les « rivets » des références).
  const sommets = [];
  {
    const attr = geoDome.attributes.position;
    const vus = new Set();
    for (let i = 0; i < attr.count; i += 1) {
      const cle = attr.getX(i).toFixed(2) + ":" + attr.getY(i).toFixed(2) + ":" + attr.getZ(i).toFixed(2);
      if (vus.has(cle)) continue;
      vus.add(cle);
      sommets.push(new THREE.Vector3(attr.getX(i), attr.getY(i), attr.getZ(i)));
    }
  }
  const noeudsDome = new THREE.Points(
    new THREE.BufferGeometry().setFromPoints(sommets),
    new THREE.PointsMaterial({ color: 0xe8f6fb, size: rayon * 0.055, transparent: true, opacity: 0.85, depthWrite: false })
  );
  motif.add(noeudsDome);

  // LED colorées posées sur quelques sommets (vert, ambre, rouge, cyan).
  const leds = [];
  const couleursLeds = [0x67e8f9, 0x34d399, 0xfbbf24, 0xf87171];
  const nombreLeds = riche ? Math.min(sommets.length, 6) : 0;
  for (let i = 0; i < nombreLeds; i += 1) {
    const led = new THREE.Mesh(
      new THREE.OctahedronGeometry(rayon * 0.038, 0),
      new THREE.MeshBasicMaterial({ color: couleursLeds[i % couleursLeds.length] })
    );
    led.position.copy(sommets[(i * 5 + 2) % sommets.length]).multiplyScalar(1.02);
    motif.add(led);
    leds.push(led);
  }

  // Noyau lumineux + motifs sombres (continents stylisés).
  const noyau = new THREE.Mesh(
    new THREE.IcosahedronGeometry(rayon * 0.6, 2),
    new THREE.MeshStandardMaterial({ color: 0x042f4a, emissive: 0x0a6f8f, emissiveIntensity: 1.1, roughness: 0.42, metalness: 0.1 })
  );
  const motifs = new THREE.LineSegments(
    new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(rayon * 0.625, 2)),
    new THREE.LineBasicMaterial({ color: 0x02141c, transparent: true, opacity: 0.9 })
  );
  const halo = new THREE.Mesh(
    new THREE.IcosahedronGeometry(rayon * 0.72, 2),
    new THREE.MeshBasicMaterial({ color: PALETTE.cyan, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  // Aura empilée : deux coquilles additives donnent un halo lumineux sans shader.
  const aura = new THREE.Mesh(
    new THREE.IcosahedronGeometry(rayon * 0.82, 2),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  const auraExterne = new THREE.Mesh(
    new THREE.IcosahedronGeometry(rayon * 0.95, 1),
    new THREE.MeshBasicMaterial({ color: 0x0891b2, transparent: true, opacity: 0.035, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  motif.add(noyau, motifs, halo, aura, auraExterne);

  // Gyroscope interne du noyau : deux anneaux fins qui tournent en sens inverse.
  const gyro = [];
  for (let i = 0; i < 2; i += 1) {
    const g = new THREE.Mesh(
      new THREE.TorusGeometry(rayon * (0.66 + i * 0.05), rayon * 0.008, 3, 72),
      new THREE.MeshBasicMaterial({ color: 0xbdf3ff, transparent: true, opacity: 0.55 })
    );
    g.rotation.set(Math.PI * (0.2 + i * 0.35), i * 0.8, 0);
    motif.add(g);
    gyro.push(g);
  }

  // Anneaux : un trait fin lumineux + un ruban translucide gradué.
  const listeAnneaux = [];
  const listeRubans = [];
  for (let i = 0; i < anneaux; i += 1) {
    const r = rayon * (1.5 + i * 0.42);
    const groupeAnneau = new THREE.Group();
    const anneau = new THREE.Mesh(
      new THREE.TorusGeometry(r, rayon * 0.01 + 0.003, 3, 140),
      new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.5 })
    );
    groupeAnneau.add(anneau);
    if (riche) {
      const ruban = new THREE.Mesh(
        new THREE.TorusGeometry(r, rayon * 0.05, 3, 140),
        new THREE.MeshBasicMaterial({ color: 0x7dd3e8, transparent: true, opacity: 0.07, depthWrite: false })
      );
      groupeAnneau.add(ruban);
      listeRubans.push(ruban);
      // Graduations du cadran : petits traits radiaux le long du ruban.
      const ticks = 56;
      const positions = new Float32Array(ticks * 6);
      for (let t = 0; t < ticks; t += 1) {
        const a = (t / ticks) * Math.PI * 2;
        const long = t % 5 === 0 ? rayon * 0.08 : rayon * 0.045;
        positions[t * 6] = Math.cos(a) * r;
        positions[t * 6 + 1] = Math.sin(a) * r;
        positions[t * 6 + 3] = Math.cos(a) * (r + long);
        positions[t * 6 + 4] = Math.sin(a) * (r + long);
      }
      const geoTicks = new THREE.BufferGeometry();
      geoTicks.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      groupeAnneau.add(new THREE.LineSegments(
        geoTicks,
        new THREE.LineBasicMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0.3 })
      ));
    }
    groupeAnneau.scale.y = 0.5 + (i % 2) * 0.12;
    groupeAnneau.rotation.set(0.5 + i * 0.3, 0.25 + i * 0.2, i * 0.4);
    groupeAnneau.userData.baseRotation = groupeAnneau.rotation.clone();
    motif.add(groupeAnneau);
    listeAnneaux.push(groupeAnneau);
  }

  // Poussière de particules autour du motif.
  const positions = new Float32Array(particules * 3);
  for (let i = 0; i < particules; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const b = Math.acos(2 * Math.random() - 1);
    const r = rayon * (1.15 + Math.random() * 1.5);
    positions[i * 3] = Math.sin(b) * Math.cos(a) * r;
    positions[i * 3 + 1] = Math.cos(b) * r * 0.75;
    positions[i * 3 + 2] = Math.sin(b) * Math.sin(a) * r;
  }
  const geoPoussiere = new THREE.BufferGeometry();
  geoPoussiere.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const poussiere = new THREE.Points(geoPoussiere, new THREE.PointsMaterial({
    color: 0x9eeaf5, size: rayon * 0.028, transparent: true, opacity: 0.75, depthWrite: false,
  }));
  motif.add(poussiere);

  // Éclats flottants (polyèdres wireframe clairs + un fin disque).
  const listeEclats = [];
  for (let i = 0; i < eclats; i += 1) {
    const geo = i % 3 === 0
      ? new THREE.OctahedronGeometry(rayon * 0.075, 0)
      : i % 3 === 1
        ? new THREE.TetrahedronGeometry(rayon * 0.08)
        : new THREE.TorusGeometry(rayon * 0.06, rayon * 0.012, 3, 10);
    const eclat = new THREE.LineSegments(
      new THREE.WireframeGeometry(geo),
      new THREE.LineBasicMaterial({ color: 0xcfe9f2, transparent: true, opacity: 0.7 })
    );
    const angle = (i / Math.max(1, eclats)) * Math.PI * 2 + i;
    eclat.position.set(Math.cos(angle) * rayon * 1.9, Math.sin(angle * 1.4) * rayon * 0.9, Math.sin(angle) * rayon * 1.1);
    eclat.rotation.set(angle, angle * 0.7, 0);
    motif.add(eclat);
    listeEclats.push(eclat);
  }

  // Animation intégrée : lente, et accélérable par la scène hôte.
  motif.userData = { dome, noyau, motifs, halo, poussiere, noeudsDome, leds, gyro, anneaux: listeAnneaux, rubans: listeRubans, eclats: listeEclats, phase: Math.random() * 6, vitesse: 1 };

  // Palette adaptée au thème : en clair, les filaments blancs disparaîtraient
  // sur fond clair, on les remplace par des bleus profonds.
  const themeClair = () => document.documentElement.getAttribute("data-theme") === "light";
  motif.userData.appliquerTheme = () => {
    const clair = themeClair();
    dome.material.color.set(clair ? 0x0e7490 : 0x8be0f0);
    dome.material.opacity = clair ? 0.65 : 0.5;
    listeAnneaux.forEach((groupeAnneau) => {
      groupeAnneau.traverse((objet) => {
        if (objet.material?.color) objet.material.color.set(clair ? 0x0891b2 : 0x67e8f9);
      });
    });
    gyro.forEach((g) => g.material.color.set(clair ? 0x0e7490 : 0xbdf3ff));
    noeudsDome.material.color.set(clair ? 0x0e7490 : 0xe8f6fb);
    poussiere.material.color.set(clair ? 0x0369a1 : 0x9eeaf5);
    noyau.material.color.set(clair ? 0x0369a1 : 0x042f4a);
    noyau.material.emissive.set(clair ? 0x0e7490 : 0x0a6f8f);
    listeEclats.forEach((eclat) => eclat.material.color.set(clair ? 0x0e7490 : 0xcfe9f2));
  };
  motif.userData.appliquerTheme();
  window.addEventListener("begy:look", () => motif.userData.appliquerTheme());

  motif.userData.animer = (dt, temps, boost = 0) => {
    const v = (1 + boost) * motif.userData.vitesse;
    dome.rotation.y += dt * 0.12 * v;
    dome.rotation.x = Math.sin(temps * 0.2 + motif.userData.phase) * 0.08;
    noeudsDome.rotation.copy(dome.rotation);
    noyau.rotation.y -= dt * 0.2 * v;
    noyau.rotation.x += dt * 0.06 * v;
    motifs.rotation.copy(noyau.rotation);
    halo.rotation.copy(noyau.rotation);
    aura.rotation.copy(noyau.rotation);
    auraExterne.rotation.copy(noyau.rotation);
    halo.scale.setScalar(1 + Math.sin(temps * 1.1 + motif.userData.phase) * 0.04);
    leds.forEach((led, i) => {
      led.rotation.x += dt * (0.6 + i * 0.1);
      led.rotation.y += dt * (0.4 + i * 0.1);
    });
    gyro.forEach((g, i) => {
      g.rotation.z += dt * (i ? -0.5 : 0.7) * v;
    });
    listeAnneaux.forEach((groupeAnneau, i) => {
      // Rotation dans le plan de l'anneau + légère précession : jamais vu de
      // profil (une ellipse parfaitement de face resterait une ligne).
      const r = groupeAnneau.userData.baseRotation;
      groupeAnneau.rotation.z += dt * (0.1 + i * 0.06) * v;
      groupeAnneau.rotation.x = r.x + Math.sin(temps * 0.3 + i) * 0.08;
      groupeAnneau.rotation.y = r.y + Math.cos(temps * 0.25 + i) * 0.08;
    });
    poussiere.rotation.y -= dt * 0.04 * v;
    listeEclats.forEach((eclat, i) => {
      eclat.rotation.x += dt * (0.3 + i * 0.1);
      eclat.rotation.y += dt * (0.2 + i * 0.08);
      eclat.position.y += Math.sin(temps * 0.7 + i * 2) * dt * 0.06;
    });
  };

  return motif;
}

/* --------------------------------------------------------------------------
   1. Cristal de la navbar : motif orbital compact, rotation douce,
   réaction au survol.
   -------------------------------------------------------------------------- */
export function initNavCristal(canvas) {
  const base = creerScene(canvas, { camera: [0, 0, 6.4], cible: [0, 0, 0], fov: 40 });
  if (!base) return null;
  // Compact pour 34 px : le dôme de détail 2 serait une boule illisible ici.
  const motif = creerMotifOrbital(1.25, { anneaux: 2, particules: 110, eclats: 3, riche: false });
  base.groupe.add(motif);
  base.definirAnimation(({ dt, temps, pointeur }) => {
    const survol = pointeur.actif ? 1 : 0;
    motif.userData.animer(dt, temps, survol * 1.2);
    motif.rotation.y = pointeur.x * 0.35;
    motif.rotation.x = -pointeur.y * 0.25;
    motif.scale.setScalar(1 + survol * 0.08);
    base.camera.position.x = pointeur.x * 0.4;
    base.camera.position.y = -pointeur.y * 0.3;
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
    noeuds.push({ base: new THREE.Vector3(x, Math.sin(i * 1.7) * 0.22, Math.cos(i * 0.9) * 0.3), mesh: null });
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
      const y = noeud.base.y + Math.sin(temps * 0.8 + i * 0.6 + defilement * 6) * 0.12;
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
   3. Frise séparatrice : deux motifs orbitaux (gauche et droite) et de la
   poussière au centre. Aucune ligne horizontale : la frise est faite de
   volumes animés, réactifs au pointeur et au défilement.
   -------------------------------------------------------------------------- */
export function initFrise(canvas) {
  const base = creerScene(canvas, { camera: [0, 1.6, 14], cible: [0, 0, 0], fov: 36 });
  if (!base) return null;

  const motifs = [];
  for (let i = 0; i < 2; i += 1) {
    const motif = creerMotifOrbital(1.9, { anneaux: 2, particules: 90, eclats: 4 });
    motif.userData.vitesse = 0.8 + i * 0.3;
    motif.position.set(i === 0 ? -5.5 : 5.5, 0, 0);
    base.groupe.add(motif);
    motifs.push(motif);
  }

  // Poussière centrale : un ruban de particules qui relie les deux motifs.
  const nombre = 160;
  const positions = new Float32Array(nombre * 3);
  for (let i = 0; i < nombre; i += 1) {
    positions[i * 3] = (Math.random() - 0.5) * 12;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 2.2;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 2.5;
  }
  const geoRuban = new THREE.BufferGeometry();
  geoRuban.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const ruban = new THREE.Points(geoRuban, new THREE.PointsMaterial({
    color: 0x9eeaf5, size: 0.04, transparent: true, opacity: 0.6, depthWrite: false,
  }));
  base.groupe.add(ruban);

  let dernierAspect = 0;
  base.definirAnimation(({ dt, temps, pointeur, defilement }) => {
    if (base.camera.aspect !== dernierAspect) {
      dernierAspect = base.camera.aspect;
      // Les deux motifs se placent en éventail selon la largeur disponible,
      // sans jamais se chevaucher sur écran étroit.
      const ecart = Math.max(3.2, Math.min(16, dernierAspect * 2.4));
      const echelle = Math.max(0.5, Math.min(1, dernierAspect / 7));
      motifs.forEach((motif, i) => {
        motif.position.x = (i === 0 ? -ecart : ecart);
        motif.scale.setScalar(echelle);
      });
      ruban.scale.x = Math.max(1, ecart / 5.5);
    }
    const boost = pointeur.actif ? 1.4 : 0;
    motifs.forEach((motif, i) => {
      motif.userData.animer(dt, temps, boost + defilement * 0.8);
      const cote = i === 0 ? -1 : 1;
      motif.rotation.y = cote * Math.sin(temps * 0.2 + i) * 0.18 + pointeur.x * 0.3 * cote;
      motif.rotation.x = Math.sin(temps * 0.28 + i * 2) * 0.1 - pointeur.y * 0.18;
      motif.position.y = Math.sin(temps * 0.5 + i * 1.6) * 0.18;
    });
    ruban.rotation.y = temps * 0.06;
    base.camera.position.x = pointeur.x * 0.9;
    base.camera.position.y = 1.6 - pointeur.y * 0.5;
    base.camera.lookAt(0, 0, 0);
  });
  return base;
}

/* --------------------------------------------------------------------------
   4. Hero Banner : grand motif orbital, sol en perspective et éclats en
   orbite. Le cœur de la scène est à droite, la colonne de texte reste nette.
   -------------------------------------------------------------------------- */
export function initHero3D(canvas) {
  const base = creerScene(canvas, { camera: [1.5, 1.2, 16], cible: [3.2, 0.4, 0], fov: 38 });
  if (!base) return null;

  const motif = creerMotifOrbital(3.1, { anneaux: 3, particules: 420, eclats: 3 });
  motif.position.set(3.4, 0.6, 0);
  base.groupe.add(motif);

  // Sol technique en perspective (grille fine qui s'éloigne).
  const sol = new THREE.GridHelper(70, 46, 0x155e6e, 0x0b2d38);
  sol.position.set(0, -4.2, -2);
  sol.material.transparent = true;
  sol.material.opacity = 0.35;
  base.groupe.add(sol);

  // Éclats lointains en orbite lente.
  const orbites = [];
  for (let i = 0; i < 5; i += 1) {
    const geo = i % 2 ? new THREE.OctahedronGeometry(0.16, 0) : new THREE.BoxGeometry(0.22, 0.22, 0.22);
    const eclat = new THREE.LineSegments(new THREE.WireframeGeometry(geo), new THREE.LineBasicMaterial({ color: 0x9eeaf5, transparent: true, opacity: 0.55 }));
    eclat.userData = { angle: (i / 5) * Math.PI * 2, rayon: 5.6 + (i % 3) * 1.2, vitesse: 0.05 + i * 0.012, hauteur: (i % 2 ? 1 : -1) * (0.6 + i * 0.25) };
    base.groupe.add(eclat);
    orbites.push(eclat);
  }

  base.definirAnimation(({ dt, temps, pointeur, defilement }) => {
    // Sur écran étroit, la scène reste une bande discrète au-dessus du titre
    // au lieu de l'écraser : motif plus petit, remonté et recentré.
    const compact = base.camera.aspect < 1.3;
    motif.userData.animer(dt, temps, 0.4 + defilement * 0.8);
    motif.scale.setScalar(compact ? 0.62 : 1);
    motif.position.set(
      compact ? 1.5 : 3.4,
      (compact ? 1.5 : 0.6) + Math.sin(temps * 0.4) * 0.15,
      0
    );
    motif.rotation.y = pointeur.x * 0.22;
    motif.rotation.x = -pointeur.y * 0.16;
    orbites.forEach((eclat) => {
      const d = eclat.userData;
      d.angle += dt * d.vitesse;
      eclat.position.set(3.4 + Math.cos(d.angle) * d.rayon, d.hauteur + Math.sin(temps * 0.6 + d.angle) * 0.3, Math.sin(d.angle) * d.rayon * 0.55);
      eclat.rotation.x += dt * 0.4;
      eclat.rotation.y += dt * 0.3;
    });
    base.camera.position.x = 1.5 + pointeur.x * 1.4;
    base.camera.position.y = 1.2 - pointeur.y * 0.9;
    base.camera.lookAt(compact ? 1.5 : 3.2, compact ? 1.1 : 0.4, 0);
  });
  return base;
}

/* --------------------------------------------------------------------------
   5. Atelier : deux îlots techniques volumineux reliés par un pont orbital.
   Chaque îlot a une épaisseur rocheuse, des machines animées (éolienne,
   bras robotique, drone, convoyeur) et une grille de sol pour la profondeur.
   -------------------------------------------------------------------------- */
export function initAtelier3D(canvas) {
  const base = creerScene(canvas, { camera: [0, 6.5, 22], cible: [0, 0.5, 0], fov: 36 });
  if (!base) return null;

  const animables = { pales: null, drone: null, cube: null, rover: null, bras: null, cristaux: [], cubesConvoyeur: [] };

  // Sol en perspective : donne l'assise et la profondeur du diorama.
  const sol = new THREE.GridHelper(90, 52, 0x155e6e, 0x0b2d38);
  sol.position.y = -2.6;
  sol.material.transparent = true;
  sol.material.opacity = 0.22;
  base.groupe.add(sol);
  // Remonte le diorama : ses pointes et le bas du motif ne touchent plus la
  // ligne du pied de page.
  base.groupe.position.y = 0.45;

  /* Fabrique d'îlot hexagonal épais : socle + pointe rocheuse + anneau. */
  function creerIlot(rayon = 3.2) {
    const ilot = new THREE.Group();
    const socle = new THREE.Mesh(new THREE.CylinderGeometry(rayon, rayon * 0.86, 0.55, 6), matiere(PALETTE.sol));
    const bord = new THREE.Mesh(new THREE.CylinderGeometry(rayon * 1.005, rayon * 1.005, 0.09, 6), neon(0x1a4a5c, 0.45));
    bord.position.y = 0.31;
    const pointe = new THREE.Mesh(new THREE.ConeGeometry(rayon * 0.86, 2.2, 6), matiere(0x0d1f2e));
    pointe.position.y = -1.32;
    pointe.rotation.x = Math.PI;
    const anneau = new THREE.Mesh(new THREE.TorusGeometry(rayon * 1.12, 0.025, 3, 48), neon(PALETTE.cyan, 0.7));
    anneau.rotation.x = Math.PI / 2;
    anneau.position.y = 0.42;
    ilot.add(socle, bord, pointe, anneau);
    return ilot;
  }

  /* ------------------------------- ÎLOT GAUCHE ------------------------------ */
  const gauche = creerIlot(3.1);
  gauche.position.set(-8, 0, 0);

  // Tour de bureaux avec fenêtres lumineuses.
  const tour = new THREE.Group();
  const tourCorps = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.1, 0.9), matiere(PALETTE.acier));
  tourCorps.position.y = 1.05;
  const tourToit = new THREE.Mesh(new THREE.ConeGeometry(0.78, 0.45, 4), matiere(PALETTE.clair));
  tourToit.position.y = 2.3;
  tourToit.rotation.y = Math.PI / 4;
  tour.add(tourCorps, tourToit);
  const fenetres = [];
  for (let i = 0; i < 3; i += 1) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.02), neon(PALETTE.cyan, 1.2));
    f.position.set(0, 0.6 + i * 0.5, 0.46);
    tour.add(f);
    fenetres.push(f);
  }
  tour.position.set(-1.2, 0.45, -0.9);
  gauche.add(tour);

  // Antenne parabolique orientable.
  const antenne = new THREE.Group();
  const pied = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, 1.2, 5), matiere(PALETTE.acier));
  pied.position.y = 0.6;
  const parabole = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 4, 0, Math.PI * 2, 0, Math.PI / 3), matiere(PALETTE.clair, { side: THREE.DoubleSide }));
  parabole.position.y = 1.28;
  parabole.rotation.x = Math.PI * 0.7;
  const tige = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 4), neon());
  tige.position.set(0, 1.26, 0.32);
  tige.rotation.x = Math.PI * 0.32;
  antenne.add(pied, parabole, tige);
  antenne.position.set(-2.1, 0.45, 0.8);
  gauche.add(antenne);
  animables.antenne = antenne;

  // Baie serveur.
  const serveur = new THREE.Group();
  const baie = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.15, 0.5), matiere(PALETTE.sombre));
  baie.position.y = 0.58;
  serveur.add(baie);
  for (let i = 0; i < 4; i += 1) {
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.02), neon(i % 2 ? PALETTE.cyan : PALETTE.clair, 1.1));
    led.position.set(0, 0.3 + i * 0.2, 0.26);
    serveur.add(led);
  }
  serveur.position.set(0.4, 0.45, 0.9);
  gauche.add(serveur);

  // Bras robotique articulé.
  const bras = new THREE.Group();
  const baseBras = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.25, 6), matiere(PALETTE.acier));
  const segment1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 0.12), matiere(PALETTE.clair));
  segment1.position.y = 0.55;
  const pivot = new THREE.Group();
  pivot.position.y = 1;
  const segment2 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.7, 0.1), matiere(PALETTE.acier));
  segment2.position.y = 0.32;
  segment2.rotation.z = 0.6;
  const pince = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), neon(PALETTE.cyan));
  pince.position.set(0.3, 0.6, 0);
  pivot.add(segment2, pince);
  bras.add(baseBras, segment1, pivot);
  bras.position.set(1.6, 0.45, -1.2);
  gauche.add(bras);
  animables.bras = bras;

  // Cristaux lumineux.
  for (let i = 0; i < 2; i += 1) {
    const cristal = creerCristal(0.34);
    cristal.position.set(-1.9 + i * 1.2, 0.75, 1.7);
    gauche.add(cristal);
    animables.cristaux.push(cristal);
  }

  // Drone en orbite au-dessus de l'îlot.
  const drone = new THREE.Group();
  const corpsDrone = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0), matiere(PALETTE.clair));
  drone.add(corpsDrone);
  for (const [dx, dz] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) {
    const helice = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.012, 3, 12), neon(PALETTE.cyan, 0.8));
    helice.position.set(dx, 0.06, dz);
    helice.rotation.x = Math.PI / 2;
    drone.add(helice);
  }
  drone.position.set(1.2, 3, 1);
  gauche.add(drone);
  animables.drone = drone;

  base.groupe.add(gauche);

  /* ------------------------------- ÎLOT DROIT ------------------------------- */
  const droite = creerIlot(3.1);
  droite.position.set(8, 0, 0);

  // Éolienne : mât + pales qui tournent.
  const eolienne = new THREE.Group();
  const mat = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.13, 2.6, 6), matiere(PALETTE.acier));
  mat.position.y = 1.3;
  const rotor = new THREE.Group();
  rotor.position.y = 2.55;
  const moyeu = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 0), neon(PALETTE.clair, 0.8));
  rotor.add(moyeu);
  for (let i = 0; i < 3; i += 1) {
    const pale = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.15, 0.03), matiere(PALETTE.clair));
    pale.position.y = 0.62;
    const pivotPale = new THREE.Group();
    pivotPale.rotation.z = (i / 3) * Math.PI * 2;
    pivotPale.add(pale);
    rotor.add(pivotPale);
  }
  eolienne.add(mat, rotor);
  eolienne.position.set(-1.4, 0.45, -1);
  droite.add(eolienne);
  animables.pales = rotor;

  // Panneaux solaires inclinés.
  const panneau = new THREE.Group();
  const piedPanneau = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.07, 0.55, 4), matiere(PALETTE.acier));
  piedPanneau.position.y = 0.28;
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 0.7), matiere(0x123a52, { metalness: 0.5 }));
  plaque.position.y = 0.62;
  plaque.rotation.x = -0.5;
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.02, 0.6), neon(0x2f7fa8, 0.7));
  grille.position.y = 0.65;
  grille.rotation.x = -0.5;
  panneau.add(piedPanneau, plaque, grille);
  panneau.position.set(1.3, 0.45, -0.6);
  droite.add(panneau);

  // Convoyeur : socle + cubes qui défilent.
  const convoyeur = new THREE.Group();
  const rail = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.4), matiere(PALETTE.sombre));
  rail.position.y = 0.5;
  convoyeur.add(rail);
  for (let i = 0; i < 3; i += 1) {
    const cube = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), neon(i % 2 ? PALETTE.clair : PALETTE.cyan));
    cube.position.set(-0.8 + i * 0.8, 0.68, 0);
    convoyeur.add(cube);
    animables.cubesConvoyeur.push({ mesh: cube, offset: i * 0.8 });
  }
  convoyeur.position.set(0.2, 0.45, 1.4);
  droite.add(convoyeur);

  // Petit rover sur piste circulaire.
  const rover = new THREE.Group();
  const corpsRover = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.18, 0.28), matiere(PALETTE.clair));
  corpsRover.position.y = 0.12;
  rover.add(corpsRover);
  for (const [dx, dz] of [[-0.14, -0.15], [0.14, -0.15], [-0.14, 0.15], [0.14, 0.15]]) {
    const roue = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 8), matiere(PALETTE.sombre));
    roue.position.set(dx, 0.06, dz);
    roue.rotation.z = Math.PI / 2;
    rover.add(roue);
  }
  droite.add(rover);
  animables.rover = rover;

  // Cristal central de l'îlot droit.
  const cristalDroit = creerCristal(0.4);
  cristalDroit.position.set(-0.6, 0.85, 1.6);
  droite.add(cristalDroit);
  animables.cristaux.push(cristalDroit);

  base.groupe.add(droite);

  /* ------------------------- PONT ORBITAL CENTRAL -------------------------- */
  const pont = new THREE.Group();
  const motif = creerMotifOrbital(3, { anneaux: 3, particules: 300, eclats: 5 });
  motif.position.y = 1.8;
  pont.add(motif);

  // Arcs de particules reliant les deux îlots au pont.
  const arcs = [];
  for (const cote of [-1, 1]) {
    const nombre = 60;
    const positions = new Float32Array(nombre * 3);
    for (let i = 0; i < nombre; i += 1) {
      const t = i / (nombre - 1);
      positions[i * 3] = cote * (2.6 + t * 3.4);
      positions[i * 3 + 1] = 0.9 + Math.sin(t * Math.PI) * 0.9 + (Math.random() - 0.5) * 0.3;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 0.5;
    }
    const geoArc = new THREE.BufferGeometry();
    geoArc.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const arc = new THREE.Points(geoArc, new THREE.PointsMaterial({
      color: 0x9eeaf5, size: 0.06, transparent: true, opacity: 0.6, depthWrite: false,
    }));
    pont.add(arc);
    arcs.push(arc);
  }
  base.groupe.add(pont);

  let dernierAspect = 0;
  base.definirAnimation(({ dt, temps, pointeur, defilement }) => {
    if (base.camera.aspect !== dernierAspect) {
      dernierAspect = base.camera.aspect;
      // Écarte les îlots sur écran large, les rapproche sur écran étroit.
      const ecart = Math.max(5.4, Math.min(10, dernierAspect * 1.55));
      gauche.position.x = -ecart;
      droite.position.x = ecart;
      const echellePont = Math.max(0.6, Math.min(1, ecart / 8));
      pont.scale.setScalar(echellePont);
    }
    const boost = 0.6 + defilement * 0.8 + (pointeur.actif ? 0.6 : 0);
    motif.userData.animer(dt, temps, boost);
    // Les îlots lévitent en décalage.
    gauche.position.y = Math.sin(temps * 0.5) * 0.15 + 0.2;
    gauche.rotation.y = Math.sin(temps * 0.2) * 0.06;
    droite.position.y = Math.cos(temps * 0.5) * 0.15 + 0.2;
    droite.rotation.y = -Math.sin(temps * 0.2) * 0.06;
    // Machines : pales, drone, bras, convoyeur, rover.
    if (animables.pales) animables.pales.rotation.z += dt * 1.6;
    if (animables.drone) {
      animables.drone.position.set(1.2 + Math.cos(temps * 0.8) * 1.6, 3 + Math.sin(temps * 1.4) * 0.35, 1 + Math.sin(temps * 0.8) * 1.4);
      animables.drone.rotation.y = temps * 0.8;
    }
    if (animables.bras) {
      animables.bras.children[2].rotation.y = Math.sin(temps * 0.9) * 0.7;
      animables.bras.children[2].rotation.z = Math.sin(temps * 1.3) * 0.3;
    }
    if (animables.antenne) animables.antenne.rotation.y = temps * 0.5;
    animables.cubesConvoyeur.forEach(({ mesh, offset }) => {
      mesh.position.x = ((offset + temps * 0.5) % 2.4) - 1.2;
      mesh.rotation.x += dt * 1.4;
      mesh.rotation.y += dt * 1.1;
    });
    if (animables.rover) {
      const angle = temps * 0.35;
      animables.rover.position.set(Math.cos(angle) * 2.1, 0.45, Math.sin(angle) * 2.1);
      animables.rover.rotation.y = -angle + Math.PI / 2;
    }
    animables.cristaux.forEach((cristal, i) => {
      cristal.rotation.y += dt * (0.5 + i * 0.2);
      cristal.position.y = cristal.userData.y0 ?? (cristal.userData.y0 = cristal.position.y);
      cristal.position.y = cristal.userData.y0 + Math.sin(temps * 1.1 + i) * 0.08;
    });
    pont.rotation.y = pointeur.x * 0.15;
    pont.rotation.x = -pointeur.y * 0.1;
    base.camera.position.x = pointeur.x * 2.6;
    base.camera.position.y = 6.5 - pointeur.y * 2.4;
    base.camera.lookAt(0, 0.5, 0);
  });
  return base;
}

/* --------------------------------------------------------------------------
   6. Contact : motif orbital géodésique (dôme filaire, noyau lumineux,
   anneaux, poussière, éclats) posé sur un sol en perspective. Lévite et
   s'incline au survol ; respecte la réduction de mouvement.
   -------------------------------------------------------------------------- */
export function initContact3D(canvas) {
  const base = creerScene(canvas, { camera: [0, 2.4, 11.5], cible: [0, 0.4, 0], fov: 38 });
  if (!base) return null;

  const motif = creerMotifOrbital(2.25, { anneaux: 3, particules: 240, eclats: 6 });
  motif.position.y = 0.5;
  base.groupe.add(motif);

  // Sol technique en perspective : ancre le motif sans l'enfermer.
  const sol = new THREE.GridHelper(64, 42, 0x155e6e, 0x0b2d38);
  sol.position.set(0, -2.6, -1);
  sol.material.transparent = true;
  sol.material.opacity = 0.3;
  base.groupe.add(sol);

  base.definirAnimation(({ dt, temps, pointeur, defilement }) => {
    motif.userData.animer(dt, temps, 0.5 + defilement * 0.8 + (pointeur.actif ? 0.7 : 0));
    motif.rotation.y = Math.sin(temps * 0.15) * 0.12 + pointeur.x * 0.3;
    motif.rotation.x = -pointeur.y * 0.2;
    motif.position.y = 0.5 + Math.sin(temps * 0.5) * 0.12;
    base.camera.position.x = pointeur.x * 0.8;
    base.camera.position.y = 2.4 - pointeur.y * 0.5;
    base.camera.lookAt(0, 0.4, 0);
  });
  return base;
}
