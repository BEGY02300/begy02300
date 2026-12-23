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

/* --------------------------------------------------------------------------
   Teinte des scènes selon l'accent du site
   Les scènes sont dessinées dans la famille cyan d'origine ; quand l'accent
   change (admin, saison), on décale la teinte de chaque couleur en gardant sa
   saturation et sa luminosité. Les couleurs d'origine sont mémorisées pour
   pouvoir revenir en arrière sans dérive.
   -------------------------------------------------------------------------- */
const TEINTE_REFERENCE = new THREE.Color(0x22d3ee);
const teintesOrigine = new Map();
const teintesCalculees = new Map();
let decalageTeinte = 0;
let saturationAccent = 1;

function lireAccent() {
  const styles = getComputedStyle(document.documentElement);
  return styles.getPropertyValue("--accent-raw").trim() || styles.getPropertyValue("--accent").trim() || "#22d3ee";
}

/* Recalcule le décalage de teinte depuis l'accent courant et vide le cache.
   Seul un événement (fête) colore les scènes ; sans événement elles restent
   neutres, dans leurs couleurs d'origine. */
function majDecalageTeinte() {
  const fete = document.documentElement.getAttribute("data-fete");
  const accent = new THREE.Color(fete ? lireAccent() : "#22d3ee");
  const a = {};
  const r = {};
  accent.getHSL(a);
  TEINTE_REFERENCE.getHSL(r);
  decalageTeinte = a.h - r.h;
  saturationAccent = a.s;
  teintesCalculees.clear();
  return decalageTeinte;
}

/* Couleur `hex` d'origine, décalée vers l'accent courant (mise en cache).
   Un accent neutre (gris, blanc, noir) désature la scène au lieu de tourner
   sa teinte au hasard. */
function couleurTeintee(hex) {
  if (teintesCalculees.has(hex)) return teintesCalculees.get(hex);
  if (!teintesOrigine.has(hex)) teintesOrigine.set(hex, new THREE.Color(hex));
  const hsl = {};
  teintesOrigine.get(hex).getHSL(hsl);
  const neutre = saturationAccent < 0.12;
  const teinte = neutre ? hsl.h : (hsl.h + decalageTeinte + 1) % 1;
  const saturation = neutre ? hsl.s * 0.15 : hsl.s;
  const couleur = new THREE.Color().setHSL(teinte, saturation, hsl.l);
  teintesCalculees.set(hex, couleur);
  return couleur;
}

/* Applique la teinte de l'accent à tous les matériaux d'un groupe (et aux
   lumières données), une fois pour chaque matériau. */
function teinterParAccent(racine, lumieres = []) {
  majDecalageTeinte();
  const vus = new Set();
  const appliquer = (materiau) => {
    if (!materiau?.color || vus.has(materiau)) return;
    vus.add(materiau);
    if (!materiau.userData.couleurOrigine) materiau.userData.couleurOrigine = materiau.color.clone();
    materiau.color.copy(couleurTeintee(materiau.userData.couleurOrigine.getHex()));
  };
  racine.traverse((objet) => {
    if (!objet.material) return;
    for (const materiau of Array.isArray(objet.material) ? objet.material : [objet.material]) appliquer(materiau);
  });
  for (const lumiere of lumieres) {
    if (!lumiere?.color) continue;
    if (!lumiere.userData.couleurOrigine) lumiere.userData.couleurOrigine = lumiere.color.clone();
    lumiere.color.copy(couleurTeintee(lumiere.userData.couleurOrigine.getHex()));
  }
}

/* Fait suivre l'événement à une scène : teinte maintenant, puis à chaque
   changement d'apparence (fête activée/coupée, couleur modifiée). */
function suivreAccent(base, lumieres = []) {
  if (!base?.groupe) return;
  const appliquer = () => teinterParAccent(base.groupe, lumieres);
  appliquer();
  window.addEventListener("begy:look", appliquer);
  const detruire = base.detruire;
  base.detruire = () => {
    window.removeEventListener("begy:look", appliquer);
    detruire?.();
  };
}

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
    // Les décors restent animés même si le système demande « mouvement réduit » :
    // c'est un choix explicite du propriétaire du site. Les autres animations
    // du site, elles, restent coupées par la préférence.
    if (raf || !actif || !visible) return;
    dernier = 0;
    raf = requestAnimationFrame(boucle);
  }
  function arreter() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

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

  // LED posées sur quelques sommets, dans la palette cyan du site.
  const leds = [];
  const couleursLeds = [0x67e8f9, 0xbdf3ff, 0x22d3ee, 0x9eeaf5, 0x7dd3e8, 0xcfeeff];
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
      new THREE.LineBasicMaterial({ color: 0x9eeaf5, transparent: true, opacity: 0.6 })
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

/* Contrôle interactif partagé : suivi global du pointeur lissé, glisser pour
   tourner en 3D avec inertie et impulsion au clic. */
function creerControle3D(canvas, base, options = {}) {
  const { sensibilite = 0.0085, rappel = 5.5, surTheme = null, surface = canvas } = options;
  const souris = { x: 0, y: 0 };
  const doux = { x: 0, y: 0 };
  const etat = {
    x: 0, y: 0, rotY: 0, rotX: 0, velY: 0, velX: 0, impulsion: 0, glisse: false,
  };
  let dernierX = 0;
  let dernierY = 0;
  let distance = 0;
  let idPointeur = null;

  const surPointerWindow = (e) => {
    souris.x = (e.clientX / (window.innerWidth || 1) - 0.5) * 2;
    souris.y = (e.clientY / (window.innerHeight || 1) - 0.5) * 2;
  };
  const surDown = (e) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    // Sur une surface qui contient des liens (scène en fond), les liens et
    // contrôles gardent leur clic : le glisser ne part que du fond.
    if (surface !== canvas && e.target.closest?.("a, button, input, select, textarea, label")) return;
    etat.glisse = true;
    idPointeur = e.pointerId;
    dernierX = e.clientX;
    dernierY = e.clientY;
    distance = 0;
    canvas.classList.add("is-dragging");
    surface.setPointerCapture?.(e.pointerId);
  };
  const surMove = (e) => {
    if (!etat.glisse || (idPointeur !== null && e.pointerId !== idPointeur)) return;
    const dx = e.clientX - dernierX;
    const dy = e.clientY - dernierY;
    dernierX = e.clientX;
    dernierY = e.clientY;
    distance += Math.hypot(dx, dy);
    const vy = dx * sensibilite;
    const vx = dy * sensibilite * 0.75;
    etat.rotY += vy;
    etat.rotX = Math.max(-1.1, Math.min(1.1, etat.rotX + vx));
    etat.velY = vy * 24;
    etat.velX = vx * 24;
  };
  const terminer = (e) => {
    if (!etat.glisse) return;
    etat.glisse = false;
    canvas.classList.remove("is-dragging");
    if (idPointeur !== null) {
      try { surface.releasePointerCapture?.(idPointeur); } catch { /* ignore */ }
    }
    idPointeur = null;
    if (distance < 6) etat.impulsion = 1;
  };

  window.addEventListener("pointermove", surPointerWindow, { passive: true });
  surface.addEventListener("pointerdown", surDown, { passive: true });
  surface.addEventListener("pointermove", surMove, { passive: true });
  surface.addEventListener("pointerup", terminer, { passive: true });
  surface.addEventListener("pointercancel", terminer, { passive: true });
  if (surTheme) {
    surTheme();
    window.addEventListener("begy:look", surTheme);
  }

  const detruireBase = base.detruire;
  base.detruire = () => {
    window.removeEventListener("pointermove", surPointerWindow);
    surface.removeEventListener("pointerdown", surDown);
    surface.removeEventListener("pointermove", surMove);
    surface.removeEventListener("pointerup", terminer);
    surface.removeEventListener("pointercancel", terminer);
    if (surTheme) window.removeEventListener("begy:look", surTheme);
    detruireBase();
  };

  return {
    etat,
    avancer(dt, pointeur) {
      const cx = pointeur.actif ? pointeur.x : souris.x;
      const cy = pointeur.actif ? pointeur.y : souris.y;
      const k = Math.min(1, (dt || 0.016) * rappel);
      doux.x += (cx - doux.x) * k;
      doux.y += (cy - doux.y) * k;
      etat.x = doux.x;
      etat.y = doux.y;
      if (!etat.glisse) {
        etat.rotY += etat.velY * dt;
        etat.rotX = Math.max(-1.1, Math.min(1.1, etat.rotX + etat.velX * dt));
        const frein = Math.pow(0.05, dt || 0.016);
        etat.velY *= frein;
        etat.velX *= frein;
      }
      etat.impulsion = Math.max(0, etat.impulsion - (dt || 0.016) * 1.35);
      return etat;
    },
  };
}

