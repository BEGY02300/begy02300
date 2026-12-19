/* ==========================================================================
   Visionneuse 3D des expérimentations - Three.js r187 (vendor local).
   --------------------------------------------------------------------------
   Chargée à la demande (import dynamique) au premier clic sur « Voir en 3D » :
   - le GLB/glTF n'est téléchargé qu'à l'ouverture de la boîte de dialogue ;
   - rotation à la souris (glisser), auto-rotation douce quand on ne touche
     à rien, éclairage studio PMREM ;
   - boucle de rendu coupée à la fermeture, redimensionnement suivi.
   ========================================================================== */

import * as THREE from "./vendor/three.module.js";
import { GLTFLoader } from "./vendor/GLTFLoader.js";
import { RoomEnvironment } from "./vendor/RoomEnvironment.js";

let etat = null;
let chargement = 0;

function creer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  camera.position.set(0, 1.1, 9);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x0a1018, 0.5));
  const cle = new THREE.DirectionalLight(0xffffff, 2.4);
  cle.position.set(-5, 7, 6);
  scene.add(cle);
  const accent = new THREE.PointLight(0x22d3ee, 28, 40, 2);
  accent.position.set(5, 2, 5);
  scene.add(accent);

  const groupe = new THREE.Group();
  scene.add(groupe);
  const chargeur = new GLTFLoader();

  const vue = {
    canvas, renderer, scene, camera, groupe, chargeur,
    cible: { x: -0.35, y: 0.5 },
    angle: { x: -0.35, y: 0.5 },
    glisse: false, dernierX: 0, dernierY: 0, raf: 0, ouvert: false, dernier: 0,
  };

  function redimensionner() {
    const l = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!l || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(l, h, false);
    camera.aspect = l / h;
    camera.updateProjectionMatrix();
  }

  function dessiner(dt) {
    if (!vue.ouvert) return;
    if (!vue.glisse) vue.cible.x += dt * 0.18;
    vue.angle.x += (vue.cible.x - vue.angle.x) * 0.08;
    vue.angle.y += (vue.cible.y - vue.angle.y) * 0.08;
    groupe.rotation.y = vue.angle.x;
    groupe.rotation.x = Math.max(-0.5, Math.min(0.5, vue.angle.y * 0.5));
    renderer.render(scene, camera);
  }

  function boucle(t) {
    vue.raf = 0;
    if (!vue.ouvert) return;
    const dt = vue.dernier ? Math.min(0.05, (t - vue.dernier) / 1000) : 0;
    vue.dernier = t;
    dessiner(dt);
    vue.raf = requestAnimationFrame(boucle);
  }

  canvas.addEventListener("pointerdown", (e) => {
    vue.glisse = true;
    vue.dernierX = e.clientX;
    vue.dernierY = e.clientY;
    canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!vue.glisse) return;
    vue.cible.x += (e.clientX - vue.dernierX) * 0.01;
    vue.cible.y += (e.clientY - vue.dernierY) * 0.01;
    vue.dernierX = e.clientX;
    vue.dernierY = e.clientY;
  });
  const relacher = () => { vue.glisse = false; };
  canvas.addEventListener("pointerup", relacher);
  canvas.addEventListener("pointercancel", relacher);
  canvas.addEventListener("pointerleave", relacher);

  if ("ResizeObserver" in window) new ResizeObserver(redimensionner).observe(canvas);
  else window.addEventListener("resize", redimensionner);

  vue.ouvrir = () => {
    vue.ouvert = true;
    vue.dernier = 0;
    redimensionner();
    if (!vue.raf) vue.raf = requestAnimationFrame(boucle);
  };
  vue.fermer = () => {
    vue.ouvert = false;
    if (vue.raf) cancelAnimationFrame(vue.raf);
    vue.raf = 0;
  };
  vue.charger = (url) => {
    const demande = ++chargement;
    vue.chargeur.load(url, (gltf) => {
      if (demande !== chargement) return;
      groupe.clear();
      const objet = gltf.scene;
      const boite = new THREE.Box3().setFromObject(objet);
      const taille = boite.getSize(new THREE.Vector3());
      const centre = boite.getCenter(new THREE.Vector3());
      objet.position.sub(centre);
      objet.scale.setScalar(4.2 / Math.max(taille.x, taille.y, taille.z, 0.001));
      groupe.add(objet);
      vue.erreur = "";
    }, undefined, () => {
      if (demande === chargement) vue.erreur = "Le modèle n'a pas pu être chargé.";
    });
  };
  return vue;
}

/**
 * Ouvre la boîte de dialogue 3D et charge le modèle (une seule fois par URL).
 * @param {string} url
 * @param {string} titre
 */
export function openModel(url, titre) {
  const dialog = document.getElementById("model-dialog");
  const canvas = document.getElementById("model-canvas");
  const caption = document.getElementById("model-caption");
  const message = document.getElementById("model-message");
  if (!dialog || !canvas) return;
  if (!etat) etat = creer(canvas);
  if (caption) caption.textContent = titre || "Aperçu 3D";
  if (message) message.textContent = "";
  if (etat.url !== url) {
    etat.url = url;
    etat.charger(url);
  }
  if (!dialog.open) dialog.showModal();
  etat.ouvrir();
  if (etat.erreur && message) message.textContent = etat.erreur;
}

/* Branche la fermeture une seule fois au chargement du module. */
const dialog = document.getElementById("model-dialog");
document.getElementById("model-close")?.addEventListener("click", () => dialog?.close());
dialog?.addEventListener("close", () => etat?.fermer());
