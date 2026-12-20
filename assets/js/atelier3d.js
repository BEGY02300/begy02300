/* ==========================================================================
   Atelier low poly - Auguste (BEGY02300)
   --------------------------------------------------------------------------
   Diorama animé du pied de page : une voiture roule sur une piste en boucle
   et un avion décrit une trajectoire courbe au-dessus. Facettes visibles
   (flat shading), palette sobre, aucun mouvement rectiligne.
   Three.js vendorisé, chargé à la demande : rien n'est téléchargé tant que
   la bande d'atelier n'approche pas de l'écran. Pixel ratio plafonné à 2,
   scène simplifiée sur petit écran, boucle coupée quand l'onglet est caché
   ou que la bande sort de l'écran.
   ========================================================================== */

import * as THREE from "./vendor/three.module.js";

const PALETTE = {
  sol: 0x0e1d2b,
  piste: 0x16283a,
  cyan: 0x22d3ee,
  acier: 0x93b3c6,
  clair: 0xe8f6fb,
  phare: 0xffd08a,
  sombre: 0x070d14,
};

export function initAtelier3D(canvas) {
  if (!canvas) return null;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
  } catch {
    return null;
  }
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);
  camera.position.set(0, 4.2, 15);
  camera.lookAt(0, 0.8, 0);

  const mat = (couleur, options = {}) => new THREE.MeshStandardMaterial({
    color: couleur, flatShading: true, roughness: 0.82, metalness: 0.08, ...options,
  });

  scene.add(new THREE.HemisphereLight(0xbfe9ff, 0x081018, 1.05));
  const soleil = new THREE.DirectionalLight(0xffffff, 1.25);
  soleil.position.set(-6, 9, 7);
  scene.add(soleil);
  const lueur = new THREE.PointLight(PALETTE.cyan, 26, 42, 2);
  lueur.position.set(6, 2.5, 5);
  scene.add(lueur);

  /* ---------- Sol facetté ---------- */
  const solGeo = new THREE.PlaneGeometry(70, 34, 16, 8);
  solGeo.rotateX(-Math.PI / 2);
  const positionsSol = solGeo.attributes.position;
  for (let i = 0; i < positionsSol.count; i += 1) {
    const x = positionsSol.getX(i);
    const z = positionsSol.getZ(i);
    positionsSol.setY(i, (Math.sin(x * 0.35) + Math.cos(z * 0.5)) * 0.14 - 0.12);
  }
  solGeo.computeVertexNormals();
  const sol = new THREE.Mesh(solGeo, mat(PALETTE.sol));
  sol.position.y = -0.55;
  scene.add(sol);

  /* ---------- Piste en boucle ---------- */
  const courbe = new THREE.CatmullRomCurve3(
    Array.from({ length: 48 }, (_, i) => {
      const angle = (i / 48) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(angle) * 11, 0, Math.sin(angle) * 4.2);
    }),
    true
  );

  function ruban(largeur, couleur) {
    const segments = 96;
    const points = [];
    const indices = [];
    for (let i = 0; i <= segments; i += 1) {
      const t = i / segments;
      const p = courbe.getPointAt(t);
      const tan = courbe.getTangentAt(t);
      const norm = new THREE.Vector3(-tan.z, 0, tan.x).normalize().multiplyScalar(largeur / 2);
      points.push(p.x + norm.x, 0.02, p.z + norm.z, p.x - norm.x, 0.02, p.z - norm.z);
      if (i < segments) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, mat(couleur, { side: THREE.DoubleSide }));
  }
  scene.add(ruban(3.4, PALETTE.piste));

  /* Pointillés de la piste. */
  const pointilles = new THREE.Group();
  const petitPoint = new THREE.BoxGeometry(0.9, 0.03, 0.12);
  for (let i = 0; i < 28; i += 1) {
    const t = i / 28;
    const p = courbe.getPointAt(t);
    const tan = courbe.getTangentAt(t);
    const trait = new THREE.Mesh(petitPoint, mat(PALETTE.cyan, { emissive: PALETTE.cyan, emissiveIntensity: 0.35 }));
    trait.position.set(p.x, 0.06, p.z);
    trait.rotation.y = Math.atan2(-tan.z, tan.x);
    pointilles.add(trait);
  }
  scene.add(pointilles);

  /* ---------- Voiture ---------- */
  function creerVoiture() {
    const voiture = new THREE.Group();
    const corps = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.5, 1.05), mat(PALETTE.cyan));
    corps.position.y = 0.52;
    const capot = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.28, 0.95), mat(PALETTE.clair));
    capot.position.set(1.15, 0.66, 0);
    const habitacle = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.5, 0.92), mat(PALETTE.clair));
    habitacle.position.set(-0.2, 0.98, 0);
    const roues = [];
    const roueGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 8);
    for (const [x, z] of [[0.75, 0.55], [0.75, -0.55], [-0.78, 0.55], [-0.78, -0.55]]) {
      const roue = new THREE.Mesh(roueGeo, mat(PALETTE.sombre, { roughness: 0.95 }));
      roue.rotation.x = Math.PI / 2;
      roue.position.set(x, 0.32, z);
      voiture.add(roue);
      roues.push(roue);
    }
    const phare = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.3), mat(PALETTE.phare, { emissive: PALETTE.phare, emissiveIntensity: 1.6 }));
    phare.position.set(1.52, 0.55, 0.28);
    const phare2 = phare.clone();
    phare2.position.z = -0.28;
    voiture.add(corps, capot, habitacle, phare, phare2);
    voiture.userData.roues = roues;
    return voiture;
  }
  const voiture = creerVoiture();
  scene.add(voiture);

  /* ---------- Avion ---------- */
  function creerAvion() {
    const avion = new THREE.Group();
    const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.4, 2.2, 6), mat(PALETTE.acier));
    fuselage.rotation.z = Math.PI / 2;
    const nez = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.5, 6), mat(PALETTE.clair));
    nez.rotation.z = -Math.PI / 2;
    nez.position.x = 1.3;
    const aile = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 2.9), mat(PALETTE.clair));
    aile.position.set(0.1, 0.1, 0);
    const queue = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 1.1), mat(PALETTE.acier));
    queue.position.set(-1, 0.12, 0);
    const derive = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.08), mat(PALETTE.cyan));
    derive.position.set(-1, 0.36, 0);
    const helice = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.0, 0.1), mat(PALETTE.cyan, { emissive: PALETTE.cyan, emissiveIntensity: 0.8 }));
    helice.position.x = 1.55;
    avion.add(fuselage, nez, aile, queue, derive, helice);
    avion.userData.helice = helice;
    return avion;
  }
  const avion = creerAvion();
  scene.add(avion);

  /* ---------- Deux pièces d'atelier animées, à gauche et à droite ---------- */
  function creerCristal() {
    const groupe = new THREE.Group();
    const coeur = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), mat(PALETTE.cyan, { emissive: PALETTE.cyan, emissiveIntensity: 0.35 }));
    const coque = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05, 0), mat(PALETTE.acier, { wireframe: true, transparent: true, opacity: 0.5 }));
    groupe.add(coeur, coque);
    const satellites = [];
    for (let i = 0; i < 3; i += 1) {
      const petit = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), mat(i % 2 ? PALETTE.clair : PALETTE.cyan));
      petit.userData = { phase: (i / 3) * Math.PI * 2, rayon: 1.35 + i * 0.12 };
      groupe.add(petit);
      satellites.push(petit);
    }
    groupe.userData.satellites = satellites;
    groupe.userData.coque = coque;
    return groupe;
  }

  function creerEngrenage() {
    const groupe = new THREE.Group();
    const disque = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.26, 12), mat(PALETTE.acier));
    disque.rotation.x = Math.PI / 2;
    groupe.add(disque);
    for (let i = 0; i < 8; i += 1) {
      const dent = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.3, 0.3), mat(PALETTE.acier));
      const angle = (i / 8) * Math.PI * 2;
      dent.position.set(Math.cos(angle) * 0.82, Math.sin(angle) * 0.82, 0);
      dent.rotation.z = angle;
      groupe.add(dent);
    }
    const moyeu = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.09, 6, 12), mat(PALETTE.cyan, { emissive: PALETTE.cyan, emissiveIntensity: 0.4 }));
    groupe.add(moyeu);
    const eclat = new THREE.Mesh(new THREE.TetrahedronGeometry(0.2), mat(PALETTE.clair));
    eclat.position.set(0, 0, 0.4);
    groupe.add(eclat);
    groupe.userData.eclat = eclat;
    return groupe;
  }

  const pieceGauche = creerCristal();
  pieceGauche.position.set(-8.5, 1.7, -1);
  const pieceDroite = creerEngrenage();
  pieceDroite.position.set(8.5, 1.6, -1);
  scene.add(pieceGauche, pieceDroite);

  /* Réaction au pointeur (souris) et au doigt (tactile) : les pièces
     s'orientent vers lui et grossissent à son approche. Le reste continue
     d'animer sans pointeur, donc rien ne dépend du survol. */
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

  /* ---------- Décor simplifié sur petit écran ---------- */
  const decor = new THREE.Group();
  scene.add(decor);
  function construireDecor(simplifie) {
    decor.clear();
    const nombre = simplifie ? 4 : 9;
    for (let i = 0; i < nombre; i += 1) {
      const angle = (i / nombre) * Math.PI * 2 + 0.6;
      const rayon = 15 + (i % 3) * 3;
      const taille = 0.5 + ((i * 37) % 10) / 14;
      const piece = new THREE.Mesh(
        i % 2 ? new THREE.ConeGeometry(taille, taille * 2.2, 5) : new THREE.DodecahedronGeometry(taille, 0),
        mat(i % 2 ? PALETTE.acier : 0x1c3346, { roughness: 0.95 })
      );
      piece.position.set(Math.cos(angle) * rayon, taille * 0.6 - 0.5, Math.sin(angle) * rayon * 0.5 - 2);
      piece.rotation.y = angle;
      decor.add(piece);
    }
  }

  /* ---------- Taille et responsive ---------- */
  let simplifie = false;
  function redimensionner() {
    const largeur = canvas.clientWidth;
    const hauteur = canvas.clientHeight;
    if (!largeur || !hauteur) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(largeur, hauteur, false);
    camera.aspect = largeur / hauteur;
    const portrait = largeur < hauteur * 1.5;
    camera.fov = portrait ? 48 : 34;
    camera.position.set(0, portrait ? 3.4 : 4.2, portrait ? 17 : 15);
    camera.lookAt(0, 0.7, 0);
    camera.updateProjectionMatrix();
    const maintenantSimplifie = largeur < 620;
    if (maintenantSimplifie !== simplifie) {
      simplifie = maintenantSimplifie;
      construireDecor(simplifie);
    }
  }
  if ("ResizeObserver" in window) new ResizeObserver(redimensionner).observe(canvas);
  else window.addEventListener("resize", redimensionner);
  redimensionner();

  /* ---------- Boucle ---------- */
  let temps = 0;
  let raf = 0;
  let dernier = 0;
  let actif = true;

  function dessiner(dt) {
    temps += dt;
    // Voiture : boucle complète, trajectoire courbe, roues qui tournent.
    const tVoiture = (temps * 0.035) % 1;
    const p = courbe.getPointAt(tVoiture);
    const tan = courbe.getTangentAt(tVoiture);
    voiture.position.set(p.x, 0.1 + Math.sin(temps * 6) * 0.015, p.z);
    voiture.rotation.y = Math.atan2(-tan.z, tan.x);
    voiture.rotation.z = Math.sin(temps * 2.1) * 0.03;
    for (const roue of voiture.userData.roues) roue.rotation.y -= dt * 7;

    // Avion : grande boucle aplatie, montée/descente, inclinaison dans les virages.
    const angle = temps * 0.22;
    const rayonX = simplifie ? 7.5 : 9.5;
    const rayonZ = simplifie ? 2.6 : 3.4;
    avion.position.set(
      Math.cos(angle) * rayonX,
      3.1 + Math.sin(angle * 2 + 0.7) * 0.5,
      Math.sin(angle) * rayonZ - 1.5
    );
    avion.rotation.y = Math.atan2(-Math.cos(angle) * rayonZ, -Math.sin(angle) * rayonX);
    avion.rotation.x = Math.sin(angle) * 0.22;
    avion.rotation.z = -Math.cos(angle) * 0.32;
    avion.userData.helice.rotation.x += dt * 30;

    pointilles.rotation.y = Math.sin(temps * 0.3) * 0.01;
    lueur.position.x = 6 + Math.sin(temps * 0.5) * 2;

    // Pièces d'atelier : rotation continue et réaction douce au pointeur.
    const cible = pointeur.actif ? pointeur : { x: 0, y: 0 };
    const procheG = Math.max(0, 1 - Math.hypot(cible.x + 0.55, cible.y) * 0.9);
    const procheD = Math.max(0, 1 - Math.hypot(cible.x - 0.55, cible.y) * 0.9);
    pieceGauche.rotation.y = temps * 0.5 + cible.x * 0.9 * procheG;
    pieceGauche.rotation.x = Math.sin(temps * 0.6) * 0.25 + cible.y * 0.5 * procheG;
    pieceGauche.scale.setScalar(1 + procheG * 0.35 + Math.sin(temps * 1.1) * 0.03);
    pieceGauche.userData.coque.rotation.y -= dt * 0.3;
    for (const [i, satellite] of pieceGauche.userData.satellites.entries()) {
      const a = temps * (0.7 + i * 0.25) + satellite.userData.phase;
      satellite.position.set(Math.cos(a) * satellite.userData.rayon, Math.sin(a * 1.3) * 0.5, Math.sin(a) * satellite.userData.rayon);
      satellite.rotation.x = a;
      satellite.rotation.y = a * 1.4;
    }
    pieceDroite.rotation.z = temps * 0.4;
    pieceDroite.rotation.y = cible.x * 0.8 * procheD;
    pieceDroite.rotation.x = -cible.y * 0.5 * procheD;
    pieceDroite.scale.setScalar(1 + procheD * 0.3);
    pieceDroite.userData.eclat.rotation.x = temps * 2;
    pieceDroite.userData.eclat.rotation.y = temps * 1.3;
  }

  function boucle(ts) {
    raf = 0;
    if (!actif) return;
    const dt = dernier ? Math.min(0.05, (ts - dernier) / 1000) : 0;
    dernier = ts;
    dessiner(dt);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(boucle);
  }
  function demarrer() {
    if (raf || !actif) return;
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
      actif = entree.isIntersecting && !document.hidden;
      if (actif) demarrer();
      else arreter();
    }, { threshold: 0 });
    observateur.observe(canvas);
  } else {
    demarrer();
  }

  return {
    destroy() {
      arreter();
      observateur?.disconnect();
      renderer.dispose();
    },
  };
}
