/* ==========================================================================
   Visionneuse 3D des expérimentations - Three.js r187 (vendor local).
   --------------------------------------------------------------------------
   Chargée à la demande (import dynamique) au premier clic sur « Voir en 3D » :
   - le GLB/glTF n'est téléchargé qu'à l'ouverture de la boîte de dialogue ;
   - rotation à la souris (glisser), auto-rotation douce quand on ne touche
     à rien, éclairage studio PMREM ;
   - paramètres administrés : animations (activation, vitesse, intensité),
     ambiance et couleurs, teinte/texture du modèle, texte de scène et points
     interactifs ;
   - boucle de rendu coupée à la fermeture, redimensionnement suivi.
   ========================================================================== */

import * as THREE from "./vendor/three.module.js";
import { GLTFLoader } from "./vendor/GLTFLoader.js";
import { RoomEnvironment } from "./vendor/RoomEnvironment.js";

let etat = null;
let chargement = 0;

const AMBIENCES = {
  studio: { background: "", accent: "#22d3ee", hemi: 0.5, key: 2.4, accentIntensity: 28, exposure: 1.05 },
  nuit: { background: "#050b14", accent: "#38bdf8", hemi: 0.28, key: 1.2, accentIntensity: 18, exposure: 0.95 },
  neon: { background: "#0d0618", accent: "#c084fc", hemi: 0.35, key: 1.5, accentIntensity: 36, exposure: 1.1 },
  chaud: { background: "#1a0f08", accent: "#fb923c", hemi: 0.4, key: 2.0, accentIntensity: 26, exposure: 1.05 },
  clair: { background: "#e9eff5", accent: "#0ea5e9", hemi: 0.85, key: 2.6, accentIntensity: 14, exposure: 1.0 },
};

function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
}

function normalizeHexColor(value) {
  const text = String(value || "").trim();
  if (!/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(text)) return "";
  const hex = text.slice(1).toLowerCase();
  return "#" + (hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex);
}

function safePointHref(value) {
  const url = String(value || "").trim().slice(0, 300);
  if (!url) return "";
  if (/^https:\/\//i.test(url)) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === "https:" && !parsed.username && !parsed.password) return parsed.href;
    } catch { /* URL invalide */ }
    return "";
  }
  if (/^\/(?!\/)/.test(url) && !url.includes("..")) return url;
  return "";
}

