/* ==========================================================================
   Scène 3D du hero - Three.js r187 servi localement (assets/js/vendor/).
   --------------------------------------------------------------------------
   Un vrai modèle GLB (supercar Sculta, assets/models/) tourne lentement dans
   un studio éclairé par un environnement PMREM (pas de HDRI à télécharger),
   avec un sol quadrillé, deux anneaux et de la poussière discrète.

   - parallaxe souris et décalage au défilement ;
   - chargement progressif : la scène s'affiche tout de suite, le modèle
     arrive ensuite ; un polyèdre filaire sert de repli si le GLB échoue ;
   - pause hors écran / onglet caché, DPR plafonné, arrêt propre en mode
     léger ou en mouvement réduit ;
   - aucune dépendance réseau : tout est copié dans vendor/.
   ========================================================================== */

import * as THREE from "./vendor/three.module.js";
import { GLTFLoader } from "./vendor/GLTFLoader.js";
import { RoomEnvironment } from "./vendor/RoomEnvironment.js";

const ACCENT_DEFAUT = "#22d3ee";
const MODELE = "/assets/models/supercar.glb";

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

/* Générateur pseudo-aléatoire déterministe : même poussière à chaque visite. */
function alea(graine) {
  let etat = graine >>> 0;
  return () => {
    etat = (etat * 1664525 + 1013904223) >>> 0;
    return etat / 4294967296;
  };
}

