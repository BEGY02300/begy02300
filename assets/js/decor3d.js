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
export function initFrise(canvas) {
  const base = creerScene(canvas, { camera: [0, 3.2, 28], cible: [0, 0, 0], fov: 18 });
  if (!base) return null;

  // Sol technique en perspective : ancre la profondeur sans écraser la scène.
  const sol = new THREE.GridHelper(64, 44, 0x155e6e, 0x0b2d38);
  sol.position.set(0, -3.5, -1);
  sol.material.transparent = true;
  sol.material.opacity = 0.28;
  base.groupe.add(sol);

  // Deux motifs orbitaux placés à des profondeurs opposées.
  const motifs = [];
  for (let i = 0; i < 2; i += 1) {
    const motif = creerMotifOrbital(1.65, { anneaux: 2, particules: 110, eclats: 4 });
    motif.userData.vitesse = 0.9 + i * 0.25;
    motif.userData.zBase = i === 0 ? -2.2 : 1.8;
    motif.position.set(i === 0 ? -10 : 10, i === 0 ? -0.2 : 0.2, motif.userData.zBase);
    base.groupe.add(motif);
    motifs.push(motif);
  }

  // Nexus central 3D : cristal + deux anneaux gyroscopiques inclinés.
  const nexus = new THREE.Group();
  const cristalCentral = creerCristal(0.85);
  nexus.add(cristalCentral);
  const anneauxNexus = [];
  for (let i = 0; i < 2; i += 1) {
    const anneau = new THREE.Mesh(
      new THREE.TorusGeometry(1.75 + i * 0.65, 0.022, 4, 96),
      new THREE.MeshBasicMaterial({ color: i ? 0x67e8f9 : 0x9eeaf5, transparent: true, opacity: i ? 0.48 : 0.34 })
    );
    anneau.rotation.set(0.6 + i * 0.7, i * 0.9, 0.3);
    nexus.add(anneau);
    anneauxNexus.push(anneau);
  }
  base.groupe.add(nexus);

  // Onde 3D en double hélice reliant les deux motifs à travers la profondeur.
  const nombre = 260;
  const positions = new Float32Array(nombre * 3);
  const metaOnde = Array.from({ length: nombre }, (_, i) => ({
    t: (i / (nombre - 1)) * 2 - 1,
    brin: i % 2 ? 1 : -1,
    dispersion: (Math.random() - 0.5) * 0.32,
  }));
  const geoOnde = new THREE.BufferGeometry();
  const attrOnde = new THREE.BufferAttribute(positions, 3);
  geoOnde.setAttribute("position", attrOnde);
  const matOnde = new THREE.PointsMaterial({
    color: 0x9eeaf5, size: 0.14, transparent: true, opacity: 0.82, depthWrite: false,
  });
  const onde = new THREE.Points(geoOnde, matOnde);
  base.groupe.add(onde);

  // Satellites polyédriques flottants à différentes profondeurs.
  const satellites = [];
  for (let i = 0; i < 6; i += 1) {
    const geo = i % 2 ? new THREE.OctahedronGeometry(0.2, 0) : new THREE.BoxGeometry(0.26, 0.26, 0.26);
    const sat = new THREE.LineSegments(
      new THREE.WireframeGeometry(geo),
      new THREE.LineBasicMaterial({ color: 0x9eeaf5, transparent: true, opacity: 0.65 })
    );
    sat.userData = {
      phase: i * 1.15,
      rx: 0.42 + (i % 3) * 0.22,
      zBase: -3.5 + i * 1.35,
      yBase: (i % 2 ? 1 : -1) * (0.8 + (i % 3) * 0.45),
    };
    base.groupe.add(sat);
    satellites.push(sat);
  }

  const appliquerTheme = () => {
    const clair = document.documentElement.getAttribute("data-theme") === "light";
    matOnde.color.set(clair ? 0x0369a1 : 0x9eeaf5);
    anneauxNexus.forEach((a, i) => a.material.color.set(clair ? 0x0891b2 : (i ? 0x67e8f9 : 0x9eeaf5)));
    satellites.forEach((s) => s.material.color.set(clair ? 0x0e7490 : 0x9eeaf5));
  };
  const controle = creerControle3D(canvas, base, { surTheme: appliquerTheme });

  let dernierAspect = 0;
  let ecart = 10;
  let echelle = 1;
  base.definirAnimation(({ dt, temps, pointeur, defilement, lueur }) => {
    if (base.camera.aspect !== dernierAspect) {
      dernierAspect = base.camera.aspect;
      const demiLargeur = 28 * Math.tan((18 * Math.PI) / 360) * dernierAspect;
      ecart = Math.max(3.6, Math.min(12.2, demiLargeur * 0.56));
      echelle = Math.max(0.58, Math.min(1, dernierAspect / 4.2));
      motifs.forEach((motif, i) => {
        motif.position.x = i === 0 ? -ecart : ecart;
        motif.scale.setScalar(echelle);
      });
      nexus.scale.setScalar(Math.max(0.68, echelle));
    }

    const { x: douxX, y: douxY, rotY, rotX, impulsion } = controle.avancer(dt, pointeur);
    const survol = pointeur.actif || controle.etat.glisse ? 1 : 0;
    const boost = survol * 1.8 + impulsion * 3.2 + defilement * 0.9;

    motifs.forEach((motif, i) => {
      motif.userData.animer(dt, temps, boost);
      const sens = i === 0 ? 1 : -1;
      motif.rotation.y = sens * temps * 0.3 + douxX * 0.75 * sens + rotY * sens + defilement * 1.2 * sens;
      motif.rotation.x = -0.25 + Math.sin(temps * 0.55 + i) * 0.18 - douxY * 0.45 + rotX;
      motif.position.y = (i === 0 ? -0.2 : 0.2) + Math.sin(temps * 0.8 + i * 1.7) * 0.35 + douxY * 0.45 * sens;
      motif.position.z = motif.userData.zBase + Math.cos(temps * 0.5 + i * 2) * 0.8 + survol * 0.6;
    });

    // Nexus central : rotation 3D multi-axes et léger rebond au clic/survol.
    nexus.rotation.y = temps * 0.35 + douxX * 0.9 + rotY + defilement * 1.6;
    nexus.rotation.x = -douxY * 0.5 + rotX + Math.sin(temps * 0.45) * 0.2;
    nexus.position.y = Math.sin(temps * 0.9) * 0.25 - douxY * 0.35;
    cristalCentral.rotation.y -= dt * (0.8 + boost * 0.6);
    cristalCentral.rotation.z += dt * 0.4;
    anneauxNexus.forEach((a, i) => {
      a.rotation.x += dt * (i ? -0.55 : 0.7) * (1 + boost * 0.5);
      a.rotation.y += dt * (i ? 0.6 : -0.45) * (1 + boost * 0.5);
    });

    // Onde 3D animée : s'incline et ondule vers le pointeur.
    const arr = attrOnde.array;
    const amp = (0.75 + survol * 0.45 + impulsion * 0.8) * Math.max(0.65, echelle);
    for (let i = 0; i < nombre; i += 1) {
      const m = metaOnde[i];
      const x = m.t * ecart * 1.12;
      const angle = m.t * Math.PI * 2.2 - temps * (1.4 + survol * 0.8) + defilement * 4;
      const proximite = Math.max(0, 1 - Math.abs(m.t - douxX) * 1.5);
      arr[i * 3] = x;
      arr[i * 3 + 1] = Math.sin(angle) * amp * m.brin * 0.65 - douxY * proximite * 1.4 + m.dispersion;
      arr[i * 3 + 2] = Math.cos(angle) * 1.8 * m.brin + m.dispersion * 2;
    }
    attrOnde.needsUpdate = true;
    matOnde.size = 0.13 + survol * 0.05 + impulsion * 0.06;

    satellites.forEach((sat) => {
      const d = sat.userData;
      const a = temps * 0.28 + d.phase + defilement * 2;
      sat.position.set(
        Math.sin(a) * ecart * d.rx,
        d.yBase + Math.cos(temps * 0.9 + d.phase) * 0.4 - douxY * 0.6,
        d.zBase + Math.cos(a) * 1.6
      );
      sat.rotation.x += dt * (0.6 + boost * 0.4);
      sat.rotation.y += dt * (0.8 + boost * 0.4);
    });

    // Orbite réelle de la caméra + lumière qui suit le curseur pour révéler les volumes.
    base.camera.position.x = douxX * 5.2;
    base.camera.position.y = 3.2 - douxY * 2.1 + (defilement - 0.5) * 2.4;
    base.camera.position.z = 28 - survol * 1.4 - impulsion * 2.0;
    base.camera.lookAt(douxX * 1.1, -douxY * 0.35, 0);
    lueur.position.set(douxX * ecart, 2.2 - douxY * 3, 6);
    lueur.intensity = 26 + survol * 18 + impulsion * 24;
  });
  return base;
}

