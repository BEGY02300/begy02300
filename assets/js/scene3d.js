/* ==========================================================================
   Scène 3D du hero — Three.js r187 servi localement (assets/js/vendor/).
   --------------------------------------------------------------------------
   Ce module n'est chargé qu'à la demande (import dynamique après le premier
   rendu) pour ne pas retarder l'affichage du texte. Il contient :

   - un icosaèdre filaire qui tourne lentement, avec un solide à facettes à
     l'intérieur, deux anneaux orbitaux et un second polyèdre en contre-point ;
   - une poussière de petits tétraèdres et un nuage de points ;
   - une parallaxe souris douce et une rotation liée au défilement ;
   - une pause automatique hors écran / onglet caché et un DPR plafonné ;
   - un arrêt propre (mode léger, `prefers-reduced-motion`, perte de contexte).

   Aucune dépendance réseau : Three.js est copié dans `vendor/` et autorisé
   par la CSP `script-src 'self'`.
   ========================================================================== */

// three.module.js est indispensable : il définit WebGLRenderer (absent de
// three.core.js en r187) et importe le cœur. Les deux fichiers sont donc chargés.
import * as THREE from "./vendor/three.module.js";

const ACCENT_DEFAUT = "#22d3ee";
const VIOLET = 0x7c5cff;

/* Lit l'accent et le thème courants dans les variables CSS du document. */
function lireApparence() {
  const styles = getComputedStyle(document.documentElement);
  const brut = styles.getPropertyValue("--accent-raw").trim() || styles.getPropertyValue("--accent").trim() || ACCENT_DEFAUT;
  const sombre = document.documentElement.getAttribute("data-theme") !== "light";
  let accent;
  try {
    accent = new THREE.Color(brut);
  } catch {
    accent = new THREE.Color(ACCENT_DEFAUT);
  }
  return { accent, sombre };
}

/* Petit générateur pseudo-aléatoire déterministe : la scène est identique à
   chaque visite (pas de nuage qui change de forme au rechargement). */
function alea(graine) {
  let etat = graine >>> 0;
  return () => {
    etat = (etat * 1664525 + 1013904223) >>> 0;
    return etat / 4294967296;
  };
}

/**
 * Initialise la scène 3D dans le canvas du hero.
 * @param {HTMLCanvasElement} canvas
 * @returns {{ setEnabled: (actif: boolean) => void, destroy: () => void } | null}
 */