/**
 * Initialise la scène 3D du hero.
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
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
  camera.position.set(0, 0.4, 10);

  let look = lireApparence();

  /* Environnement studio : PMREM à partir d'une pièce virtuelle, aucun
     fichier HDRI à télécharger mais de vrais reflets sur les matériaux. */
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environnement = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = environnement;

  const lumiereAmbiante = new THREE.HemisphereLight(0xffffff, 0x0a1018, 0.55);
  const lumiereCle = new THREE.DirectionalLight(0xffffff, 2.2);
  lumiereCle.position.set(-5, 7, 6);
  const lumiereAccent = new THREE.PointLight(look.accent, 42, 30, 2);
  lumiereAccent.position.set(5, 2.5, 4);
  scene.add(lumiereAmbiante, lumiereCle, lumiereAccent);

  const racine = new THREE.Group();
  scene.add(racine);

  /* Sol quadrillé discret, ancré sous le modèle. */
  const sol = new THREE.GridHelper(20, 32, 0x73859a, 0x33414f);
  sol.position.set(0, -1.9, 0);
  sol.material.transparent = true;
  sol.material.opacity = 0.18;
  sol.material.depthWrite = false;
  racine.add(sol);

  /* Anneaux orbitaux fins en contrepoint. */
  const matiereAnneau = new THREE.MeshBasicMaterial({ color: look.accent, transparent: true, opacity: 0.35, depthWrite: false });
  const matiereAnneauDiscret = new THREE.MeshBasicMaterial({ color: 0x93a4b6, transparent: true, opacity: 0.16, depthWrite: false });
  const anneauA = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.01, 4, 200), matiereAnneau);
  anneauA.rotation.set(1.25, 0.15, 0.3);
  const anneauB = new THREE.Mesh(new THREE.TorusGeometry(3.7, 0.006, 4, 220), matiereAnneauDiscret);
  anneauB.rotation.set(-0.6, 0.45, -0.15);
  racine.add(anneauA, anneauB);

  /* Poussière de points lointaine. */
  const hasard = alea(2300);
  const NB_POINTS = 260;
  const positions = new Float32Array(NB_POINTS * 3);
  for (let i = 0; i < NB_POINTS; i += 1) {
    const rayon = 3.2 + hasard() * 4.2;
    const theta = hasard() * Math.PI * 2;
    const phi = Math.acos(2 * hasard() - 1);
    positions[i * 3] = rayon * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = rayon * Math.cos(phi) * 0.62;
    positions[i * 3 + 2] = rayon * Math.sin(phi) * Math.sin(theta) - 1.4;
  }
  const geometriePoints = new THREE.BufferGeometry();
  geometriePoints.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const matierePoints = new THREE.PointsMaterial({
    color: look.accent, size: 0.04, sizeAttenuation: true, transparent: true, opacity: 0.5, depthWrite: false,
  });
  const points = new THREE.Points(geometriePoints, matierePoints);
  racine.add(points);

  /* Repli filaire, remplacé par le modèle dès qu'il est prêt. */
  const repli = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.3, 1),
    new THREE.MeshBasicMaterial({ color: look.accent, wireframe: true, transparent: true, opacity: 0.35 })
  );
  racine.add(repli);

  /* Modèle réel : chargé une fois, normalisé (centre + échelle), puis animé. */
  const modele = new THREE.Group();
  modele.visible = false;
  racine.add(modele);
  let modelePret = false;
  const chargeur = new GLTFLoader();
  chargeur.load(MODELE, (gltf) => {
    const objet = gltf.scene;
    const boite = new THREE.Box3().setFromObject(objet);
    const taille = boite.getSize(new THREE.Vector3());
    const centre = boite.getCenter(new THREE.Vector3());
    objet.position.sub(centre);
    const echelle = 5 / Math.max(taille.x, taille.y, taille.z, 0.001);
    objet.scale.setScalar(echelle);
    objet.rotation.y = -0.55;
    modele.add(objet);
    modele.visible = true;
    modelePret = true;
    repli.visible = false;
    dessiner(0);
  }, undefined, () => {
    // GLB indisponible : le polyèdre filaire reste, la scène garde son sens.
    repli.visible = true;
  });

  /* ---------------------------------------------------------------------
     Mise en page responsive
     --------------------------------------------------------------------- */

  const etat = { actif: true, visible: !document.hidden, dansVue: true, compact: false, baseX: 2.0, baseY: 0, echelle: 1 };

  function ajusterTaille() {
    const largeur = canvas.clientWidth;
    const hauteur = canvas.clientHeight;
    if (!largeur || !hauteur) return;
    etat.compact = largeur < 900;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, etat.compact ? 1.25 : 1.75));
    renderer.setSize(largeur, hauteur, false);
    camera.aspect = largeur / hauteur;
    camera.fov = etat.compact ? 50 : 42;
    camera.updateProjectionMatrix();
    if (etat.compact) {
      etat.baseX = 0;
      etat.baseY = 0.65;
      etat.echelle = Math.min(1, Math.max(0.5, largeur / 820));
    } else {
      etat.baseX = 2.4;
      etat.baseY = 0;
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
  let rotation = 0;
  let impulsion = 0;
  let temps = 0;
  let dernier = 0;
  let raf = 0;

  function surPointeur(evenement) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    souris.cibleX = Math.max(-1, Math.min(1, ((evenement.clientX - rect.left) / rect.width) * 2 - 1));
    souris.cibleY = Math.max(-1, Math.min(1, ((evenement.clientY - rect.top) / rect.height) * 2 - 1));
  }

  function surSortie() {
    souris.cibleX = 0;
    souris.cibleY = 0;
  }

  /* Clic sur le hero : petit élan donné au modèle, qui retombe tout seul. */
  function surPression() {
    impulsion = Math.min(2.6, impulsion + 1);
  }

  function surDefilement() {
    const hauteur = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    defilement = Math.max(0, Math.min(1, window.scrollY / hauteur));
  }

  function dessiner(dt) {
    temps += dt;
    souris.x += (souris.cibleX - souris.x) * 0.05;
    souris.y += (souris.cibleY - souris.y) * 0.05;

    rotation += dt * (0.16 + impulsion);
    impulsion *= Math.pow(0.05, dt);
    modele.rotation.y = rotation + souris.x * 0.6 + defilement * 2.4;
    modele.rotation.x = -0.04 + souris.y * 0.12 - defilement * 0.3;
    modele.rotation.z = Math.sin(temps * 0.5) * 0.02;
    modele.position.y = Math.sin(temps * 0.9) * 0.05 - defilement * 1.2;
    modele.position.x = -defilement * 0.8;
    modele.scale.setScalar(1 + Math.sin(defilement * Math.PI) * 0.18);
    repli.rotation.y -= dt * 0.2;
    repli.rotation.x = Math.sin(temps * 0.3) * 0.15;

    anneauA.rotation.z += dt * (0.1 + defilement * 0.6);
    anneauB.rotation.z -= dt * (0.07 + defilement * 0.4);
    points.rotation.y += dt * (0.02 + defilement * 0.12);

    camera.position.x = souris.x * 0.38;
    camera.position.y = 0.4 - souris.y * 0.22 - defilement * 0.3;
    camera.position.z = 10 - defilement * 1.4;
    camera.lookAt(racine.position.x * 0.35, -0.2 - defilement * 0.4, 0);

    lumiereAccent.position.x = 5 + Math.sin(temps * 0.6) * 1.3;
    lumiereAccent.position.y = 2.5 + Math.cos(temps * 0.45) * 0.7;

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
    matiereAnneau.color.copy(look.accent);
    matierePoints.color.copy(look.accent);
    repli.material.color.copy(look.accent);
    lumiereAccent.color.copy(look.accent);
    matiereAnneauDiscret.color.setHex(look.sombre ? 0x93a4b6 : 0x4f5f6c);
    dessiner(0);
  }

  const observateurApparence = new MutationObserver(appliquerApparence);
  observateurApparence.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "style"] });

  const observateurReduit = (evenement) => {
    if (evenement.matches) {
      etat.actif = false;
      arreter();
    }
  };
  reduit.addEventListener?.("change", observateurReduit);

  const hero = canvas.parentElement;
  hero?.addEventListener("pointermove", surPointeur, { passive: true });
  hero?.addEventListener("pointerleave", surSortie, { passive: true });
  hero?.addEventListener("pointerdown", surPression, { passive: true });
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
  canvas.addEventListener("webglcontextlost", surPerteContexte);
  canvas.addEventListener("webglcontextrestored", demarrer);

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
      hero?.removeEventListener("pointermove", surPointeur);
      hero?.removeEventListener("pointerleave", surSortie);
      hero?.removeEventListener("pointerdown", surPression);
      window.removeEventListener("scroll", surDefilement);
      window.removeEventListener("resize", ajusterTaille);
      document.removeEventListener("visibilitychange", surVisibilite);
      canvas.removeEventListener("webglcontextlost", surPerteContexte);
      canvas.removeEventListener("webglcontextrestored", demarrer);
      pmrem.dispose();
      environnement.dispose();
      scene.traverse((objet) => {
        objet.geometry?.dispose?.();
        const matieres = Array.isArray(objet.material) ? objet.material : [objet.material];
        matieres.forEach((matiere) => matiere?.dispose?.());
      });
      renderer.dispose();
    },
  };
}