function safeTextureUrl(value) {
  const src = String(value || "").trim().slice(0, 400);
  if (!src || src.includes("..") || /[\s"'<>]/.test(src)) return "";
  if (/^\/api\/gallery\/[A-Za-z0-9_-]{8,64}(?:\?[A-Za-z0-9_%=&.-]*)?$/.test(src)) return src;
  if (/^\/assets\/[A-Za-z0-9._/-]{1,160}\.(?:png|jpe?g|webp|avif)(?:\?[A-Za-z0-9_%=&.-]*)?$/i.test(src)) return src;
  return "";
}

function renderPoints(points) {
  const container = document.getElementById("model-points");
  if (!container) return;
  container.textContent = "";
  const list = Array.isArray(points) ? points.slice(0, 20) : [];
  for (const raw of list) {
    if (!raw || typeof raw !== "object") continue;
    const label = String(raw.label || "").trim().slice(0, 60);
    const url = safePointHref(raw.url);
    if (!label && !url) continue;
    const point = document.createElement(url ? "a" : "span");
    point.className = "model-point";
    point.setAttribute("aria-label", label || "Point interactif");
    const description = String(raw.description || "").trim().slice(0, 160);
    if (description) point.title = description;
    if (url) {
      point.href = url;
      if (/^https:\/\//i.test(url)) {
        point.target = "_blank";
        point.rel = "noopener noreferrer";
      }
    }
    const dot = document.createElement("span");
    dot.className = "model-point-dot";
    dot.setAttribute("aria-hidden", "true");
    const text = document.createElement("span");
    text.className = "model-point-label";
    text.textContent = label || "Point";
    point.append(dot, text);
    container.append(point);
  }
  container.hidden = container.childElementCount === 0;
}

function renderSceneText(value) {
  const node = document.getElementById("model-scene-text");
  if (!node) return;
  const text = String(value || "").trim().slice(0, 200);
  node.textContent = text;
  node.hidden = !text;
}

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
  const hemi = new THREE.HemisphereLight(0xffffff, 0x0a1018, 0.5);
  scene.add(hemi);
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
    canvas, renderer, scene, camera, groupe, chargeur, hemi, cle, accent,
    cible: { x: -0.35, y: 0.5 },
    angle: { x: -0.35, y: 0.5 },
    mixer: null,
    reduit: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    options: {
      animationEnabled: true,
      animationSpeed: 1,
      animationIntensity: 1,
      ambience: "studio",
      backgroundColor: "",
      accentColor: "",
      modelColor: "",
      textureUrl: "",
    },
    texture: null,
    textureChargee: null,
    textureUrl: "",
    textureCharge: 0,
    glisse: false, dernierX: 0, dernierY: 0, raf: 0, ouvert: false, dernier: 0,
  };

  function appliquerCouleurMateriau(material, tint) {
    if (!material || !material.color) return;
    if (material.userData.__origColor === undefined) {
      material.userData.__origColor = "#" + material.color.getHexString();
    }
    material.color.set(tint || material.userData.__origColor);
  }

  function appliquerTextureMateriau(material, texture) {
    if (!material || !("map" in material)) return;
    if (material.userData.__origMap === undefined) {
      material.userData.__origMap = material.map || null;
    }
    const next = texture || material.userData.__origMap;
    if (material.map !== next) {
      material.map = next;
      material.needsUpdate = true;
    }
  }

  function appliquerMateriaux() {
    const tint = vue.options.modelColor;
    groupe.traverse((objet) => {
      if (!objet.isMesh || !objet.material) return;
      const materiaux = Array.isArray(objet.material) ? objet.material : [objet.material];
      for (const material of materiaux) {
        appliquerCouleurMateriau(material, tint);
        appliquerTextureMateriau(material, vue.textureChargee);
      }
    });
  }

  function appliquerTexture() {
    const url = vue.options.textureUrl || "";
    if (url === vue.textureUrl) {
      appliquerMateriaux();
      return;
    }
    vue.textureUrl = url;
    const demande = ++vue.textureCharge;
    if (vue.texture) {
      vue.texture.dispose();
      vue.texture = null;
    }
    vue.textureChargee = null;
    appliquerMateriaux();
    if (!url) return;
    new THREE.TextureLoader().load(
      url,
      (texture) => {
        if (demande !== vue.textureCharge) {
          texture.dispose();
          return;
        }
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.flipY = false;
        vue.texture = texture;
        vue.textureChargee = texture;
        appliquerMateriaux();
      },
      undefined,
      () => {
        if (demande === vue.textureCharge) vue.textureChargee = null;
      },
    );
  }

  function appliquerOptions() {
    const options = vue.options;
    const preset = AMBIENCES[options.ambience] || AMBIENCES.studio;
    const stage = canvas.closest(".model-stage");
    if (stage) {
      const fond = options.backgroundColor || preset.background
        || "radial-gradient(60% 60% at 50% 38%, var(--surface-2), var(--bg))";
      stage.style.setProperty("--model-bg", fond);
    }
    accent.color.set(options.accentColor || preset.accent);
    hemi.intensity = preset.hemi;
    cle.intensity = preset.key;
    accent.intensity = preset.accentIntensity;
    renderer.toneMappingExposure = preset.exposure;
    appliquerTexture();
  }
  vue.appliquerOptions = appliquerOptions;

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
    const speed = Math.max(0, Number(vue.options.animationSpeed) || 0);
    if (!vue.reduit && !vue.glisse && vue.options.animationEnabled && speed > 0) {
      vue.cible.x += dt * 0.18 * speed;
    }
    if (vue.mixer && vue.options.animationEnabled && !vue.reduit && speed > 0) {
      vue.mixer.update(dt * speed);
    }
    vue.angle.x += (vue.cible.x - vue.angle.x) * 0.08;
    vue.angle.y += (vue.cible.y - vue.angle.y) * 0.08;
    groupe.rotation.y = vue.angle.x;
    groupe.rotation.x = Math.max(-0.5, Math.min(0.5, vue.angle.y * 0.5 * vue.options.animationIntensity));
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

  vue.redimensionner = redimensionner;
  vue.ouvrir = () => {
    vue.ouvert = true;
    vue.dernier = 0;
    redimensionner();
    requestAnimationFrame(redimensionner);
    if (!vue.raf) vue.raf = requestAnimationFrame(boucle);
  };
  vue.fermer = () => {
    vue.ouvert = false;
    if (vue.raf) cancelAnimationFrame(vue.raf);
    vue.raf = 0;
  };
  vue.charger = (url) => {
    const demande = ++chargement;
    const message = document.getElementById("model-message");
    vue.erreur = "";
    vue.chargeur.load(url, (gltf) => {
      if (demande !== chargement) return;
      groupe.clear();
      if (vue.mixer) {
        vue.mixer.stopAllAction();
        vue.mixer = null;
      }
      const objet = gltf.scene;
      const boite = new THREE.Box3().setFromObject(objet);
      const taille = boite.getSize(new THREE.Vector3());
      const centre = boite.getCenter(new THREE.Vector3());
      objet.position.sub(centre);
      objet.scale.setScalar(4.2 / Math.max(taille.x, taille.y, taille.z, 0.001));
      groupe.add(objet);
      // Animations internes du modèle glTF (clips) : jouées en boucle avec la
      // vitesse choisie dans l'admin, en plus de la rotation automatique.
      if (Array.isArray(gltf.animations) && gltf.animations.length) {
        vue.mixer = new THREE.AnimationMixer(objet);
        for (const clip of gltf.animations) {
          const action = vue.mixer.clipAction(clip);
          action.setLoop(THREE.LoopRepeat, Infinity);
          action.play();
        }
      }
      appliquerMateriaux();
      vue.erreur = "";
      if (message) message.textContent = "";
    }, undefined, () => {
      if (demande !== chargement) return;
      vue.erreur = "Le modèle n'a pas pu être chargé.";
      if (message) message.textContent = vue.erreur;
    });
  };
  return vue;
}