/* --------------------------------------------------------------------------
   1. Emblème de la navbar : Formule 1 filaire compacte, rotation douce,
   réaction au survol.
   -------------------------------------------------------------------------- */
export function initNavCristal(canvas) {
  const base = creerScene(canvas, { camera: [0, 0.45, 5.6], cible: [0, 0, 0], fov: 38 });
  if (!base) return null;
  const f1 = creerFormule1();
  f1.scale.setScalar(0.95);
  f1.rotation.y = -0.85;
  base.groupe.add(f1);

  // Halo sous le plancher et lignes de vitesse dans le sillage.
  const halo = new THREE.Mesh(
    new THREE.CircleGeometry(0.9, 24),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = -0.32;
  halo.scale.y = 0.4;
  base.groupe.add(halo);

  const lignesVitesse = [];
  for (let i = 0; i < 4; i += 1) {
    const ligne = creerLigne(
      new THREE.Vector3(-0.4, -0.15 + i * 0.1, -0.35),
      new THREE.Vector3(-2.4, -0.15 + i * 0.1, -0.35),
      0x67e8f9, 0.25
    );
    base.groupe.add(ligne);
    lignesVitesse.push(ligne);
  }
  base.definirAnimation(({ dt, temps, pointeur }) => {
    const survol = pointeur.actif ? 1 : 0;
    f1.rotation.y = -0.85 + Math.sin(temps * 0.5) * 0.25 + pointeur.x * 0.55;
    f1.rotation.x = -pointeur.y * 0.25;
    f1.rotation.z = Math.sin(temps * 0.7) * 0.04;
    f1.position.y = Math.sin(temps * 1.2) * 0.05;
    f1.userData.turbo.scale.setScalar(1 + Math.sin(temps * 3) * 0.2);
    f1.userData.turbo.material.opacity = 0.35 + Math.abs(Math.sin(temps * 2.4)) * 0.25;
    f1.scale.setScalar(0.95 * (1 + survol * 0.25));
    lignesVitesse.forEach((ligne, i) => {
      ligne.position.x = -((temps * 1.6 + i * 0.7) % 2.2);
      ligne.material.opacity = 0.1 + Math.abs(Math.sin(temps * 2 + i)) * 0.2;
    });
    halo.material.opacity = 0.1 + Math.abs(Math.sin(temps * 1.6)) * 0.08;
    base.camera.position.x = pointeur.x * 0.3;
    base.camera.position.y = 0.45 - pointeur.y * 0.25;
    base.camera.lookAt(0, 0, 0);
  });
  suivreAccent(base);
  return base;
}

/* --------------------------------------------------------------------------
   2. Frise séparatrice : deux motifs orbitaux en profondeur reliés par un
   nexus gyroscopique central et une onde 3D en double hélice.
   Focale longue (18°) pour éviter toute distorsion ovale sur toile large ;
   réactif au pointeur global, au survol, au clic et au défilement.
   -------------------------------------------------------------------------- */
export async function initFrise(canvas) {
  // Même langage visuel que le fond de la page /liens/ : dôme filaire aéré,
  // anneaux fins et particules qui suivent le pointeur et le thème.
  const { initFond3D } = await import("./fond3d.js");
  return initFond3D(canvas);
}

/* Silhouette de l'objet imprimé selon la fête (t = 0 en bas, 1 en haut). */
const PROFILS_FETES = {
  noel: (t) => 0.6 - 0.48 * t + 0.03 * Math.sin(t * 16),
  halloween: (t) => 0.26 + Math.sin(t * Math.PI) * 0.44 + 0.02 * Math.sin(t * 36),
  anniversaire: (t) => (t < 0.38 ? 0.54 : t < 0.72 ? 0.42 : 0.3),
};

/* Imprimante 3D CoreXY filaire : cadre ouvert, portique, tête d'impression,
   plateau chauffant et objet holographique construit couche par couche. */
function creerImprimante3D() {
  const machine = new THREE.Group();
  const ligne = (opacite = 0.5, couleur = 0x67e8f9) => new THREE.LineBasicMaterial({ color: couleur, transparent: true, opacity: opacite });

  const boite = (l, h, p, x, y, z, opacite = 0.5, couleur = 0x67e8f9) => {
    const fil = new THREE.LineSegments(
      new THREE.WireframeGeometry(new THREE.BoxGeometry(l, h, p)),
      ligne(opacite, couleur)
    );
    fil.position.set(x, y, z);
    machine.add(fil);
    return fil;
  };

  // Cadre ouvert : quatre montants et traverses haute/basse.
  const cote = 1.6;
  const haut = 2.6;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) boite(0.1, haut, 0.1, sx * cote, haut / 2, sz * cote, 0.5);
  }
  for (const y of [0.05, haut]) {
    boite(cote * 2, 0.08, 0.08, 0, y, -cote, 0.45);
    boite(cote * 2, 0.08, 0.08, 0, y, cote, 0.45);
    boite(0.08, 0.08, cote * 2, -cote, y, 0, 0.45);
    boite(0.08, 0.08, cote * 2, cote, y, 0, 0.45);
  }

  // Diagonales de renfort sur les faces latérales et arrière.
  for (const sx of [-1, 1]) {
    machine.add(creerLigne(new THREE.Vector3(sx * cote, 0.05, -cote), new THREE.Vector3(sx * cote, haut, cote), 0x67e8f9, 0.22));
    machine.add(creerLigne(new THREE.Vector3(sx * cote, 0.05, cote), new THREE.Vector3(sx * cote, haut, -cote), 0x67e8f9, 0.22));
  }
  machine.add(creerLigne(new THREE.Vector3(-cote, 0.05, -cote), new THREE.Vector3(cote, haut, -cote), 0x67e8f9, 0.18));

  // Rails Y (gauche/droite) et leurs courroies.
  for (const sx of [-1, 1]) {
    const railY = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, cote * 2, 6),
      ligne(0.4, 0x9eeaf5)
    );
    railY.rotation.x = Math.PI / 2;
    railY.position.set(sx * cote, haut - 0.25, 0);
    machine.add(railY);
    machine.add(creerLigne(
      new THREE.Vector3(sx * (cote - 0.07), haut - 0.33, -cote),
      new THREE.Vector3(sx * (cote - 0.07), haut - 0.33, cote),
      0x67e8f9, 0.3
    ));
  }

  // Portique (rail X qui se déplace sur Y).
  const portique = new THREE.Group();
  portique.add(new THREE.LineSegments(
    new THREE.WireframeGeometry(new THREE.BoxGeometry(cote * 2, 0.08, 0.08)),
    ligne(0.55, 0x9eeaf5)
  ));
  // Rail X et sa courroie sur le portique.
  const railX = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, cote * 1.9, 6), ligne(0.4, 0x9eeaf5));
  railX.rotation.z = Math.PI / 2;
  railX.position.y = -0.07;
  portique.add(railX);
  portique.add(creerLigne(new THREE.Vector3(-cote * 0.95, -0.13, 0.05), new THREE.Vector3(cote * 0.95, -0.13, 0.05), 0x67e8f9, 0.3));
  portique.position.y = haut - 0.1;
  machine.add(portique);

  // Chariot, tête d'impression, buse et ventilateur.
  const tete = new THREE.Group();
  tete.add(new THREE.LineSegments(
    new THREE.WireframeGeometry(new THREE.BoxGeometry(0.3, 0.22, 0.3)),
    ligne(0.6)
  ));
  const buse = new THREE.Mesh(
    new THREE.ConeGeometry(0.06, 0.18, 5),
    new THREE.MeshBasicMaterial({ color: 0x14b8a6 })
  );
  buse.position.y = -0.19;
  buse.rotation.x = Math.PI;
  const haloBuse = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  haloBuse.position.y = -0.25;
  // Ventilateur latéral avec hélice animée.
  const ventilo = new THREE.Group();
  ventilo.add(new THREE.LineSegments(
    new THREE.WireframeGeometry(new THREE.BoxGeometry(0.16, 0.12, 0.18)),
    ligne(0.5)
  ));
  const helice = new THREE.Mesh(
    new THREE.TorusGeometry(0.05, 0.008, 3, 10),
    new THREE.MeshBasicMaterial({ color: 0x9eeaf5, transparent: true, opacity: 0.7 })
  );
  helice.rotation.x = Math.PI / 2;
  helice.position.y = -0.065;
  ventilo.add(helice);
  ventilo.position.set(0.16, -0.06, 0.12);
  tete.add(buse, haloBuse, ventilo);
  portique.add(tete);

  // Plateau chauffant : cadre, liseré néon et pistes de chauffe concentriques.
  const plateau = new THREE.Group();
  plateau.add(new THREE.LineSegments(
    new THREE.WireframeGeometry(new THREE.BoxGeometry(cote * 1.7, 0.08, cote * 1.7)),
    ligne(0.5, 0x9eeaf5)
  ));
  const grillePlateau = new THREE.GridHelper(cote * 1.7, 8, 0x22d3ee, 0x155e6e);
  grillePlateau.position.y = 0.05;
  grillePlateau.material.transparent = true;
  grillePlateau.material.opacity = 0.4;
  plateau.add(grillePlateau);
  for (let i = 1; i <= 3; i += 1) {
    const piste = new THREE.Mesh(
      new THREE.RingGeometry(i * 0.22, i * 0.22 + 0.012, 32),
      new THREE.MeshBasicMaterial({ color: 0x14b8a6, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
    );
    piste.rotation.x = -Math.PI / 2;
    piste.position.y = 0.06;
    plateau.add(piste);
  }
  plateau.position.y = 0.75;
  machine.add(plateau);

  // Objet holographique : anneaux empilés, révélés un à un.
  const couches = [];
  const nbCouches = 26;
  const hauteurCouche = 0.045;
  for (let i = 0; i < nbCouches; i += 1) {
    const t = i / (nbCouches - 1);
    const rayon = 0.35 + Math.sin(t * Math.PI) * 0.3;
    const anneau = new THREE.Mesh(
      new THREE.TorusGeometry(rayon, 0.012, 3, 26),
      new THREE.MeshBasicMaterial({ color: 0x14b8a6, transparent: true, opacity: 0.75 })
    );
    anneau.rotation.x = Math.PI / 2;
    anneau.position.y = 0.8 + i * hauteurCouche;
    anneau.visible = false;
    machine.add(anneau);
    couches.push({ mesh: anneau, rayon });
  }

  // Ondes de choc émises par la buse.
  const ondes = [];
  for (let i = 0; i < 3; i += 1) {
    const onde = new THREE.Mesh(
      new THREE.TorusGeometry(0.12, 0.008, 3, 24),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.5 })
    );
    onde.rotation.x = Math.PI / 2;
    onde.visible = false;
    machine.add(onde);
    ondes.push({ mesh: onde, vie: 1 });
  }

  // Ornement de sommet selon la fête : étoile de Noël, tige de citrouille,
  // bougies d'anniversaire (visibles seulement quand la fête est active).
  const sommet = new THREE.Group();
  sommet.position.y = 0.8 + nbCouches * hauteurCouche;
  const etoile = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.09),
    new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.9 })
  );
  const tige = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.035, 0.13, 5),
    new THREE.MeshBasicMaterial({ color: 0x7a5cff, transparent: true, opacity: 0.85 })
  );
  tige.position.y = 0.05;
  const bougies = new THREE.Group();
  for (let i = 0; i < 3; i += 1) {
    const bougie = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.16, 4),
      new THREE.MeshBasicMaterial({ color: 0xfff1a8, transparent: true, opacity: 0.9 })
    );
    bougie.position.set((i - 1) * 0.09, 0.08, 0);
    const flamme = new THREE.Mesh(
      new THREE.ConeGeometry(0.02, 0.055, 4),
      new THREE.MeshBasicMaterial({ color: 0xffb703, transparent: true, opacity: 0.95 })
    );
    flamme.position.y = 0.2;
    bougies.add(bougie, flamme);
  }
  sommet.add(etoile, tige, bougies);
  machine.add(sommet);

  machine.userData = { portique, tete, buse, helice, couches, ondes, hauteurCouche, nbCouches, plateau, sommet, etoile, tige, bougies };
  return machine;
}

