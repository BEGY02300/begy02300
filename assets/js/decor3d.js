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
   2. Frise séparatrice : deux motifs orbitaux (gauche et droite) et de la
   poussière au centre. Aucune ligne horizontale : la frise est faite de
   volumes animés, réactifs au pointeur et au défilement.
   -------------------------------------------------------------------------- */
export function initFrise(canvas) {
  const base = creerScene(canvas, { camera: [0, 2.6, 11], cible: [0, 0, 0], fov: 40 });
  if (!base) return null;

  // Sol discret : donne une profondeur au plan de la frise.
  const sol = new THREE.GridHelper(44, 32, 0x155e6e, 0x0b2d38);
  sol.position.y = -3.2;
  sol.material.transparent = true;
  sol.material.opacity = 0.18;
  base.groupe.add(sol);

  const motifs = [];
  for (let i = 0; i < 2; i += 1) {
    const motif = creerMotifOrbital(1.9, { anneaux: 2, particules: 90, eclats: 4 });
    motif.userData.vitesse = 0.8 + i * 0.3;
    // Profondeurs différentes : la perspective fait le relief.
    motif.position.set(i === 0 ? -5.5 : 5.5, 0, i === 0 ? -1.8 : 1.2);
    base.groupe.add(motif);
    motifs.push(motif);
  }

  // Poussière centrale : un ruban de particules qui relie les deux motifs.
  const nombre = 220;
  const positions = new Float32Array(nombre * 3);
  for (let i = 0; i < nombre; i += 1) {
    positions[i * 3] = (Math.random() - 0.5) * 14;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 3;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 4;
  }
  const geoRuban = new THREE.BufferGeometry();
  geoRuban.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const ruban = new THREE.Points(geoRuban, new THREE.PointsMaterial({
    color: 0x9eeaf5, size: 0.05, transparent: true, opacity: 0.6, depthWrite: false,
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
      // Rotation continue : les anneaux changent d'orientation en permanence,
      // la frise ne se fige jamais dans une vue de face.
      const sens = i === 0 ? 1 : -1;
      motif.rotation.y = sens * temps * 0.22 + pointeur.x * 0.45 * sens;
      motif.rotation.x = -0.32 + Math.sin(temps * 0.4 + i) * 0.12 - pointeur.y * 0.25;
      motif.position.y = Math.sin(temps * 0.5 + i * 1.6) * 0.22 + pointeur.y * 0.3;
      motif.position.z = (i === 0 ? -1.8 : 1.2) + Math.sin(temps * 0.3 + i * 2) * 0.4;
    });
    ruban.rotation.y = temps * 0.06;
    base.camera.position.x = pointeur.x * 1.2;
    base.camera.position.y = 2.6 - pointeur.y * 0.6;
    base.camera.lookAt(0, 0, 0);
  });
  return base;
}

/* --------------------------------------------------------------------------
   3. Hero Banner : grand motif orbital, sol en perspective et éclats en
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
    // Sur écran étroit (ou bande mobile), la scène reste discrète au-dessus du
    // titre au lieu de l'écraser : motif plus petit, remonté et décalé à droite.
    const compact = window.innerWidth < 1200 || base.camera.aspect < 1.3;
    motif.userData.animer(dt, temps, 0.4 + defilement * 0.8);
    motif.scale.setScalar(compact ? 0.62 : 1);
    motif.position.set(
      compact ? 2.7 : 3.4,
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
    base.camera.lookAt(compact ? 2.7 : 3.2, compact ? 1.1 : 0.4, 0);
  });
  return base;
}

/* --------------------------------------------------------------------------
   4. Contact : motif orbital géodésique (dôme filaire, noyau lumineux,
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
