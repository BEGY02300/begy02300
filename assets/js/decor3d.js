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
  const { sensibilite = 0.0085, rappel = 5.5, surTheme = null } = options;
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
    etat.glisse = true;
    idPointeur = e.pointerId;
    dernierX = e.clientX;
    dernierY = e.clientY;
    distance = 0;
    canvas.classList.add("is-dragging");
    canvas.setPointerCapture?.(e.pointerId);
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
    if (base.reduit) base.demarrer();
  };
  const terminer = (e) => {
    if (!etat.glisse) return;
    etat.glisse = false;
    canvas.classList.remove("is-dragging");
    if (idPointeur !== null) {
      try { canvas.releasePointerCapture?.(idPointeur); } catch { /* ignore */ }
    }
    idPointeur = null;
    if (distance < 6) etat.impulsion = 1;
  };

  window.addEventListener("pointermove", surPointerWindow, { passive: true });
  canvas.addEventListener("pointerdown", surDown, { passive: true });
  canvas.addEventListener("pointermove", surMove, { passive: true });
  canvas.addEventListener("pointerup", terminer, { passive: true });
  canvas.addEventListener("pointercancel", terminer, { passive: true });
  if (surTheme) {
    surTheme();
    window.addEventListener("begy:look", surTheme);
  }

  const detruireBase = base.detruire;
  base.detruire = () => {
    window.removeEventListener("pointermove", surPointerWindow);
    canvas.removeEventListener("pointerdown", surDown);
    canvas.removeEventListener("pointermove", surMove);
    canvas.removeEventListener("pointerup", terminer);
    canvas.removeEventListener("pointercancel", terminer);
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

/* Buste humain low poly filaire : tête, mâchoire, cou, épaules, noyaux
   internes translucides. Aucune texture, uniquement des primitives. */
function creerBuste(rayon = 1) {
  const buste = new THREE.Group();
  const fil = (geo, opacite = 0.5, couleur = 0x8be0f0) => new THREE.LineSegments(
    new THREE.WireframeGeometry(geo),
    new THREE.LineBasicMaterial({ color: couleur, transparent: true, opacity: opacite })
  );
  const voile = (geo, opacite = 0.06) => new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ color: 0x0a2a38, transparent: true, opacity: opacite, flatShading: true, roughness: 0.55, metalness: 0.25 })
  );

  // Silhouette humaine par révolution : poitrine, épaules, trapèzes, cou.
  const profil = [
    new THREE.Vector2(0.6, -0.55),
    new THREE.Vector2(0.8, -0.3),
    new THREE.Vector2(1.0, -0.05),
    new THREE.Vector2(1.12, 0.18),
    new THREE.Vector2(0.95, 0.34),
    new THREE.Vector2(0.55, 0.48),
    new THREE.Vector2(0.33, 0.65),
    new THREE.Vector2(0.28, 0.9),
  ];
  const geoBuste = new THREE.LatheGeometry(profil, 10);
  const busteFil = fil(geoBuste, 0.55);
  busteFil.scale.set(rayon, rayon, rayon * 0.62);
  buste.add(busteFil);
  const voileBuste = voile(geoBuste, 0.05);
  voileBuste.scale.set(rayon, rayon, rayon * 0.62);
  buste.add(voileBuste);

  // Tête ovoïde, mâchoire, nez.
  const tete = new THREE.Group();
  const geoTete = new THREE.IcosahedronGeometry(rayon * 0.55, 1);
  tete.add(fil(geoTete, 0.6), voile(geoTete));
  const menton = fil(new THREE.ConeGeometry(rayon * 0.34, rayon * 0.38, 6), 0.35);
  menton.position.y = -rayon * 0.44;
  menton.rotation.x = Math.PI;
  tete.add(menton);
  const nez = new THREE.Mesh(
    new THREE.ConeGeometry(rayon * 0.08, rayon * 0.2, 4),
    new THREE.MeshBasicMaterial({ color: 0x8be0f0, transparent: true, opacity: 0.7 })
  );
  nez.position.set(0, -rayon * 0.04, rayon * 0.52);
  nez.rotation.x = Math.PI / 2;
  tete.add(nez);
  tete.position.y = rayon * 1.45;
  buste.add(tete);

  // Noyau interne bleu sarcelle translucide (tête + poitrine).
  const noyauTete = new THREE.Mesh(
    new THREE.IcosahedronGeometry(rayon * 0.4, 1),
    new THREE.MeshBasicMaterial({ color: 0x14b8a6, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  noyauTete.position.copy(tete.position);
  const noyauPoitrine = new THREE.Mesh(
    new THREE.IcosahedronGeometry(rayon * 0.5, 1),
    new THREE.MeshBasicMaterial({ color: 0x0d9488, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  noyauPoitrine.position.y = rayon * 0.28;
  buste.add(noyauTete, noyauPoitrine);

  buste.userData = { tete, noyauTete, noyauPoitrine };
  return buste;
}

/* --------------------------------------------------------------------------
   3. Hero Banner : buste humain filaire, anneaux orbitaux autour de la tête
   et des épaules, éclats géométriques, particules et grille au sol.
   -------------------------------------------------------------------------- */
export function initHero3D(canvas) {
  const base = creerScene(canvas, { camera: [0, 1.2, 16], cible: [0, 0.4, 0], fov: 38 });
  if (!base) return null;

  const buste = creerBuste(2.1);
  base.groupe.add(buste);

  // Anneaux orbitaux fins autour de la tête et des épaules.
  const anneaux = [];
  for (let i = 0; i < 3; i += 1) {
    const anneau = new THREE.Mesh(
      new THREE.TorusGeometry(2.1 + i * 0.55, 0.012, 4, 140),
      new THREE.MeshBasicMaterial({ color: i % 2 ? 0x67e8f9 : 0x9eeaf5, transparent: true, opacity: 0.32 })
    );
    anneau.rotation.set(Math.PI * (0.3 + i * 0.16), i * 0.7, Math.PI * 0.08 * i);
    anneau.position.y = 1.2 + i * 0.3;
    base.groupe.add(anneau);
    anneaux.push(anneau);
  }

  // Cubes, diamants et formes en fil de fer flottants.
  const eclats = [];
  const formes = [
    () => new THREE.BoxGeometry(0.3, 0.3, 0.3),
    () => new THREE.OctahedronGeometry(0.22, 0),
    () => new THREE.TetrahedronGeometry(0.24),
    () => new THREE.TorusGeometry(0.16, 0.03, 3, 8),
  ];
  for (let i = 0; i < 7; i += 1) {
    const eclat = new THREE.LineSegments(
      new THREE.WireframeGeometry(formes[i % formes.length]()),
      new THREE.LineBasicMaterial({ color: 0x9eeaf5, transparent: true, opacity: 0.5 })
    );
    eclat.userData = { angle: (i / 7) * Math.PI * 2, rayon: 3.2 + (i % 3) * 0.7, vitesse: 0.04 + i * 0.008, hauteur: (i % 2 ? 1 : -1) * (0.8 + i * 0.2) };
    base.groupe.add(eclat);
    eclats.push(eclat);
  }

  // Particules de poussière cyan.
  const nombre = 260;
  const positions = new Float32Array(nombre * 3);
  for (let i = 0; i < nombre; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const b = Math.acos(2 * Math.random() - 1);
    const r = 3 + Math.random() * 5;
    positions[i * 3] = Math.sin(b) * Math.cos(a) * r;
    positions[i * 3 + 1] = Math.cos(b) * r * 0.7;
    positions[i * 3 + 2] = Math.sin(b) * Math.sin(a) * r * 0.6;
  }
  const geoP = new THREE.BufferGeometry();
  geoP.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const particules = new THREE.Points(geoP, new THREE.PointsMaterial({ color: 0x67e8f9, size: 0.05, transparent: true, opacity: 0.7, depthWrite: false }));
  base.groupe.add(particules);

  // Grille au sol en perspective.
  const sol = new THREE.GridHelper(60, 40, 0x155e6e, 0x0b2d38);
  sol.position.y = -3.4;
  sol.material.transparent = true;
  sol.material.opacity = 0.3;
  base.groupe.add(sol);

  // Éclairage de contour studio.
  const contourGauche = new THREE.DirectionalLight(0x22d3ee, 1.6);
  contourGauche.position.set(-8, 4, 6);
  const contourDroit = new THREE.DirectionalLight(0x9eeaf5, 1.2);
  contourDroit.position.set(8, 2, -4);
  const contreJour = new THREE.DirectionalLight(0x0e7490, 1.4);
  contreJour.position.set(0, -2, -8);
  base.scene.add(contourGauche, contourDroit, contreJour);

  const controle = creerControle3D(canvas, base, { sensibilite: 0.009, rappel: 6 });

  base.definirAnimation(({ dt, temps, pointeur, defilement, lueur }) => {
    // Sous 1024 px, la grille passe en une colonne : buste compact au-dessus du titre.
    const compact = window.innerWidth <= 1024 || base.camera.aspect < 1.15;
    const demiLargeur = 16 * Math.tan((38 * Math.PI) / 360) * base.camera.aspect;
    const busteX = compact ? 0 : demiLargeur * 0.42;
    const echelle = compact ? 0.62 : Math.min(1, Math.max(0.78, base.camera.aspect / 1.85));
    const { x: douxX, y: douxY, rotY, rotX, impulsion } = controle.avancer(dt, pointeur);

    buste.position.set(busteX, compact ? 0.6 : 0.2, 0);
    buste.scale.setScalar(echelle * (1 + impulsion * 0.05));
    buste.rotation.y = temps * 0.15 + rotY + douxX * 0.4;
    buste.rotation.x = rotX - douxY * 0.2;

    // La tête suit plus franchement le pointeur (effet de regard).
    buste.userData.tete.rotation.y = douxX * 0.35;
    buste.userData.tete.rotation.x = -douxY * 0.22;

    // Noyaux internes pulsants.
    const pulsation = 1 + Math.sin(temps * 1.6) * 0.08 + impulsion * 0.2;
    buste.userData.noyauTete.scale.setScalar(pulsation);
    buste.userData.noyauPoitrine.scale.setScalar(pulsation * 1.05);

    anneaux.forEach((anneau, i) => {
      anneau.rotation.z += dt * (0.08 + i * 0.05) * (1 + impulsion);
      anneau.rotation.y += dt * 0.04;
      anneau.position.x = busteX;
      anneau.scale.setScalar(echelle);
    });

    eclats.forEach((eclat) => {
      const d = eclat.userData;
      d.angle += dt * d.vitesse * (1 + impulsion * 2.5);
      eclat.position.set(
        busteX + Math.cos(d.angle) * d.rayon * echelle,
        d.hauteur * echelle + Math.sin(temps * 0.6 + d.angle) * 0.3,
        Math.sin(d.angle) * d.rayon * 0.5 * echelle
      );
      eclat.rotation.x += dt * 0.4;
      eclat.rotation.y += dt * 0.3;
    });

    particules.rotation.y = temps * 0.03;
    base.camera.position.x = douxX * 2.2;
    base.camera.position.y = 1.2 - douxY * 1.4;
    base.camera.position.z = 16 - impulsion * 1.2;
    base.camera.lookAt(0, compact ? 1.1 : 0.4, 0);
    lueur.position.set(busteX + douxX * 4, 2.5 - douxY * 3, 6);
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

  const sol = new THREE.GridHelper(60, 40, 0x155e6e, 0x0b2d38);
  sol.position.set(0, -2.5, -1);
  sol.material.transparent = true;
  sol.material.opacity = 0.24;
  base.groupe.add(sol);

  const buste = creerBuste(2.0);
  base.groupe.add(buste);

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
    const cibleX = (Math.max(0, Math.min(1, p)) - 0.5) * demiLargeur * 1.15;
    posX += (cibleX - posX) * Math.min(1, (dt || 0.016) * 8);

    const { x: douxX, y: douxY, rotY, rotX, impulsion } = controle.avancer(dt, pointeur);
    const survol = pointeur.actif || controle.etat.glisse ? 1 : 0;
    // Buste humain filaire : suit le pointeur, respire, noyaux pulsés.
    buste.position.set(posX + douxX * 0.9, -0.5 + Math.sin(temps * 0.8) * 0.18 - douxY * 0.3, 0.4 + survol * 0.5);
    buste.rotation.y = temps * 0.35 + rotY + douxX * 0.8;
    buste.rotation.x = -0.2 + rotX - douxY * 0.45;
    buste.scale.setScalar(Math.max(0.75, Math.min(1.05, base.camera.aspect / 4.5)) * (1 + impulsion * 0.12));
    buste.userData.tete.rotation.y = douxX * 0.35;
    buste.userData.tete.rotation.x = -douxY * 0.22;
    const pulsation = 1 + Math.sin(temps * 1.6) * 0.08 + impulsion * 0.2;
    buste.userData.noyauTete.scale.setScalar(pulsation);
    buste.userData.noyauPoitrine.scale.setScalar(pulsation * 1.05);

    const arr = attrFlux.array;
    const portee = Math.max(4, demiLargeur * 0.92);
    for (let i = 0; i < nombre; i += 1) {
      const m = phases[i];
      const x = m.t * portee;
      const dist = Math.exp(-Math.pow((x - buste.position.x) / 3.2, 2));
      const ang = m.t * Math.PI * 3 - temps * 1.6;
      arr[i * 3] = x;
      arr[i * 3 + 1] = Math.sin(ang) * (0.25 + dist * 0.65) * m.brin + m.offset;
      arr[i * 3 + 2] = Math.cos(ang) * (0.6 + dist * 1.1) * m.brin;
    }
    attrFlux.needsUpdate = true;

    base.camera.position.x = douxX * 2.8;
    base.camera.position.y = 2.1 - douxY * 1.2;
    base.camera.position.z = 22 - survol * 1.2 - impulsion * 1.5;
    base.camera.lookAt(buste.position.x * 0.25, 0, 0);
    lueur.position.set(buste.position.x, 2, 5);
    lueur.intensity = 24 + survol * 16 + impulsion * 20;
  });
  return base;
}

/* --------------------------------------------------------------------------
   5. Contact : motif orbital géodésique dans la carte Comptes, manipulable
   au glisser-déposer et réactif au survol et au clic.
   -------------------------------------------------------------------------- */
/* Panneau de texte généré à la volée (canvas 2D → texture) : aucun fichier
   d'image externe, utilisé pour les écrans / logos du masque cyberpunk. */
function creerPanneauTexte(texte, couleur = "#22d3ee", largeur = 256) {
  const canvasTexte = document.createElement("canvas");
  canvasTexte.width = largeur;
  canvasTexte.height = 64;
  const ctx = canvasTexte.getContext("2d");
  if (!ctx) return null;
  ctx.clearRect(0, 0, largeur, 64);
  ctx.font = "bold 26px 'JetBrains Mono', monospace";
  ctx.fillStyle = couleur;
  ctx.textBaseline = "middle";
  ctx.fillText(texte, 12, 32);
  ctx.globalAlpha = 0.45;
  ctx.strokeStyle = couleur;
  ctx.strokeRect(3, 3, largeur - 6, 58);
  const texture = new THREE.CanvasTexture(canvasTexte);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 0.375),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
  );
}

/* Masque horrifique cyberpunk : crâne filaire, orbites creuses aux pupilles
   néon, mâchoire dentée, câbles lumineux et panneaux de texte flottants. */
function creerMasqueCyberpunk(rayon = 1) {
  const groupe = new THREE.Group();

  const geoCrane = new THREE.IcosahedronGeometry(rayon, 1);
  groupe.add(new THREE.LineSegments(
    new THREE.WireframeGeometry(geoCrane),
    new THREE.LineBasicMaterial({ color: 0x9eeaf5, transparent: true, opacity: 0.5 })
  ));
  groupe.add(new THREE.Mesh(
    geoCrane,
    new THREE.MeshStandardMaterial({ color: 0x081722, transparent: true, opacity: 0.72, flatShading: true, roughness: 0.92, metalness: 0.05 })
  ));

  // Mâchoire ouverte.
  const geoMacho = new THREE.ConeGeometry(rayon * 0.55, rayon * 0.8, 5);
  const machoire = new THREE.LineSegments(
    new THREE.WireframeGeometry(geoMacho),
    new THREE.LineBasicMaterial({ color: 0x9eeaf5, transparent: true, opacity: 0.38 })
  );
  machoire.position.y = -rayon * 0.9;
  machoire.rotation.x = Math.PI;
  machoire.material.opacity = 0.5;
  groupe.add(machoire);

  // Orbites creuses + pupilles néon.
  const pupilles = [];
  for (const cote of [-1, 1]) {
    const orbite = new THREE.Mesh(
      new THREE.SphereGeometry(rayon * 0.2, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0x12030a })
    );
    orbite.position.set(cote * rayon * 0.32, rayon * 0.12, rayon * 0.84);
    const pupille = new THREE.Mesh(
      new THREE.SphereGeometry(rayon * 0.065, 6, 4),
      new THREE.MeshBasicMaterial({ color: 0xff2d6f })
    );
    pupille.position.set(cote * rayon * 0.3, rayon * 0.1, rayon * 0.99);
    groupe.add(orbite, pupille);
    pupilles.push(pupille);
  }

  // Bouche béante + dents.
  const bouche = new THREE.Mesh(
    new THREE.BoxGeometry(rayon * 0.5, rayon * 0.2, rayon * 0.08),
    new THREE.MeshBasicMaterial({ color: 0x05010a })
  );
  bouche.position.set(0, -rayon * 0.42, rayon * 0.88);
  groupe.add(bouche);
  for (let i = 0; i < 6; i += 1) {
    const dent = new THREE.Mesh(
      new THREE.ConeGeometry(rayon * 0.028, rayon * 0.1, 3),
      new THREE.MeshBasicMaterial({ color: 0xd8eef5 })
    );
    dent.position.set((i / 5 - 0.5) * rayon * 0.44, -rayon * 0.42 + (i % 2 ? -1 : 1) * rayon * 0.08, rayon * 0.93);
    dent.rotation.x = i % 2 ? 0 : Math.PI;
    groupe.add(dent);
  }

  // Câbles néon sortant du crâne.
  const cables = [];
  const couleursCables = [0x22d3ee, 0xff2d6f, 0x8b5cf6];
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2;
    const points = [
      new THREE.Vector3(Math.cos(angle) * rayon * 0.8, rayon * 0.5, Math.sin(angle) * rayon * 0.3),
      new THREE.Vector3(Math.cos(angle) * rayon * 1.5, rayon * 0.95 + i * 0.1, Math.sin(angle) * rayon * 0.7),
      new THREE.Vector3(Math.cos(angle) * rayon * 2.1, rayon * 0.3 + i * 0.15, Math.sin(angle) * rayon * 1.1),
    ];
    const cable = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 16, rayon * 0.012, 4, false),
      new THREE.MeshBasicMaterial({ color: couleursCables[i % 3], transparent: true, opacity: 0.7 })
    );
    groupe.add(cable);
    cables.push(cable);
  }

  // Panneaux de texte / logos flottants.
  const panneaux = [];
  const textes = [["SYS.ERR", "#ff2d6f"], ["BEGY02300", "#22d3ee"], ["0xDEAD", "#ff4d4d"], ["NEURAL.LINK", "#8b5cf6"]];
  textes.forEach(([texte, couleur], i) => {
    const panneau = creerPanneauTexte(texte, couleur);
    if (!panneau) return;
    panneau.userData = { angle: (i / textes.length) * Math.PI * 2 + 0.6, rayon: rayon * 2.3, hauteur: (i % 2 ? 1 : -1) * rayon * 0.8 };
    groupe.add(panneau);
    panneaux.push(panneau);
  });

  groupe.userData = { cables, panneaux, pupilles };
  return groupe;
}

