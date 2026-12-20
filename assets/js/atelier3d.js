/* ==========================================================================
   Atelier low poly - Auguste (BEGY02300)
   --------------------------------------------------------------------------
   Diorama animé du pied de page, inspiré des planches isométriques tech :
   deux îlots de plates-formes reliés par une piste où roule une voiture,
   fusée, antenne, serveur, bras robot, cristaux, éolienne, panneaux solaires,
   drone et avion. Tout bouge en continu, avec des rythmes différents.
   Facettes visibles (flat shading), palette sobre cyan/blanc sur fond sombre.
   Three.js vendorisé, chargé à la demande ; pixel ratio plafonné à 2 ;
   scène simplifiée sur petit écran ; boucle coupée onglet caché ou hors écran.
   ========================================================================== */

import * as THREE from "./vendor/three.module.js";

const PALETTE = {
  sol: 0x0b1721,
  socle: 0x10222e,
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
  renderer.toneMappingExposure = 1.18;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);
  camera.position.set(0, 5.4, 15.5);
  camera.lookAt(0, 0.6, 0);

  const mat = (couleur, options = {}) => new THREE.MeshStandardMaterial({
    color: couleur, flatShading: true, roughness: 0.78, metalness: 0.12, ...options,
  });
  const neon = (couleur = PALETTE.cyan) => mat(couleur, { emissive: couleur, emissiveIntensity: 0.9, roughness: 0.4 });

  scene.add(new THREE.HemisphereLight(0xbfe9ff, 0x081018, 1.0));
  const soleil = new THREE.DirectionalLight(0xffffff, 1.25);
  soleil.position.set(-7, 10, 8);
  scene.add(soleil);
  const lueur = new THREE.PointLight(PALETTE.cyan, 30, 46, 2);
  lueur.position.set(0, 4, 5);
  scene.add(lueur);

  const socle = new THREE.Group();
  scene.add(socle);

  /* ---------- Plates-formes ---------- */
  function creerPlateforme(x, z, rayon) {
    const groupe = new THREE.Group();
    const disque = new THREE.Mesh(new THREE.CylinderGeometry(rayon, rayon * 1.08, 0.45, 10), mat(PALETTE.socle));
    disque.position.y = -0.25;
    const anneau = new THREE.Mesh(new THREE.TorusGeometry(rayon * 0.94, 0.035, 4, 40), neon());
    anneau.rotation.x = Math.PI / 2;
    anneau.position.y = 0.02;
    groupe.add(disque, anneau);
    groupe.position.set(x, 0, z);
    socle.add(groupe);
    return groupe;
  }
  const ileGauche = creerPlateforme(-8.6, -0.6, 5.4);
  const ileDroite = creerPlateforme(8.6, -0.6, 5.4);
  const ileCentre = creerPlateforme(0, 1.2, 3.4);

  /* ---------- Pièces ---------- */
  const animees = [];
  const ajouter = (parent, objet, animation) => {
    parent.add(objet);
    if (animation) animees.push({ objet, ...animation });
    return objet;
  };

  function creerFusee() {
    const groupe = new THREE.Group();
    const corps = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.46, 1.7, 6), mat(PALETTE.clair));
    corps.position.y = 0.85;
    const nez = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.75, 6), neon());
    nez.position.y = 2.05;
    const hublot = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 4), neon(PALETTE.phare));
    hublot.position.set(0, 1.2, 0.34);
    groupe.add(corps, nez, hublot);
    for (let i = 0; i < 3; i += 1) {
      const aileron = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.6, 0.42), mat(PALETTE.cyan));
      const angle = (i / 3) * Math.PI * 2;
      aileron.position.set(Math.cos(angle) * 0.42, 0.3, Math.sin(angle) * 0.42);
      aileron.rotation.y = -angle;
      groupe.add(aileron);
    }
    return groupe;
  }

  function creerAntenne() {
    const groupe = new THREE.Group();
    const pied = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 1.1, 6), mat(PALETTE.acier));
    pied.position.y = 0.55;
    const parabole = new THREE.Mesh(new THREE.SphereGeometry(0.62, 8, 4, 0, Math.PI * 2, 0, Math.PI / 3), mat(PALETTE.clair, { side: THREE.DoubleSide }));
    parabole.position.y = 1.35;
    parabole.rotation.x = Math.PI * 0.72;
    const tige = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 4), neon());
    tige.position.set(0, 1.35, 0.3);
    tige.rotation.x = Math.PI * 0.32;
    groupe.add(pied, parabole, tige);
    return groupe;
  }

  function creerServeur() {
    const groupe = new THREE.Group();
    const baie = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.9, 0.8), mat(PALETTE.sombre));
    baie.position.y = 0.95;
    groupe.add(baie);
    const voyants = [];
    for (let i = 0; i < 6; i += 1) {
      const voyant = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.09, 0.04), neon(i % 2 ? PALETTE.cyan : PALETTE.clair));
      voyant.position.set(0, 0.35 + i * 0.26, 0.42);
      groupe.add(voyant);
      voyants.push(voyant);
    }
    groupe.userData.voyants = voyants;
    return groupe;
  }

  function creerBrasRobot() {
    const groupe = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.4, 6), mat(PALETTE.acier));
    base.position.y = 0.2;
    const epaule = new THREE.Group();
    epaule.position.y = 0.45;
    const bras1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.0, 0.22), mat(PALETTE.clair));
    bras1.position.y = 0.5;
    const coude = new THREE.Group();
    coude.position.y = 1.0;
    const bras2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.8, 0.18), mat(PALETTE.clair));
    bras2.position.y = 0.4;
    const pince = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 4), neon());
    pince.position.y = 0.9;
    pince.rotation.x = Math.PI;
    coude.add(bras2, pince);
    epaule.add(bras1, coude);
    groupe.add(base, epaule);
    groupe.userData = { epaule, coude };
    return groupe;
  }

  function creerCristal(taille = 0.5) {
    const groupe = new THREE.Group();
    const coeur = new THREE.Mesh(new THREE.OctahedronGeometry(taille, 0), neon());
    const coque = new THREE.Mesh(new THREE.IcosahedronGeometry(taille * 1.5, 0), mat(PALETTE.acier, { wireframe: true, transparent: true, opacity: 0.45 }));
    groupe.add(coeur, coque);
    groupe.userData.coque = coque;
    return groupe;
  }

  function creerEolienne() {
    const groupe = new THREE.Group();
    const mat_ = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, 1.8, 5), mat(PALETTE.acier));
    mat_.position.y = 0.9;
    const rotor = new THREE.Group();
    rotor.position.y = 1.8;
    for (let i = 0; i < 3; i += 1) {
      const pale = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.95, 0.02), mat(PALETTE.clair));
      pale.position.y = 0.48;
      const pivot = new THREE.Group();
      pivot.rotation.z = (i / 3) * Math.PI * 2;
      pivot.add(pale);
      rotor.add(pivot);
    }
    const moyeu = new THREE.Mesh(new THREE.SphereGeometry(0.1, 5, 4), neon());
    rotor.add(moyeu);
    groupe.add(mat_, rotor);
    groupe.userData.rotor = rotor;
    return groupe;
  }

  function creerPanneauSolaire() {
    const groupe = new THREE.Group();
    const pied = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 0.6, 4), mat(PALETTE.acier));
    pied.position.y = 0.3;
    const panneau = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 0.7), mat(0x123a52, { metalness: 0.5 }));
    panneau.position.y = 0.72;
    panneau.rotation.x = -0.5;
    const lignes = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.02, 0.6), neon(0x2f7fa8));
    lignes.position.set(0, 0.75, 0);
    lignes.rotation.x = -0.5;
    groupe.add(pied, panneau, lignes);
    return groupe;
  }

  function creerDrone() {
    const groupe = new THREE.Group();
    const corps = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.34), mat(PALETTE.acier));
    groupe.add(corps);
    const helices = [];
    for (const [x, z] of [[0.24, 0.24], [0.24, -0.24], [-0.24, 0.24], [-0.24, -0.24]]) {
      const bras = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.06), mat(PALETTE.sombre));
      bras.position.set(x, 0, z);
      const helice = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.015, 0.04), neon());
      helice.position.set(x, 0.08, z);
      groupe.add(bras, helice);
      helices.push(helice);
    }
    groupe.userData.helices = helices;
    return groupe;
  }

  /* ---------- Mise en scène ---------- */
  const fusee = ajouter(ileGauche, creerFusee(), { type: "flotte", amplitude: 0.08, vitesse: 1.1, base: 1.6 });
  fusee.position.set(-0.2, 0.1, 0.4);
  fusee.scale.setScalar(1.1);

  const antenne = ajouter(ileGauche, creerAntenne(), { type: "tourne", vitesse: 0.25 });
  antenne.position.set(-3.2, 0, 0.6);

  const serveur = ajouter(ileGauche, creerServeur(), { type: "clignote", vitesse: 2.2 });
  serveur.position.set(2.6, 0.1, -0.3);

  const bras = ajouter(ileGauche, creerBrasRobot(), { type: "bras", vitesse: 0.9 });
  bras.position.set(2.4, 0.1, 2.0);
  bras.scale.setScalar(0.9);

  const cristalG = ajouter(ileGauche, creerCristal(0.5), { type: "tourne", vitesse: 0.6, flotte: 0.12 });
  cristalG.position.set(-1.6, 0.55, 2.2);
  const cristalD = ajouter(ileDroite, creerCristal(0.42), { type: "tourne", vitesse: -0.5, flotte: 0.16 });
  cristalD.position.set(-1.4, 0.55, 2.2);

  const eolienne = ajouter(ileDroite, creerEolienne(), { type: "rotor", vitesse: 2.4 });
  eolienne.position.set(3.2, 0.1, -0.6);
  const panneau = ajouter(ileDroite, creerPanneauSolaire(), { type: "tourne", vitesse: 0.1 });
  panneau.position.set(1.5, 0.05, 2.2);

  const drone = ajouter(ileCentre, creerDrone(), { type: "drone", rayon: 2.2, rayonZ: 1.2, hauteur: 1.8, vitesse: 0.8 });
  drone.scale.setScalar(1.2);

  /* ---------- Piste et voiture ---------- */
  const courbe = new THREE.CatmullRomCurve3(
    Array.from({ length: 40 }, (_, i) => {
      const angle = (i / 40) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(angle) * 6.2, 0, Math.sin(angle) * 2.2 + 2.4);
    }),
    true
  );
  function ruban(largeur, couleur) {
    const segments = 80;
    const points = [];
    const indices = [];
    for (let i = 0; i <= segments; i += 1) {
      const t = i / segments;
      const p = courbe.getPointAt(t);
      const tan = courbe.getTangentAt(t);
      const norm = new THREE.Vector3(-tan.z, 0, tan.x).normalize().multiplyScalar(largeur / 2);
      points.push(p.x + norm.x, 0.03, p.z + norm.z, p.x - norm.x, 0.03, p.z - norm.z);
      if (i < segments) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, mat(couleur, { side: THREE.DoubleSide, transparent: true, opacity: 0.85 }));
  }
  scene.add(ruban(1.5, PALETTE.socle));
  const pointilles = new THREE.Group();
  for (let i = 0; i < 24; i += 1) {
    const t = i / 24;
    const p = courbe.getPointAt(t);
    const tan = courbe.getTangentAt(t);
    const trait = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.06), neon());
    trait.position.set(p.x, 0.07, p.z);
    trait.rotation.y = Math.atan2(-tan.z, tan.x);
    pointilles.add(trait);
  }
  scene.add(pointilles);

  function creerVoiture() {
    const voiture = new THREE.Group();
    const corps = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.28, 0.52), neon());
    corps.position.y = 0.28;
    const habitacle = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.26, 0.46), mat(PALETTE.clair));
    habitacle.position.set(-0.1, 0.52, 0);
    const roues = [];
    const roueGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.1, 6);
    for (const [x, z] of [[0.34, 0.26], [0.34, -0.26], [-0.34, 0.26], [-0.34, -0.26]]) {
      const roue = new THREE.Mesh(roueGeo, mat(PALETTE.sombre, { roughness: 0.95 }));
      roue.rotation.x = Math.PI / 2;
      roue.position.set(x, 0.15, z);
      voiture.add(roue);
      roues.push(roue);
    }
    const phare = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.16), mat(PALETTE.phare, { emissive: PALETTE.phare, emissiveIntensity: 1.6 }));
    phare.position.set(0.57, 0.3, 0.12);
    voiture.add(corps, habitacle, phare);
    voiture.userData.roues = roues;
    return voiture;
  }
  const voiture = creerVoiture();
  scene.add(voiture);

  /* ---------- Avion ---------- */
  function creerAvion() {
    const avion = new THREE.Group();
    const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.24, 1.3, 6), mat(PALETTE.acier));
    fuselage.rotation.z = Math.PI / 2;
    const aile = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 1.7), mat(PALETTE.clair));
    aile.position.y = 0.06;
    const queue = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.6), mat(PALETTE.acier));
    queue.position.x = -0.56;
    const helice = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.6, 0.06), neon());
    helice.position.x = 0.72;
    avion.add(fuselage, aile, queue, helice);
    avion.userData.helice = helice;
    return avion;
  }
  const avion = creerAvion();
  scene.add(avion);

  /* ---------- Réactivité au pointeur ---------- */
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

  /* ---------- Taille et responsive ---------- */
  let simplifie = false;
  function redimensionner() {
    const largeur = canvas.clientWidth;
    const hauteur = canvas.clientHeight;
    if (!largeur || !hauteur) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(largeur, hauteur, false);
    camera.aspect = largeur / hauteur;
    const portrait = largeur < hauteur * 4;
    camera.fov = portrait ? 44 : 34;
    camera.position.set(0, portrait ? 6.4 : 5.4, portrait ? 18 : 15.5);
    camera.lookAt(0, 0.6, 0);
    camera.updateProjectionMatrix();
    const maintenant = largeur < 620;
    if (maintenant !== simplifie) {
      simplifie = maintenant;
      // Petit écran : on retire les pièces secondaires plutôt que tout rétrécir.
      for (const objet of [panneau, cristalD, serveur]) objet.visible = !simplifie;
    }
    socle.scale.setScalar(maintenant ? 1.02 : 1.45);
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
    const cible = pointeur.actif ? pointeur : { x: 0, y: 0 };

    for (const { objet, type, amplitude, vitesse, base, rayon, rayonZ, hauteur, flotte } of animees) {
      const phase = temps * (vitesse || 0.5);
      if (type === "tourne") {
        objet.rotation.y = phase;
        if (flotte) objet.position.y = (objet.userData.baseY ??= objet.position.y) + Math.sin(temps * 1.4) * flotte;
      } else if (type === "flotte") {
        objet.position.y = (base || 0) + Math.sin(temps * (vitesse || 1)) * (amplitude || 0.1);
        objet.rotation.y = Math.sin(temps * 0.4) * 0.3;
      } else if (type === "clignote") {
        objet.userData.voyants.forEach((voyant, i) => {
          voyant.material.emissiveIntensity = 0.4 + Math.abs(Math.sin(temps * vitesse + i)) * 1.4;
        });
      } else if (type === "bras") {
        objet.userData.epaule.rotation.y = Math.sin(temps * vitesse) * 0.7;
        objet.userData.epaule.rotation.z = Math.sin(temps * vitesse * 0.7 + 1) * 0.28;
        objet.userData.coude.rotation.z = Math.sin(temps * vitesse * 1.3) * 0.5;
      } else if (type === "rotor") {
        objet.userData.rotor.rotation.z -= dt * vitesse;
      } else if (type === "drone") {
        const angle = temps * vitesse;
        objet.position.set(Math.cos(angle) * rayon, hauteur + Math.sin(temps * 1.6) * 0.16, Math.sin(angle) * rayonZ + 1.2);
        objet.rotation.y = -angle;
        objet.userData.helices.forEach((helice, i) => { helice.rotation.y += dt * (22 + i * 3); });
      }
    }

    // Voiture sur la piste.
    const tVoiture = (temps * 0.03) % 1;
    const p = courbe.getPointAt(tVoiture);
    const tan = courbe.getTangentAt(tVoiture);
    voiture.position.set(p.x, 0.06, p.z);
    voiture.rotation.y = Math.atan2(-tan.z, tan.x);
    for (const roue of voiture.userData.roues) roue.rotation.y -= dt * 6;

    // Avion au-dessus des îlots.
    const angle = temps * 0.18;
    avion.position.set(Math.cos(angle) * 10.5, 4.0 + Math.sin(angle * 2) * 0.45, Math.sin(angle) * 3.6 - 1);
    avion.rotation.y = Math.atan2(-Math.cos(angle) * 3.6, -Math.sin(angle) * 10.5);
    avion.rotation.z = -Math.cos(angle) * 0.3;
    avion.userData.helice.rotation.x += dt * 30;

    // Parallaxe douce de l'ensemble : tout suit le pointeur.
    socle.rotation.y += ((cible.x * 0.12) - socle.rotation.y) * 0.05;
    socle.rotation.x += ((cible.y * 0.06) - socle.rotation.x) * 0.05;
    lueur.position.x = Math.sin(temps * 0.5) * 4;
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