/* --------------------------------------------------------------------------
   3. Hero Banner : imprimante 3D filaire interactive, objet imprimé en
   temps réel couche par couche, ondes de choc, aura, anneaux et particules.
   -------------------------------------------------------------------------- */
export function initHero3D(canvas) {
  const base = creerScene(canvas, { camera: [0, 2.2, 10.5], cible: [0, 1.1, 0], fov: 38 });
  if (!base) return null;

  const machine = creerImprimante3D();
  base.groupe.add(machine);

  // Aura énergétique pulsante.
  const aura = new THREE.Mesh(
    new THREE.IcosahedronGeometry(2.2, 2),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.04, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  aura.position.y = 1.2;
  base.groupe.add(aura);

  // Anneaux orbitaux autour du châssis.
  const anneaux = [];
  for (let i = 0; i < 3; i += 1) {
    const anneau = new THREE.Mesh(
      new THREE.TorusGeometry(2.4 + i * 0.5, 0.01, 3, 120),
      new THREE.MeshBasicMaterial({ color: i % 2 ? 0x67e8f9 : 0x9eeaf5, transparent: true, opacity: 0.28 })
    );
    anneau.rotation.set(0.9 + i * 0.5, i * 0.4, 0.2);
    base.groupe.add(anneau);
    anneaux.push(anneau);
  }

  // Cubes et diamants flottants.
  const eclats = [];
  const formes = [
    () => new THREE.BoxGeometry(0.22, 0.22, 0.22),
    () => new THREE.OctahedronGeometry(0.16, 0),
    () => new THREE.TetrahedronGeometry(0.18),
  ];
  for (let i = 0; i < 6; i += 1) {
    const eclat = new THREE.LineSegments(
      new THREE.WireframeGeometry(formes[i % 3]()),
      new THREE.LineBasicMaterial({ color: 0x9eeaf5, transparent: true, opacity: 0.5 })
    );
    eclat.userData = { angle: (i / 6) * Math.PI * 2, rayon: 2.6 + (i % 3) * 0.5, vitesse: 0.06 + i * 0.01, hauteur: 0.5 + (i % 3) * 0.7 };
    base.groupe.add(eclat);
    eclats.push(eclat);
  }

  // Particules lumineuses qui s'élèvent.
  const nombre = 220;
  const positions = new Float32Array(nombre * 3);
  for (let i = 0; i < nombre; i += 1) {
    positions[i * 3] = (Math.random() - 0.5) * 4;
    positions[i * 3 + 1] = Math.random() * 3.4;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 4;
  }
  const geoPart = new THREE.BufferGeometry();
  const attrPart = new THREE.BufferAttribute(positions, 3);
  geoPart.setAttribute("position", attrPart);
  const particules = new THREE.Points(geoPart, new THREE.PointsMaterial({
    color: 0x67e8f9, size: 0.045, transparent: true, opacity: 0.7, depthWrite: false,
  }));
  base.groupe.add(particules);

  // Halo diffus turquoise sous le plateau (aucun sol quadrillé).
  const halo = new THREE.Mesh(
    new THREE.CircleGeometry(1.5, 32),
    new THREE.MeshBasicMaterial({ color: 0x14b8a6, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.7;
  base.groupe.add(halo);
  const haloLarge = new THREE.Mesh(
    new THREE.CircleGeometry(2.6, 40),
    new THREE.MeshBasicMaterial({ color: 0x0d9488, transparent: true, opacity: 0.06, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  haloLarge.rotation.x = -Math.PI / 2;
  haloLarge.position.y = 0.69;
  base.groupe.add(haloLarge);

  // Lignes de cotation / repères techniques flottants autour de la machine.
  const cotations = [];
  for (let i = 0; i < 3; i += 1) {
    const cote = new THREE.Group();
    const y = 0.5 + i * 0.8;
    cote.add(creerLigne(new THREE.Vector3(-2.3, y, -1.25), new THREE.Vector3(2.3, y, -1.25), 0x67e8f9, 0.25));
    for (const x of [-2.3, 2.3]) {
      cote.add(creerLigne(new THREE.Vector3(x, y - 0.1, -1.25), new THREE.Vector3(x, y + 0.1, -1.25), 0x67e8f9, 0.3));
    }
    cote.add(creerLigne(new THREE.Vector3(0, y - 0.07, -1.25), new THREE.Vector3(0, y + 0.07, -1.25), 0x9eeaf5, 0.35));
    base.groupe.add(cote);
    cotations.push(cote);
  }

  // Éclairage de contour.
  const contour1 = new THREE.DirectionalLight(0x22d3ee, 1.5);
  contour1.position.set(-7, 5, 6);
  const contour2 = new THREE.DirectionalLight(0x9eeaf5, 1.1);
  contour2.position.set(7, 3, -5);
  base.scene.add(contour1, contour2);

  // Toute la scène (machine, halos, anneaux, particules, repères, lumières)
  // suit l'événement actif et se retinte quand il change dans l'admin.
  suivreAccent(base, [contour1, contour2]);

  const controle = creerControle3D(canvas, base, { sensibilite: 0.009, rappel: 6 });
  const mondeBuse = new THREE.Vector3();

  base.definirAnimation(({ dt, temps, pointeur, defilement, lueur }) => {
    // Sous 1024 px, une colonne : machine compacte au-dessus du titre.
    const compact = window.innerWidth <= 1024 || base.camera.aspect < 1.15;
    const demiLargeur = 12 * Math.tan((38 * Math.PI) / 360) * base.camera.aspect;
    const machineX = compact ? 0 : demiLargeur * 0.42;
    const echelle = compact ? 0.62 : Math.min(1, Math.max(0.78, base.camera.aspect / 1.85));
    const { x: douxX, y: douxY, rotY, rotX, impulsion } = controle.avancer(dt, pointeur);
    const u = machine.userData;

    machine.position.set(machineX, 0, 0);
    machine.scale.setScalar(echelle * 1.15);
    machine.rotation.y = rotY * 0.4 + douxX * 0.3;
    machine.rotation.x = rotX * 0.15 - douxY * 0.08;

    // Ventilateur, halo sous le plateau et repères techniques.
    u.helice.rotation.z += dt * 22;
    halo.scale.setScalar(1 + Math.sin(temps * 1.6) * 0.07 + impulsion * 0.15);
    halo.material.opacity = 0.12 + Math.abs(Math.sin(temps * 1.3)) * 0.07;
    haloLarge.scale.setScalar(1 + Math.sin(temps * 1.1) * 0.05);
    halo.position.x = machineX;
    haloLarge.position.x = machineX;
    cotations.forEach((cote, i) => {
      cote.position.y = Math.sin(temps * 0.4 + i) * 0.08;
      cote.position.x = machineX + Math.sin(temps * 0.25 + i * 2) * 0.12;
      cote.traverse((objet) => {
        if (objet.material) objet.material.opacity = 0.15 + Math.abs(Math.sin(temps * 0.8 + i)) * 0.2;
      });
    });

    // Impression en temps réel : la couche courante pilote la tête et l'objet.
    const progression = (temps * 1.6) % u.nbCouches;
    const couche = Math.floor(progression);
    const angle = temps * 2.4;
    const coucheCourante = Math.max(0, Math.min(u.nbCouches - 1, couche));
    const fete = document.documentElement.getAttribute("data-fete") || "";
    const profil = PROFILS_FETES[fete] || null;
    const rayonCouche = (i) => (profil ? Math.max(0.2, profil(i / (u.nbCouches - 1))) : u.couches[i].rayon);
    u.couches.forEach((c, i) => {
      c.mesh.visible = i <= couche;
      c.mesh.scale.setScalar(rayonCouche(i) / c.rayon);
      if (i === couche) {
        c.mesh.material.color.copy(couleurTeintee(0x9eeaf5));
        c.mesh.material.opacity = 0.95;
      } else {
        c.mesh.material.color.copy(couleurTeintee(0x14b8a6));
        c.mesh.material.opacity = 0.7;
      }
    });
    // Ornement de fête au sommet de l'objet imprimé.
    u.etoile.visible = fete === "noel";
    u.tige.visible = fete === "halloween";
    u.bougies.visible = fete === "anniversaire";
    if (u.etoile.visible) u.etoile.rotation.y += dt * 0.9;
    if (u.bougies.visible) {
      u.bougies.children.forEach((enfant, i) => {
        if (i % 2) enfant.scale.y = 0.75 + Math.abs(Math.sin(temps * 7 + i)) * 0.5;
      });
    }
    const rayonBuse = rayonCouche(coucheCourante);
    u.tete.position.set(Math.cos(angle) * rayonBuse, 0.8 + couche * u.hauteurCouche - u.portique.position.y, Math.sin(angle) * rayonBuse);
    u.portique.position.z = Math.sin(angle) * rayonBuse * 0.6;

    // Ondes de choc depuis la buse.
    u.ondes.forEach((onde) => {
      if (onde.vie < 1) {
        onde.vie = Math.min(1, onde.vie + dt * 1.4);
        onde.mesh.visible = true;
        onde.mesh.position.copy(onde.position);
        onde.mesh.scale.setScalar(1 + onde.vie * 9);
        onde.mesh.material.opacity = (1 - onde.vie) * 0.5;
      } else {
        onde.mesh.visible = false;
      }
    });
    const ondeLibre = u.ondes.find((onde) => onde.vie >= 1);
    if (ondeLibre) {
      u.buse.getWorldPosition(mondeBuse);
      ondeLibre.position = mondeBuse.clone();
      ondeLibre.vie = 0;
    }

    // Aura qui respire, anneaux et éclats en mouvement.
    aura.scale.setScalar(1 + Math.sin(temps * 1.4) * 0.06 + impulsion * 0.1);
    aura.material.opacity = 0.03 + Math.abs(Math.sin(temps * 1.1)) * 0.03;
    aura.position.x = machineX;
    anneaux.forEach((anneau, i) => {
      anneau.rotation.z += dt * (0.08 + i * 0.05) * (1 + impulsion);
      anneau.rotation.y += dt * 0.04;
      anneau.position.x = machineX;
      anneau.scale.setScalar(echelle);
    });
    eclats.forEach((eclat) => {
      const d = eclat.userData;
      d.angle += dt * d.vitesse * (1 + impulsion * 2.5);
      eclat.position.set(
        machineX + Math.cos(d.angle) * d.rayon * echelle,
        d.hauteur * echelle + Math.sin(temps * 0.6 + d.angle) * 0.3,
        Math.sin(d.angle) * d.rayon * 0.5 * echelle
      );
      eclat.rotation.x += dt * 0.4;
      eclat.rotation.y += dt * 0.3;
    });

    // Particules qui montent et se recyclent.
    const arr = attrPart.array;
    for (let i = 0; i < nombre; i += 1) {
      arr[i * 3 + 1] += dt * (0.25 + (i % 5) * 0.06);
      if (arr[i * 3 + 1] > 3.6) {
        arr[i * 3 + 1] = 0;
        arr[i * 3] = (Math.random() - 0.5) * 4;
        arr[i * 3 + 2] = (Math.random() - 0.5) * 4;
      }
    }
    attrPart.needsUpdate = true;

    base.camera.position.x = douxX * 2.2;
    base.camera.position.y = 2.4 - douxY * 1.4;
    base.camera.position.z = 10.5 - impulsion * 1.2;
    base.camera.lookAt(0, compact ? 1.3 : 1.0, 0);
    lueur.position.set(machineX + douxX * 4, 2.5 - douxY * 3, 6);
    lueur.intensity = 26 + impulsion * 22;
  });
  return base;
}

/* --------------------------------------------------------------------------
   4. Séparateur Contact : scène 3D orbitale en largeur qui suit le
   défilement et réagit au survol, au glisser et au clic.
   -------------------------------------------------------------------------- */
export function initContactDivider3D(canvas) {
  const base = creerScene(canvas, { camera: [0, 2.1, 22], cible: [0, 0, 0], fov: 20 });
  if (!base) return null;

  const avion = creerAvionA380();
  base.groupe.add(avion);

  // Nuages translucides qui dérivent lentement dans la bande.
  const nuages = [];
  for (let i = 0; i < 7; i += 1) {
    const nuage = new THREE.Group();
    const amas = 4 + (i % 3);
    for (let j = 0; j < amas; j += 1) {
      const boule = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.8 + ((i + j) % 4) * 0.25, 1),
        new THREE.MeshBasicMaterial({ color: 0x9eeaf5, transparent: true, opacity: 0.018, depthWrite: false })
      );
      boule.scale.y = 0.28;
      boule.position.set((j - amas / 2) * 0.9, ((j % 2) - 0.5) * 0.18, ((j % 3) - 1) * 0.35);
      nuage.add(boule);
    }
    // Poussière de points dans le nuage : une brume plutôt qu'un volume net.
    const positionsNuage = new Float32Array(70 * 3);
    for (let k = 0; k < 70; k += 1) {
      positionsNuage[k * 3] = (Math.random() - 0.5) * 3.4;
      positionsNuage[k * 3 + 1] = (Math.random() - 0.5) * 0.6;
      positionsNuage[k * 3 + 2] = (Math.random() - 0.5) * 1.4;
    }
    const geoNuage = new THREE.BufferGeometry();
    geoNuage.setAttribute("position", new THREE.BufferAttribute(positionsNuage, 3));
    nuage.add(new THREE.Points(geoNuage, new THREE.PointsMaterial({
      color: 0x9eeaf5, size: 0.06, transparent: true, opacity: 0.18, depthWrite: false,
    })));
    nuage.position.set((i - 3) * 5.5, -2 + (i % 3) * 1.3, -3 - (i % 4) * 1.5);
    nuage.scale.setScalar(1 + (i % 3) * 0.45);
    nuage.userData.vitesse = 0.25 + (i % 4) * 0.08;
    base.groupe.add(nuage);
    nuages.push(nuage);
  }

  // Étoiles lointaines et arc de trajectoire aérienne.
  const nbEtoiles = 140;
  const posEtoiles = new Float32Array(nbEtoiles * 3);
  for (let i = 0; i < nbEtoiles; i += 1) {
    posEtoiles[i * 3] = (Math.random() - 0.5) * 60;
    posEtoiles[i * 3 + 1] = (Math.random() - 0.5) * 14;
    posEtoiles[i * 3 + 2] = -8 - Math.random() * 10;
  }
  const geoEtoiles = new THREE.BufferGeometry();
  geoEtoiles.setAttribute("position", new THREE.BufferAttribute(posEtoiles, 3));
  const etoiles = new THREE.Points(geoEtoiles, new THREE.PointsMaterial({
    color: 0x9eeaf5, size: 0.05, transparent: true, opacity: 0.5, depthWrite: false,
  }));
  base.groupe.add(etoiles);

  const arcPoints = [];
  for (let i = 0; i <= 40; i += 1) {
    const t = i / 40;
    arcPoints.push(new THREE.Vector3((t - 0.5) * 26, Math.sin(t * Math.PI) * 3.5, -4));
  }
  const arc = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(arcPoints),
    new THREE.LineDashedMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.25, dashSize: 0.3, gapSize: 0.5 })
  );
  arc.computeLineDistances();
  base.groupe.add(arc);

  const nombre = 180;
  const positions = new Float32Array(nombre * 3);
  const phases = Array.from({ length: nombre }, (_, i) => ({
    t: (i / (nombre - 1)) * 2 - 1,
    brin: i % 2 ? 1 : -1,
    offset: (Math.random() - 0.5) * 0.25,
  }));
  const geoFlux = new THREE.BufferGeometry();
  const attrFlux = new THREE.BufferAttribute(positions, 3);
  geoFlux.setAttribute("position", attrFlux);
  const matFlux = new THREE.PointsMaterial({
    color: 0x9eeaf5, size: 0.11, transparent: true, opacity: 0.72, depthWrite: false,
  });
  base.groupe.add(new THREE.Points(geoFlux, matFlux));

  const appliquerTheme = () => {
    const clair = document.documentElement.getAttribute("data-theme") === "light";
    matFlux.color.set(clair ? 0x0369a1 : 0x9eeaf5);
  };
  const controle = creerControle3D(canvas, base, { sensibilite: 0.009, rappel: 6, surTheme: appliquerTheme });
  const conteneur = canvas.closest(".contact-divider");
  let posX = 0;

  base.definirAnimation(({ dt, temps, pointeur, defilement, lueur }) => {
    const demiLargeur = 22 * Math.tan((20 * Math.PI) / 360) * base.camera.aspect;
    const p = conteneur?.dataset.p ? Number(conteneur.dataset.p) : defilement;
    // Aller-retour autonome : l'appareil traverse la bande en boucle, avec un
    // léger décalage lié au défilement.
    const cibleX = Math.sin(temps * 0.6) * demiLargeur * 0.5 + (Math.max(0, Math.min(1, p)) - 0.5) * demiLargeur * 0.2;
    posX += (cibleX - posX) * Math.min(1, (dt || 0.016) * 4);

    const { x: douxX, y: douxY, rotY, rotX, impulsion } = controle.avancer(dt, pointeur);
    const survol = pointeur.actif || controle.etat.glisse ? 1 : 0;
    // A380 filaire en vol : flotte en grand, roule, tangue et suit le pointeur.
    // Il se retourne doucement quand l'aller-retour repart dans l'autre sens.
    const sens = Math.cos(temps * 0.6);
    avion.userData.lacet = (avion.userData.lacet ?? -0.55) + ((sens >= 0 ? -0.55 : Math.PI - 0.55) - (avion.userData.lacet ?? -0.55)) * Math.min(1, (dt || 0.016) * 2.5);
    avion.position.set(posX + douxX * 1.2, 0.15 + Math.sin(temps * 0.9) * 0.45 - douxY * 0.4, 0.4 + survol * 0.5);
    avion.rotation.set(
      0.12 + rotX - douxY * 0.4 + Math.sin(temps * 0.7) * 0.12,
      avion.userData.lacet + rotY + douxX * 0.7 + Math.sin(temps * 0.4) * 0.16,
      Math.sin(temps * 0.8) * 0.12
    );
    avion.scale.setScalar(Math.max(0.75, Math.min(1.05, base.camera.aspect / 4.5)) * 1.7 * (1 + impulsion * 0.12));
    avion.userData.reacteurs.forEach((reacteur, i) => {
      reacteur.scale.setScalar(1 + Math.abs(Math.sin(temps * 6 + i)) * 0.12 + impulsion * 0.3);
    });
    avion.userData.anneaux.forEach((anneau, i) => {
      anneau.rotation.z += dt * (0.1 + i * 0.05);
      anneau.rotation.y += dt * 0.03;
    });
    avion.userData.flux.forEach((tube, i) => {
      tube.material.opacity = 0.22 + Math.abs(Math.sin(temps * 1.2 + i)) * 0.22;
    });
    avion.userData.trainees.forEach((trainee, i) => {
      trainee.material.opacity = 0.14 + Math.abs(Math.sin(temps * 0.9 + i)) * 0.18;
    });
    nuages.forEach((nuage, i) => {
      nuage.position.x += dt * nuage.userData.vitesse;
      if (nuage.position.x > demiLargeur * 0.62) nuage.position.x = -demiLargeur * 0.62;
      nuage.position.y += Math.sin(temps * 0.3 + i) * dt * 0.06;
      nuage.rotation.y += dt * 0.015;
    });
    etoiles.rotation.y = temps * 0.008;
    arc.material.opacity = 0.12 + Math.abs(Math.sin(temps * 0.5)) * 0.18;

    const arr = attrFlux.array;
    const portee = Math.max(4, demiLargeur * 0.92);
    for (let i = 0; i < nombre; i += 1) {
      const m = phases[i];
      const x = m.t * portee;
      const dist = Math.exp(-Math.pow((x - avion.position.x) / 3.2, 2));
      const ang = m.t * Math.PI * 3 - temps * 1.6;
      arr[i * 3] = x;
      arr[i * 3 + 1] = Math.sin(ang) * (0.25 + dist * 0.65) * m.brin + m.offset;
      arr[i * 3 + 2] = Math.cos(ang) * (0.6 + dist * 1.1) * m.brin;
    }
    attrFlux.needsUpdate = true;

    base.camera.position.x = douxX * 2.8;
    base.camera.position.y = 2.1 - douxY * 1.2;
    base.camera.position.z = 22 - survol * 1.2 - impulsion * 1.5;
    base.camera.lookAt(avion.position.x * 0.25, 0, 0);
    lueur.position.set(avion.position.x, 2, 5);
    lueur.intensity = 24 + survol * 16 + impulsion * 20;
  });
  suivreAccent(base);
  return base;
}

/* --------------------------------------------------------------------------
   5. Contact : motif orbital géodésique dans la carte Comptes, manipulable
   au glisser-déposer et réactif au survol et au clic.
   -------------------------------------------------------------------------- */
/* Airbus A380 filaire : double pont, ailes en flèche, quatre réacteurs,
   empennage et anneaux orbitaux. Nez vers +X, ailes le long de Z. */
function creerAvionA380() {
  const avion = new THREE.Group();
  // Appareil entièrement blanc ; les anneaux orbitaux gardent le cyan du site.
  const BLANC = 0xeef4fa;
  const CYAN = 0x67e8f9;
  const ligne = (opacite = 0.5, couleur = CYAN) => new THREE.LineBasicMaterial({ color: couleur, transparent: true, opacity: opacite });

  // Fuselage principal et pont supérieur.
  const fuselage = new THREE.CapsuleGeometry(0.38, 3.0, 4, 12);
  fuselage.rotateZ(Math.PI / 2);
  avion.add(new THREE.LineSegments(new THREE.WireframeGeometry(fuselage), ligne(0.8, BLANC)));
  const pontSup = new THREE.CapsuleGeometry(0.24, 2.5, 4, 10);
  pontSup.rotateZ(Math.PI / 2);
  pontSup.translate(0.08, 0.3, 0);
  avion.add(new THREE.LineSegments(new THREE.WireframeGeometry(pontSup), ligne(0.5, BLANC)));

  // Ceinture autour du fuselage.
  const ceinture = new THREE.Mesh(
    new THREE.TorusGeometry(0.395, 0.014, 3, 26),
    new THREE.MeshBasicMaterial({ color: BLANC, transparent: true, opacity: 0.8 })
  );
  ceinture.rotation.y = Math.PI / 2;
  ceinture.position.x = 0.2;
  avion.add(ceinture);

  // Ailes en flèche.
  const creerAile = (cote) => {
    const s = new THREE.Shape();
    s.moveTo(0.65, 0.25);
    s.lineTo(-0.85, 0.2);
    s.lineTo(-0.35, cote * 2.4);
    s.lineTo(0.55, cote * 2.0);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    return new THREE.LineSegments(new THREE.WireframeGeometry(geo), ligne(0.6, BLANC));
  };
  avion.add(creerAile(1), creerAile(-1));

  // Winglets relevés aux extrémités des ailes.
  for (const cote of [-1, 1]) {
    const winglet = new THREE.LineSegments(
      new THREE.WireframeGeometry(new THREE.BoxGeometry(0.3, 0.28, 0.03)),
      ligne(0.45, BLANC)
    );
    winglet.position.set(-0.35, 0.16, cote * 2.3);
    avion.add(winglet);
  }

  // Quatre réacteurs sous les ailes.
  const reacteurs = [];
  for (const cote of [-1, 1]) {
    for (const [ecart, x] of [[1.0, 0.35], [1.75, 0.25]]) {
      const reacteur = new THREE.Group();
      const corps = new THREE.CylinderGeometry(0.13, 0.11, 0.42, 8);
      corps.rotateZ(Math.PI / 2);
      reacteur.add(new THREE.LineSegments(new THREE.WireframeGeometry(corps), ligne(0.65, BLANC)));
      const fan = new THREE.Mesh(
        new THREE.TorusGeometry(0.12, 0.012, 3, 14),
        new THREE.MeshBasicMaterial({ color: BLANC, transparent: true, opacity: 0.75 })
      );
      fan.rotation.y = Math.PI / 2;
      fan.position.x = 0.21;
      reacteur.add(fan);
      // Turbine suggérée par une lueur bleu sarcelle.
      const turbine = new THREE.Mesh(
        new THREE.CircleGeometry(0.1, 12),
        new THREE.MeshBasicMaterial({ color: 0x14b8a6, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      turbine.rotation.y = Math.PI / 2;
      turbine.position.x = 0.2;
      reacteur.add(turbine);
      reacteur.position.set(x, -0.42, cote * ecart);
      avion.add(reacteur);
      reacteurs.push(fan);
    }
  }

  // Trajectoires de flux d'air au-dessus des ailes.
  const flux = [];
  for (const cote of [-1, 1]) {
    for (let i = 0; i < 2; i += 1) {
      const courbe = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.9, 0.05, cote * 0.6),
        new THREE.Vector3(0.5, 0.14 + i * 0.07, cote * 1.6),
        new THREE.Vector3(-0.2, 0.1 + i * 0.07, cote * 2.3),
        new THREE.Vector3(-0.8, 0.02, cote * 1.4),
      ]);
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(courbe, 30, 0.006, 3, false),
        new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.35 })
      );
      avion.add(tube);
      flux.push(tube);
    }
  }

  // Empennage vertical et stabilisateurs.
  const deriveShape = new THREE.Shape();
  deriveShape.moveTo(-1.2, 0);
  deriveShape.lineTo(-1.95, 0);
  deriveShape.lineTo(-1.95, 0.72);
  deriveShape.lineTo(-1.45, 0.12);
  deriveShape.closePath();
  const deriveGeo = new THREE.ExtrudeGeometry(deriveShape, { depth: 0.04, bevelEnabled: false });
  avion.add(new THREE.LineSegments(new THREE.WireframeGeometry(deriveGeo), ligne(0.6, BLANC)));

  const stabilisateur = (cote) => {
    const s = new THREE.Shape();
    s.moveTo(-1.5, 0);
    s.lineTo(-2.0, 0);
    s.lineTo(-2.0, cote * 0.9);
    s.lineTo(-1.6, cote * 0.25);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    return new THREE.LineSegments(new THREE.WireframeGeometry(geo), ligne(0.45, BLANC));
  };
  avion.add(stabilisateur(1), stabilisateur(-1));

  // Anneaux orbitaux autour de l'appareil (cyan du site).
  const anneaux = [];
  for (let i = 0; i < 2; i += 1) {
    const anneau = new THREE.Mesh(
      new THREE.TorusGeometry(2.6 + i * 0.7, 0.01, 3, 120),
      new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.3 })
    );
    anneau.rotation.set(0.6 + i * 0.4, 0.3 + i * 0.3, 0.2);
    avion.add(anneau);
    anneaux.push(anneau);
  }

  // Traînées de condensation derrière les réacteurs et les winglets.
  const trainees = [];
  const departs = [];
  for (const cote of [-1, 1]) {
    for (const [ecart, x] of [[1.0, -0.1], [1.75, -0.2]]) departs.push(new THREE.Vector3(x, -0.42, cote * ecart));
  }
  departs.push(new THREE.Vector3(-0.35, 0.16, 2.3), new THREE.Vector3(-0.35, 0.16, -2.3));
  departs.forEach((depart, i) => {
    const courbe = new THREE.CatmullRomCurve3([
      depart,
      depart.clone().add(new THREE.Vector3(-1.2, 0.05, (i % 2 ? 1 : -1) * 0.12)),
      depart.clone().add(new THREE.Vector3(-2.8, 0.02, (i % 2 ? 1 : -1) * 0.25)),
      depart.clone().add(new THREE.Vector3(-5, 0, (i % 2 ? 1 : -1) * 0.4)),
    ]);
    const trainee = new THREE.Mesh(
      new THREE.TubeGeometry(courbe, 40, 0.006, 3, false),
      new THREE.MeshBasicMaterial({ color: 0x9eeaf5, transparent: true, opacity: 0.28 })
    );
    avion.add(trainee);
    trainees.push(trainee);
  });

  avion.userData = { reacteurs, anneaux, flux, trainees };
  return avion;
}