export function initContact3D(canvas) {
  const base = creerScene(canvas, { camera: [0, 1.9, 10.6], cible: [0, 0.35, 0], fov: 36 });
  if (!base) return null;

  const motif = creerMotifOrbital(1.6, { anneaux: 2, particules: 160, eclats: 3 });
  motif.position.y = -0.3;
  base.groupe.add(motif);

  // Visage horrifique cyberpunk en arrière-plan, derrière le motif.
  const masque = creerMasqueCyberpunk(2.4);
  masque.position.set(0, 1.2, -2.6);
  base.groupe.add(masque);

  // Sol technique en perspective : ancre le motif sans l'enfermer.
  const sol = new THREE.GridHelper(54, 36, 0x155e6e, 0x0b2d38);
  sol.position.set(0, -2.3, -1);
  sol.material.transparent = true;
  sol.material.opacity = 0.3;
  base.groupe.add(sol);

  const controle = creerControle3D(canvas, base, { sensibilite: 0.009, rappel: 6 });

  base.definirAnimation(({ dt, temps, pointeur, defilement, lueur }) => {
    const { x: douxX, y: douxY, rotY, rotX, impulsion } = controle.avancer(dt, pointeur);
    const survol = pointeur.actif || controle.etat.glisse ? 1 : 0;
    motif.userData.animer(dt, temps, 0.5 + defilement * 0.8 + survol * 1.2 + impulsion * 3);
    motif.rotation.y = Math.sin(temps * 0.25) * 0.18 + rotY + douxX * 0.55;
    motif.rotation.x = rotX - douxY * 0.35;
    motif.position.y = -0.3 + Math.sin(temps * 0.6) * 0.12;
    motif.scale.setScalar(1 + impulsion * 0.08);

    // Masque d'arrière-plan : respiration lente, câbles qui ondulent,
    // pupilles clignotantes et panneaux qui font face au visiteur.
    masque.rotation.y = Math.sin(temps * 0.18) * 0.2 + douxX * 0.15;
    masque.rotation.x = Math.sin(temps * 0.24) * 0.05 - douxY * 0.1;
    masque.position.y = 1.2 + Math.sin(temps * 0.35) * 0.08;
    masque.userData.pupilles.forEach((pupille, i) => {
      pupille.scale.setScalar(1 + Math.abs(Math.sin(temps * 2.4 + i * 1.7)) * 0.45);
      pupille.material.color.setHex(Math.sin(temps * 0.7 + i) > 0.6 ? 0x22d3ee : 0xff2d6f);
    });
    masque.userData.cables.forEach((cable, i) => {
      cable.rotation.y = Math.sin(temps * 0.4 + i) * 0.12;
    });
    masque.userData.panneaux.forEach((panneau, i) => {
      const d = panneau.userData;
      const angle = d.angle + temps * 0.12;
      panneau.position.set(Math.cos(angle) * d.rayon, d.hauteur + Math.sin(temps * 0.5 + i) * 0.2, Math.sin(angle) * d.rayon * 0.5 - 1);
      panneau.lookAt(base.camera.position);
      panneau.material.opacity = 0.5 + Math.abs(Math.sin(temps * 1.1 + i)) * 0.4;
    });

    base.camera.position.x = douxX * 1.4;
    base.camera.position.y = 1.9 - douxY * 0.9;
    base.camera.position.z = 10.6 - impulsion * 0.9;
    base.camera.lookAt(0, 0.35, 0);
    lueur.position.set(douxX * 4, 2.4 - douxY * 2, 5);
    lueur.intensity = 24 + impulsion * 18;
  });
  return base;
}