/* --------------------------------------------------------------------------
   3. Hero Banner : grand motif orbital, sol en perspective et éclats en
   orbite. Le cœur de la scène est à droite, manipulable au glisser-déposer,
   réactif au survol et au clic.
   -------------------------------------------------------------------------- */
export function initHero3D(canvas) {
  const base = creerScene(canvas, { camera: [0, 1.2, 16], cible: [0, 0.4, 0], fov: 38 });
  if (!base) return null;

  const motif = creerMotifOrbital(3.1, { anneaux: 3, particules: 420, eclats: 3 });
  motif.position.set(4.8, 0.6, 0);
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

  const controle = creerControle3D(canvas, base, { sensibilite: 0.009, rappel: 6 });

  base.definirAnimation(({ dt, temps, pointeur, defilement, lueur }) => {
    // Sous 1024 px, la grille passe en une colonne : motif compact centré au-dessus du titre.
    // Sur grand écran, la caméra reste droite et le motif est décalé dans le tiers droit (~72 %).
    const compact = window.innerWidth <= 1024 || base.camera.aspect < 1.15;
    const demiLargeur = 16 * Math.tan((38 * Math.PI) / 360) * base.camera.aspect;
    const motifX = compact ? 0 : demiLargeur * 0.44;
    const echelle = compact ? 0.62 : Math.min(1, Math.max(0.76, base.camera.aspect / 1.85));
    const { x: douxX, y: douxY, rotY, rotX, impulsion } = controle.avancer(dt, pointeur);
    const boost = 0.4 + defilement * 0.8 + (pointeur.actif || controle.etat.glisse ? 1.1 : 0) + impulsion * 3.2;

    motif.userData.animer(dt, temps, boost);
    motif.scale.setScalar(echelle * (1 + impulsion * 0.06));
    motif.position.set(
      motifX,
      (compact ? 1.5 : 0.6) + Math.sin(temps * 0.4) * 0.15 - douxY * 0.25,
      0
    );
    motif.rotation.y = rotY + douxX * 0.55;
    motif.rotation.x = rotX - douxY * 0.35;
    orbites.forEach((eclat) => {
      const d = eclat.userData;
      d.angle += dt * d.vitesse * (1 + impulsion * 2.5);
      eclat.position.set(
        motifX + Math.cos(d.angle) * d.rayon * echelle,
        d.hauteur * echelle + Math.sin(temps * 0.6 + d.angle) * 0.3,
        Math.sin(d.angle) * d.rayon * 0.55 * echelle
      );
      eclat.rotation.x += dt * 0.4;
      eclat.rotation.y += dt * 0.3;
    });
    base.camera.position.x = douxX * 2.2;
    base.camera.position.y = 1.2 - douxY * 1.4;
    base.camera.position.z = 16 - impulsion * 1.2;
    base.camera.lookAt(0, compact ? 1.1 : 0.4, 0);
    lueur.position.set(motifX + douxX * 4, 2.5 - douxY * 3, 6);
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

  const motif = creerMotifOrbital(1.65, { anneaux: 2, particules: 140, eclats: 4 });
  base.groupe.add(motif);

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
    const boost = 0.7 + survol * 1.6 + impulsion * 3 + defilement;

    motif.userData.animer(dt, temps, boost);
    motif.position.set(posX + douxX * 0.9, Math.sin(temps * 0.8) * 0.18 - douxY * 0.3, 0.4 + survol * 0.5);
    motif.rotation.y = temps * 0.35 + rotY + douxX * 0.8;
    motif.rotation.x = -0.2 + rotX - douxY * 0.45;
    motif.scale.setScalar(Math.max(0.75, Math.min(1.05, base.camera.aspect / 4.5)) * (1 + impulsion * 0.12));

    const arr = attrFlux.array;
    const portee = Math.max(4, demiLargeur * 0.92);
    for (let i = 0; i < nombre; i += 1) {
      const m = phases[i];
      const x = m.t * portee;
      const dist = Math.exp(-Math.pow((x - motif.position.x) / 3.2, 2));
      const ang = m.t * Math.PI * 3 - temps * 1.6;
      arr[i * 3] = x;
      arr[i * 3 + 1] = Math.sin(ang) * (0.25 + dist * 0.65) * m.brin + m.offset;
      arr[i * 3 + 2] = Math.cos(ang) * (0.6 + dist * 1.1) * m.brin;
    }
    attrFlux.needsUpdate = true;

    base.camera.position.x = douxX * 2.8;
    base.camera.position.y = 2.1 - douxY * 1.2;
    base.camera.position.z = 22 - survol * 1.2 - impulsion * 1.5;
    base.camera.lookAt(motif.position.x * 0.25, 0, 0);
    lueur.position.set(motif.position.x, 2, 5);
    lueur.intensity = 24 + survol * 16 + impulsion * 20;
  });
  return base;
}

/* --------------------------------------------------------------------------
   5. Contact : motif orbital géodésique dans la carte Comptes, manipulable
   au glisser-déposer et réactif au survol et au clic.
   -------------------------------------------------------------------------- */
export function initContact3D(canvas) {
  const base = creerScene(canvas, { camera: [0, 1.9, 10.6], cible: [0, 0.35, 0], fov: 36 });
  if (!base) return null;

  const motif = creerMotifOrbital(2.0, { anneaux: 3, particules: 220, eclats: 5 });
  motif.position.y = 0.4;
  base.groupe.add(motif);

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
    motif.position.y = 0.4 + Math.sin(temps * 0.6) * 0.12;
    motif.scale.setScalar(1 + impulsion * 0.08);
    base.camera.position.x = douxX * 1.4;
    base.camera.position.y = 1.9 - douxY * 0.9;
    base.camera.position.z = 10.6 - impulsion * 0.9;
    base.camera.lookAt(0, 0.35, 0);
    lueur.position.set(douxX * 4, 2.4 - douxY * 2, 5);
    lueur.intensity = 24 + impulsion * 18;
  });
  return base;
}