/* Audi R8 V10 Plus filaire : carrosserie extrudée basse et large, roues,
   aileron et lignes aérodynamiques. Nez vers +X. */
function creerSupercar() {
  const voiture = new THREE.Group();
  const ligne = (opacite = 0.5) => new THREE.LineBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: opacite });

  // Profil latéral de la R8, extrudé sur la largeur.
  const profil = new THREE.Shape();
  profil.moveTo(-2.0, 0.14);
  profil.lineTo(-2.08, 0.5);
  profil.lineTo(-1.75, 0.7);
  profil.lineTo(-1.0, 0.76);
  profil.lineTo(-0.5, 1.08);
  profil.lineTo(0.3, 1.1);
  profil.lineTo(0.82, 0.7);
  profil.lineTo(1.55, 0.6);
  profil.lineTo(1.98, 0.46);
  profil.lineTo(2.02, 0.24);
  profil.lineTo(1.86, 0.12);
  profil.lineTo(-1.86, 0.12);
  profil.closePath();
  const geoCarrosserie = new THREE.ExtrudeGeometry(profil, {
    depth: 1.05, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 1, steps: 1,
  });
  geoCarrosserie.translate(0, 0, -0.525);
  voiture.add(new THREE.LineSegments(new THREE.WireframeGeometry(geoCarrosserie), ligne(0.55)));

  // Roues : pneus filaires, jantes néon multi-branches.
  for (const x of [-1.3, 1.3]) {
    for (const z of [-0.55, 0.55]) {
      const roue = new THREE.Group();
      const pneu = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 14);
      pneu.rotateX(Math.PI / 2);
      roue.add(new THREE.LineSegments(new THREE.WireframeGeometry(pneu), ligne(0.45)));
      const coteJante = z > 0 ? 0.13 : -0.13;
      const jante = new THREE.Mesh(
        new THREE.TorusGeometry(0.2, 0.025, 3, 16),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.8 })
      );
      jante.position.z = coteJante;
      roue.add(jante);
      for (let b = 0; b < 10; b += 1) {
        const angle = (b / 10) * Math.PI * 2;
        const rayon = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(0, 0, coteJante),
            new THREE.Vector3(Math.cos(angle) * 0.19, Math.sin(angle) * 0.19, coteJante),
          ]),
          ligne(0.45)
        );
        roue.add(rayon);
      }
      roue.position.set(x, 0.36, z);
      voiture.add(roue);
    }
  }

  // Aileron arrière.
  const aileron = new THREE.LineSegments(
    new THREE.WireframeGeometry(new THREE.BoxGeometry(0.45, 0.05, 1.0)),
    ligne(0.5)
  );
  aileron.position.set(-1.95, 0.86, 0);
  voiture.add(aileron);

  // Lignes aérodynamiques qui longent la carrosserie.
  for (let i = 0; i < 3; i += 1) {
    const courbe = new THREE.CatmullRomCurve3([
      new THREE.Vector3(2.3, 0.25 + i * 0.14, (i - 1) * 0.42),
      new THREE.Vector3(1.0, 0.5 + i * 0.12, (i - 1) * 0.56),
      new THREE.Vector3(-1.0, 0.55 + i * 0.12, (i - 1) * 0.56),
      new THREE.Vector3(-2.3, 0.42 + i * 0.1, (i - 1) * 0.42),
    ]);
    voiture.add(new THREE.Mesh(
      new THREE.TubeGeometry(courbe, 40, 0.008, 3, false),
      new THREE.MeshBasicMaterial({ color: 0x9eeaf5, transparent: true, opacity: 0.45 })
    ));
  }

  // Phares LED effilés à l'avant.
  for (const cote of [-1, 1]) {
    const phare = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.05, 0.26),
      new THREE.MeshBasicMaterial({ color: 0xe8f6fb, transparent: true, opacity: 0.9 })
    );
    phare.position.set(1.98, 0.42, cote * 0.34);
    voiture.add(phare);
  }

  // Calandre Singleframe large, à l'avant.
  const calandre = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.3),
    new THREE.MeshBasicMaterial({ color: 0x67e8f9, wireframe: true, transparent: true, opacity: 0.5 })
  );
  calandre.position.set(2.04, 0.3, 0);
  calandre.rotation.y = Math.PI / 2;
  voiture.add(calandre);

  // Sideblades caractéristiques sur les flancs.
  for (const cote of [-1, 1]) {
    const blade = new THREE.LineSegments(
      new THREE.WireframeGeometry(new THREE.BoxGeometry(0.95, 0.16, 0.04)),
      ligne(0.4)
    );
    blade.position.set(-0.5, 0.62, cote * 0.57);
    voiture.add(blade);
  }

  // Diffuseur arrière à lames.
  for (let i = 0; i < 4; i += 1) {
    const lame = new THREE.LineSegments(
      new THREE.WireframeGeometry(new THREE.BoxGeometry(0.22, 0.12, 0.03)),
      ligne(0.4)
    );
    lame.position.set(-2.0, 0.2, (i - 1.5) * 0.24);
    voiture.add(lame);
  }

  // Prises d'air latérales sculptées devant les roues arrière.
  for (const cote of [-1, 1]) {
    const prise = new THREE.LineSegments(
      new THREE.WireframeGeometry(new THREE.BoxGeometry(0.5, 0.2, 0.06)),
      ligne(0.35)
    );
    prise.position.set(0.15, 0.42, cote * 0.56);
    voiture.add(prise);
  }

  // Traînées de vitesse derrière la voiture (soufflerie).
  const traineees = [];
  for (let i = 0; i < 5; i += 1) {
    const trainee = creerLigne(
      new THREE.Vector3(-2.2, 0.2 + i * 0.12, (i - 2) * 0.18),
      new THREE.Vector3(-5.4 - i * 0.5, 0.2 + i * 0.12, (i - 2) * 0.3),
      0x67e8f9, 0.18
    );
    voiture.add(trainee);
    traineees.push(trainee);
  }

  // Moteur V10 central suggéré par un noyau sarcelle translucide.
  const moteur = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.24, 1),
    new THREE.MeshBasicMaterial({ color: 0x14b8a6, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  moteur.position.set(-1.45, 0.55, 0);
  voiture.add(moteur);
  voiture.userData = { moteur, traineees };

  return voiture;
}

/* Formule 1 « Prost » des années 80/90 filaire : fuselage effilé, cockpit
   ouvert et casque, ailerons avant/arrière, quatre roues découvertes tenues
   par des suspensions. Nez vers +X. */
function creerFormule1() {
  const f1 = new THREE.Group();
  const ligne = (opacite = 0.55) => new THREE.LineBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: opacite });

  // Châssis fin et nez pointu.
  const chassis = new THREE.CapsuleGeometry(0.1, 1.5, 4, 8);
  chassis.rotateZ(Math.PI / 2);
  f1.add(new THREE.LineSegments(new THREE.WireframeGeometry(chassis), ligne(0.6)));
  const nez = new THREE.ConeGeometry(0.1, 0.7, 6);
  nez.rotateZ(-Math.PI / 2);
  nez.translate(1.2, 0, 0);
  f1.add(new THREE.LineSegments(new THREE.WireframeGeometry(nez), ligne(0.55)));

  // Cockpit ouvert et casque du pilote.
  const cockpit = new THREE.SphereGeometry(0.16, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  cockpit.translate(-0.15, 0.08, 0);
  f1.add(new THREE.LineSegments(new THREE.WireframeGeometry(cockpit), ligne(0.5)));
  const casque = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.11, 1),
    new THREE.MeshBasicMaterial({ color: 0x9eeaf5, transparent: true, opacity: 0.65 })
  );
  casque.position.set(-0.15, 0.24, 0);
  f1.add(casque);

  // Aileron avant multi-plans + dérives.
  for (let i = 0; i < 3; i += 1) {
    const plan = new THREE.LineSegments(
      new THREE.WireframeGeometry(new THREE.BoxGeometry(0.26 + i * 0.03, 0.03, 1.0 + i * 0.12)),
      ligne(0.5 - i * 0.08)
    );
    plan.position.set(1.42 + i * 0.06, 0.06 + i * 0.05, 0);
    f1.add(plan);
  }
  for (const cote of [-1, 1]) {
    const derive = new THREE.LineSegments(
      new THREE.WireframeGeometry(new THREE.BoxGeometry(0.24, 0.12, 0.03)),
      ligne(0.35)
    );
    derive.position.set(1.42, 0.1, cote * 0.56);
    f1.add(derive);
  }

  // Aileron arrière haut avec deux montants.
  const aileronAr = new THREE.LineSegments(
    new THREE.WireframeGeometry(new THREE.BoxGeometry(0.06, 0.32, 0.95)),
    ligne(0.55)
  );
  aileronAr.position.set(-1.3, 0.42, 0);
  f1.add(aileronAr);
  for (const cote of [-1, 1]) {
    const montant = new THREE.LineSegments(
      new THREE.WireframeGeometry(new THREE.BoxGeometry(0.05, 0.34, 0.03)),
      ligne(0.4)
    );
    montant.position.set(-1.28, 0.2, cote * 0.32);
    f1.add(montant);
  }

  // Sidepods le long du châssis.
  for (const cote of [-1, 1]) {
    const pod = new THREE.BoxGeometry(1.0, 0.24, 0.28);
    pod.translate(-0.35, 0.02, cote * 0.28);
    f1.add(new THREE.LineSegments(new THREE.WireframeGeometry(pod), ligne(0.42)));
  }

  // Quatre roues découvertes + suspensions.
  const roues = [];
  const essieux = [
    { x: 1.05, rayon: 0.24, largeur: 0.2 },
    { x: -1.0, rayon: 0.3, largeur: 0.3 },
  ];
  for (const { x, rayon, largeur } of essieux) {
    for (const cote of [-1, 1]) {
      const roue = new THREE.Group();
      const pneu = new THREE.CylinderGeometry(rayon, rayon, largeur, 12);
      pneu.rotateX(Math.PI / 2);
      roue.add(new THREE.LineSegments(new THREE.WireframeGeometry(pneu), ligne(0.5)));
      const jante = new THREE.Mesh(
        new THREE.TorusGeometry(rayon * 0.6, 0.02, 3, 12),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.75 })
      );
      jante.position.z = cote * largeur * 0.5;
      roue.add(jante);
      // Flancs du pneu slick.
      for (const flanc of [-1, 1]) {
        const cercle = new THREE.Mesh(
          new THREE.TorusGeometry(rayon * 0.82, 0.008, 3, 14),
          new THREE.MeshBasicMaterial({ color: 0x9eeaf5, transparent: true, opacity: 0.4 })
        );
        cercle.position.z = flanc * largeur * 0.5;
        roue.add(cercle);
      }
      roue.position.set(x, rayon, cote * 0.62);
      f1.add(roue);
      roues.push(roue);
      // Suspension : triangle fin entre le châssis et la roue.
      const suspension = creerLigne(
        new THREE.Vector3(x * 0.8, 0.1, 0),
        new THREE.Vector3(x, rayon, cote * 0.62),
        0x67e8f9, 0.3
      );
      f1.add(suspension);
      const suspension2 = creerLigne(
        new THREE.Vector3(x * 0.8, -0.05, 0),
        new THREE.Vector3(x, rayon * 0.7, cote * 0.62),
        0x67e8f9, 0.22
      );
      f1.add(suspension2);
    }
  }

  // Prise d'air moteur au-dessus du casque.
  const prise = new THREE.LineSegments(
    new THREE.WireframeGeometry(new THREE.BoxGeometry(0.34, 0.14, 0.2)),
    ligne(0.4)
  );
  prise.position.set(-0.5, 0.28, 0);
  f1.add(prise);

  // Cœur turbo V6 suggéré par une lueur sarcelle à l'arrière.
  const turbo = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.13, 1),
    new THREE.MeshBasicMaterial({ color: 0x14b8a6, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  turbo.position.set(-1.35, 0.22, 0);
  f1.add(turbo);

  f1.userData = { casque, roues, turbo };
  return f1;
}

export function initContact3D(canvas) {
  const base = creerScene(canvas, { camera: [0, 1.5, 9.5], cible: [0, 0.45, 0], fov: 36 });
  if (!base) return null;

  const voiture = creerSupercar();
  voiture.rotation.y = -0.62; // vue trois-quarts avant
  base.groupe.add(voiture);

  // Particules flottantes.
  const nombre = 140;
  const positions = new Float32Array(nombre * 3);
  for (let i = 0; i < nombre; i += 1) {
    positions[i * 3] = (Math.random() - 0.5) * 12;
    positions[i * 3 + 1] = Math.random() * 3.2 - 0.2;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 5;
  }
  const geoPart = new THREE.BufferGeometry();
  geoPart.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const particules = new THREE.Points(geoPart, new THREE.PointsMaterial({
    color: 0x9eeaf5, size: 0.045, transparent: true, opacity: 0.65, depthWrite: false,
  }));
  base.groupe.add(particules);

  const surface = canvas.closest(".class-links-col") || canvas;
  const controle = creerControle3D(canvas, base, { sensibilite: 0.009, rappel: 6, surface });

  // Halo lumineux sous le châssis (effet de sol).
  const halo = new THREE.Mesh(
    new THREE.CircleGeometry(1.5, 32),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.scale.y = 0.55;
  halo.position.y = 0.02;
  base.groupe.add(halo);

  base.definirAnimation(({ dt, temps, pointeur, lueur }) => {
    const { x: douxX, y: douxY, rotY, rotX, impulsion } = controle.avancer(dt, pointeur);
    voiture.rotation.y = -0.62 + rotY + douxX * 0.35;
    voiture.rotation.x = rotX - douxY * 0.15;
    voiture.position.y = 0.12 + Math.sin(temps * 0.8) * 0.04;
    voiture.scale.setScalar(1 + impulsion * 0.05);
    // Le cœur V10 respire.
    voiture.userData.moteur.scale.setScalar(1 + Math.sin(temps * 2.2) * 0.14);
    voiture.userData.moteur.material.opacity = 0.35 + Math.abs(Math.sin(temps * 1.8)) * 0.25;
    // Traînées de soufflerie qui s'estompent en glissant.
    voiture.userData.traineees.forEach((trainee, i) => {
      trainee.material.opacity = 0.08 + Math.abs(Math.sin(temps * 1.6 + i)) * 0.18;
      trainee.position.x = -Math.sin(temps * 1.2 + i) * 0.25;
    });
    halo.scale.set(1 + Math.sin(temps * 1.4) * 0.08, 1 + Math.sin(temps * 1.4) * 0.08, 1);
    halo.material.opacity = 0.08 + Math.abs(Math.sin(temps * 1.2)) * 0.06;
    particules.rotation.y = temps * 0.05;
    base.camera.position.x = douxX * 1.2;
    base.camera.position.y = 1.5 - douxY * 0.8;
    base.camera.position.z = 9.5 - impulsion * 0.8;
    base.camera.lookAt(0, 0.45, 0);
    lueur.position.set(douxX * 3, 2, 4);
    lueur.intensity = 24 + impulsion * 16;
  });
  suivreAccent(base);
  return base;
}