/**
 * Ouvre la boîte de dialogue 3D et charge le modèle (une seule fois par URL).
 * @param {string} url
 * @param {string} titre
 * @param {object} options paramètres administrés (animations, ambiance, matière, points, texte)
 */
export function openModel(url, titre, options = {}) {
  const dialog = document.getElementById("model-dialog");
  const canvas = document.getElementById("model-canvas");
  const caption = document.getElementById("model-caption");
  const message = document.getElementById("model-message");
  if (!dialog || !canvas) return;
  if (!etat) etat = creer(canvas);
  if (caption) caption.textContent = titre || "Aperçu 3D";
  if (message) message.textContent = "";
  etat.options = {
    animationEnabled: options.animationEnabled !== false,
    animationSpeed: clampNumber(options.animationSpeed, 0, 5, 1),
    animationIntensity: clampNumber(options.animationIntensity, 0, 5, 1),
    ambience: AMBIENCES[options.ambience] ? options.ambience : "studio",
    backgroundColor: normalizeHexColor(options.backgroundColor),
    accentColor: normalizeHexColor(options.accentColor),
    modelColor: normalizeHexColor(options.modelColor),
    textureUrl: safeTextureUrl(options.textureUrl),
  };
  etat.appliquerOptions();
  renderPoints(options.interactivePoints);
  renderSceneText(options.sceneText);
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