export function initHeroScene(canvas) {
  if (!canvas) return null;

  const reduit = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reduit.matches) return null;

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

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 60);
  camera.position.set(0, 0.15, 9);

  /* ---------------------------------------------------------------------
     Matières et lumières
     --------------------------------------------------------------------- */

  let look = lireApparence();

  const matiereFilaire = new THREE.MeshBasicMaterial({
    color: look.accent,
    wireframe: true,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const matiereEnveloppe = new THREE.MeshBasicMaterial({
    color: look.accent,
    wireframe: true,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
  });
  const matiereCoeur = new THREE.MeshStandardMaterial({
    color: look.accent,
    emissive: look.accent,
    emissiveIntensity: 0.35,
    roughness: 0.28,
    metalness: 0.55,
    flatShading: true,
  });
  const matiereAccent = new THREE.MeshStandardMaterial({
    color: look.accent,
    emissive: look.accent,
    emissiveIntensity: 0.2,
    roughness: 0.32,
    metalness: 0.45,
    flatShading: true,
  });
  const matiereViolette = new THREE.MeshStandardMaterial({
    color: VIOLET,
    emissive: VIOLET,
    emissiveIntensity: 0.22,
    roughness: 0.35,
    metalness: 0.4,
    flatShading: true,
  });
  const matiereClaire = new THREE.MeshStandardMaterial({
    color: 0xedf3f8,
    emissive: 0x93a4b6,
    emissiveIntensity: 0.12,
    roughness: 0.45,
    metalness: 0.3,
    flatShading: true,
  });
  const matiereAnneau = new THREE.MeshBasicMaterial({
    color: look.accent,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
  });
  const matiereAnneauDiscret = new THREE.MeshBasicMaterial({
    color: 0x93a4b6,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  const matierePoussiere = new THREE.MeshBasicMaterial({
    color: look.accent,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const matierePoints = new THREE.PointsMaterial({
    color: look.accent,
    size: 0.035,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });

  const lumiereAmbiante = new THREE.HemisphereLight(0xffffff, 0x0a1018, 1.15);
  const lumiereDirection = new THREE.DirectionalLight(0xffffff, 2.1);
  lumiereDirection.position.set(-4, 6, 7);
  const lumiereAccent = new THREE.PointLight(look.accent, 55, 26, 2);
  lumiereAccent.position.set(4.5, 2.5, 4);
  scene.add(lumiereAmbiante, lumiereDirection, lumiereAccent);

  /* ---------------------------------------------------------------------
     Construction des objets
     --------------------------------------------------------------------- */

  const racine = new THREE.Group();
  scene.add(racine);

  // 1. Polyèdre principal : filaire lumineux + solide intérieur.
  const filaire = new THREE.Mesh(new THREE.IcosahedronGeometry(2.05, 1), matiereFilaire);
  const enveloppe = new THREE.Mesh(new THREE.IcosahedronGeometry(2.62, 0), matiereEnveloppe);
  const coeur = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 0), matiereCoeur);
  racine.add(filaire, enveloppe, coeur);

  // 2. Anneaux orbitaux inclinés.
  const anneauA = new THREE.Mesh(new THREE.TorusGeometry(2.95, 0.012, 4, 180), matiereAnneau);
  anneauA.rotation.set(1.12, 0.2, 0.35);
  const anneauB = new THREE.Mesh(new THREE.TorusGeometry(3.35, 0.008, 4, 200), matiereAnneauDiscret);
  anneauB.rotation.set(-0.65, 0.5, -0.2);
  racine.add(anneauA, anneauB);

  // 3. Satellites : nœud de tore, octaèdre violet, dodécaèdre clair.
  const noeud = new THREE.Mesh(new THREE.TorusKnotGeometry(0.46, 0.13, 72, 10), matiereAccent);
  noeud.position.set(-2.75, 1.05, -0.6);
  const octaedre = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), matiereViolette);
  octaedre.position.set(2.75, -1.3, 0.5);
  const dodecaedre = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 0), matiereClaire);
  dodecaedre.position.set(-2.5, -1.55, -0.9);
  racine.add(noeud, octaedre, dodecaedre);

  const satellites = [
    { objet: noeud, baseY: noeud.position.y, amplitude: 0.18, vitesse: 0.9, phase: 0, rx: 0.35, ry: 0.5 },
    { objet: octaedre, baseY: octaedre.position.y, amplitude: 0.22, vitesse: 0.7, phase: 1.7, rx: -0.25, ry: 0.4 },
    { objet: dodecaedre, baseY: dodecaedre.position.y, amplitude: 0.15, vitesse: 1.1, phase: 3.1, rx: 0.2, ry: -0.35 },
  ];

  // 4. Poussière de tétraèdres en InstancedMesh (un seul appel de rendu).
  const hasard = alea(2300);
  const NB_POUSSIERE = 46;
  const poussiere = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.075, 0), matierePoussiere, NB_POUSSIERE);
  const matrice = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const echelle = new THREE.Vector3();
  const euler = new THREE.Euler();
  for (let i = 0; i < NB_POUSSIERE; i += 1) {
    const rayon = 3.1 + hasard() * 2.6;
    const theta = hasard() * Math.PI * 2;
    const phi = Math.acos(2 * hasard() - 1);
    position.set(
      rayon * Math.sin(phi) * Math.cos(theta),
      rayon * Math.cos(phi) * 0.72,
      rayon * Math.sin(phi) * Math.sin(theta) - 0.8
    );
    euler.set(hasard() * Math.PI, hasard() * Math.PI, hasard() * Math.PI);
    rotation.setFromEuler(euler);
    const taille = 0.55 + hasard() * 1.15;
    echelle.setScalar(taille);
    matrice.compose(position, rotation, echelle);
    poussiere.setMatrixAt(i, matrice);
  }
  poussiere.instanceMatrix.needsUpdate = true;
  racine.add(poussiere);

  // 5. Nuage de points lointain.
  const NB_POINTS = 240;
  const positions = new Float32Array(NB_POINTS * 3);
  for (let i = 0; i < NB_POINTS; i += 1) {
    const rayon = 3.4 + hasard() * 3.4;
    const theta = hasard() * Math.PI * 2;
    const phi = Math.acos(2 * hasard() - 1);
    positions[i * 3] = rayon * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = rayon * Math.cos(phi) * 0.8;
    positions[i * 3 + 2] = rayon * Math.sin(phi) * Math.sin(theta) - 1.2;
  }
  const geometriePoints = new THREE.BufferGeometry();
  geometriePoints.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const points = new THREE.Points(geometriePoints, matierePoints);
  racine.add(points);

  // 6. Sol quadrillé très discret pour ancrer la scène.
  const sol = new THREE.GridHelper(18, 30, 0x73859a, 0x33414f);
  sol.position.set(0, -3.1, -1.2);
  sol.material.transparent = true;
  sol.material.opacity = 0.2;
  sol.material.depthWrite = false;
  racine.add(sol);

  /* ---------------------------------------------------------------------
     Mise en page responsive
     --------------------------------------------------------------------- */

  const etat = {
    actif: true, // mode léger / reduced-motion
    visible: !document.hidden, // onglet affiché
    dansVue: true, // hero dans le viewport
    compact: false,
    baseX: 2.05,
    baseY: 0.1,
    echelle: 1,
  };

  function ajusterTaille() {
    const largeur = canvas.clientWidth;
    const hauteur = canvas.clientHeight;
    if (!largeur || !hauteur) return;
    etat.compact = largeur < 900;
    const dprMax = etat.compact ? 1.25 : 1.75;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprMax));
    renderer.setSize(largeur, hauteur, false);
    camera.aspect = largeur / hauteur;
    camera.fov = etat.compact ? 56 : 48;
    camera.updateProjectionMatrix();

    if (etat.compact) {
      // Sur mobile/tablette, la scène est une bande derrière le titre :
      // polyèdre plus petit, remonté, sans recouvrir les domaines.
      etat.baseX = largeur < 600 ? 0.35 : 0.9;
      etat.baseY = 0.95;
      etat.echelle = Math.min(1, Math.max(0.55, largeur / 940));
    } else {
      etat.baseX = 2.15;
      etat.baseY = 0.05;
      etat.echelle = 1;
    }
    racine.scale.setScalar(etat.echelle);
    racine.position.x = etat.baseX;
    racine.position.y = etat.baseY;
    dessiner(0);
  }

  /* ---------------------------------------------------------------------
     Interaction : souris, défilement, visibilité
     --------------------------------------------------------------------- */

  const souris = { x: 0, y: 0, cibleX: 0, cibleY: 0 };
  let defilement = 0;
  let rotationAccumulee = 0;
  let temps = 0;
  let dernier = 0;
  let raf = 0;

  function surPoiteur(evenement) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = (evenement.clientX - rect.left) / rect.width;
    const ny = (evenement.clientY - rect.top) / rect.height;
    souris.cibleX = Math.max(-1, Math.min(1, nx * 2 - 1));
    souris.cibleY = Math.max(-1, Math.min(1, ny * 2 - 1));
  }

  function surSortie() {
    souris.cibleX = 0;
    souris.cibleY = 0;
  }

  function surDefilement() {
    defilement = Math.max(0, Math.min(1.4, window.scrollY / Math.max(1, window.innerHeight)));
  }

  function dessiner(dt) {
    temps += dt;
    souris.x += (souris.cibleX - souris.x) * 0.055;
    souris.y += (souris.cibleY - souris.y) * 0.055;

    rotationAccumulee += dt * 0.075;
    racine.rotation.y = rotationAccumulee + souris.x * 0.42;
    racine.rotation.x = -0.06 + souris.y * 0.24;
    racine.rotation.z = defilement * 0.16;
    racine.position.y = etat.baseY - defilement * 0.85 + Math.sin(temps * 0.85) * 0.09;

    filaire.rotation.y += dt * 0.06;
    filaire.rotation.x = Math.sin(temps * 0.25) * 0.12;
    enveloppe.rotation.y -= dt * 0.1;
    enveloppe.rotation.z += dt * 0.04;
    coeur.rotation.y -= dt * 0.35;
    coeur.rotation.x += dt * 0.18;

    anneauA.rotation.z += dt * 0.16;
    anneauB.rotation.z -= dt * 0.11;

    for (const satellite of satellites) {
      satellite.objet.rotation.x += dt * satellite.rx;
      satellite.objet.rotation.y += dt * satellite.ry;
      satellite.objet.position.y = satellite.baseY + Math.sin(temps * satellite.vitesse + satellite.phase) * satellite.amplitude;
    }

    poussiere.rotation.y -= dt * 0.035;
    poussiere.rotation.x = Math.sin(temps * 0.18) * 0.08;
    points.rotation.y += dt * 0.02;

    camera.position.x = souris.x * 0.42;
    camera.position.y = 0.15 - souris.y * 0.3 - defilement * 0.25;
    camera.lookAt(racine.position.x * 0.55, -defilement * 0.35, 0);

    lumiereAccent.position.x = 4.5 + Math.sin(temps * 0.6) * 1.4;
    lumiereAccent.position.y = 2.5 + Math.cos(temps * 0.45) * 0.8;

    renderer.render(scene, camera);
  }

  function doitTourner() {
    return etat.actif && etat.visible && etat.dansVue && !reduit.matches;
  }

  function boucle(maintenant) {
    raf = 0;
    if (!doitTourner()) return;
    if (!dernier) dernier = maintenant;
    const dt = Math.min(0.05, Math.max(0, (maintenant - dernier) / 1000));
    dernier = maintenant;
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
    matiereFilaire.color.copy(look.accent);
    matiereEnveloppe.color.copy(look.accent);
    matiereCoeur.color.copy(look.accent);
    matiereCoeur.emissive.copy(look.accent);
    matiereAccent.color.copy(look.accent);
    matiereAccent.emissive.copy(look.accent);
    matiereAnneau.color.copy(look.accent);
    matierePoussiere.color.copy(look.accent);
    matierePoints.color.copy(look.accent);
    lumiereAccent.color.copy(look.accent);
    matiereClaire.color.setHex(look.sombre ? 0xedf3f8 : 0x0a1218);
    matiereClaire.emissive.setHex(look.sombre ? 0x93a4b6 : 0x4f5f6c);
    matiereAnneauDiscret.color.setHex(look.sombre ? 0x93a4b6 : 0x4f5f6c);
    dessiner(0);
  }

  const observateurApparence = new MutationObserver(appliquerApparence);
  observateurApparence.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme", "style"],
  });

  const observateurReduit = (evenement) => {
    if (evenement.matches) {
      etat.actif = false;
      arreter();
    }
  };
  reduit.addEventListener?.("change", observateurReduit);

  const hero = canvas.parentElement;
  hero?.addEventListener("pointermove", surPoiteur, { passive: true });
  hero?.addEventListener("pointerleave", surSortie, { passive: true });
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
    observateurTaille = new ResizeObserver(ajusterTaille);
    observateurTaille.observe(canvas);
  }

  const surPerteContexte = (evenement) => {
    evenement.preventDefault();
    arreter();
  };
  const surRetourContexte = () => demarrer();
  canvas.addEventListener("webglcontextlost", surPerteContexte);
  canvas.addEventListener("webglcontextrestored", surRetourContexte);

  ajusterTaille();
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
      reduit.removeEventListener?.("change", observateurReduit);
      observateurVue?.disconnect();
      observateurTaille?.disconnect();
      hero?.removeEventListener("pointermove", surPoiteur);
      hero?.removeEventListener("pointerleave", surSortie);
      window.removeEventListener("scroll", surDefilement);
      window.removeEventListener("resize", ajusterTaille);
      document.removeEventListener("visibilitychange", surVisibilite);
      canvas.removeEventListener("webglcontextlost", surPerteContexte);
      canvas.removeEventListener("webglcontextrestored", surRetourContexte);
      scene.traverse((objet) => {
        objet.geometry?.dispose?.();
        const matieres = Array.isArray(objet.material) ? objet.material : [objet.material];
        matieres.forEach((matiere) => matiere?.dispose?.());
      });
      renderer.dispose();
    },
  };
}
