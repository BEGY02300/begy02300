/* ==========================================================================
   Fond 3D décoratif - Auguste (BEGY02300)
   Polyèdre filaire, anneaux et particules qui tournent lentement, suivent le
   pointeur et prennent la couleur d'accent du thème (sombre ou clair).
   Chargé à la demande : Three.js n'est téléchargé que si le canvas existe.
   ========================================================================== */

export async function initFond3D(canvas) {
  if (!canvas) return null;
  const THREE = await import("./vendor/three.module.js");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  } catch {
    return null;
  }
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 120);
  camera.position.set(0, 0, 13);
  const groupe = new THREE.Group();
  scene.add(groupe);

  const lireTheme = () => {
    const racine = getComputedStyle(document.documentElement);
    return {
      accent: racine.getPropertyValue("--accent").trim() || "#22d3ee",
      clair: document.documentElement.getAttribute("data-theme") === "light",
    };
  };
  let theme = lireTheme();

  const couleur1 = new THREE.Color(theme.accent);
  const couleur2 = couleur1.clone().offsetHSL(0.08, 0, 0.08);
  const cible1 = couleur1.clone();
  const cible2 = couleur2.clone();

  const fil = new THREE.LineSegments(
    new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(4.4, 1)),
    new THREE.LineBasicMaterial({ color: couleur1, transparent: true, opacity: 0.2 })
  );
  groupe.add(fil);

  const noyau = new THREE.LineSegments(
    new THREE.WireframeGeometry(new THREE.OctahedronGeometry(1.5, 0)),
    new THREE.LineBasicMaterial({ color: couleur2, transparent: true, opacity: 0.5 })
  );
  groupe.add(noyau);

  const anneau = new THREE.Mesh(
    new THREE.TorusGeometry(6.2, 0.015, 8, 160),
    new THREE.MeshBasicMaterial({ color: couleur2, transparent: true, opacity: 0.4 })
  );
  anneau.rotation.set(Math.PI * 0.38, 0, Math.PI * 0.12);
  groupe.add(anneau);

  const anneau2 = new THREE.Mesh(
    new THREE.TorusGeometry(4.4, 0.012, 8, 140),
    new THREE.MeshBasicMaterial({ color: couleur1, transparent: true, opacity: 0.3 })
  );
  anneau2.rotation.set(Math.PI * 0.6, 0, Math.PI * 0.3);
  groupe.add(anneau2);

  const compte = window.innerWidth < 760 ? 120 : 280;
  const positions = new Float32Array(compte * 3);
  for (let i = 0; i < compte; i += 1) {
    const r = 4.8 + Math.random() * 6.5;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = r * Math.sin(ph) * Math.cos(th);
    positions[i * 3 + 1] = r * Math.cos(ph) * 0.7;
    positions[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
  }
  const geoP = new THREE.BufferGeometry();
  geoP.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const particules = new THREE.Points(geoP, new THREE.PointsMaterial({
    color: couleur1, size: 0.07, transparent: true, opacity: 0.8, depthWrite: false, sizeAttenuation: true,
  }));
  groupe.add(particules);

  const appliquerTheme = () => {
    theme = lireTheme();
    cible1.set(theme.accent);
    cible2.copy(cible1).offsetHSL(0.08, 0, 0.08);
    const clair = theme.clair;
    // Sur fond clair, l'addition de lumière devient invisible : on baisse
    // l'opacité et on garde une couleur franche.
    fil.material.opacity = clair ? 0.32 : 0.2;
    noyau.material.opacity = clair ? 0.65 : 0.5;
    anneau.material.opacity = clair ? 0.5 : 0.4;
    anneau2.material.opacity = clair ? 0.4 : 0.3;
    particules.material.opacity = clair ? 0.55 : 0.8;
    particules.material.size = clair ? 0.09 : 0.07;
  };
  appliquerTheme();
  new MutationObserver(appliquerTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "style"] });

  const souris = { x: 0, y: 0 };
  const doux = { x: 0, y: 0 };
  window.addEventListener("pointermove", (e) => {
    souris.x = (e.clientX / window.innerWidth - 0.5) * 2;
    souris.y = (e.clientY / window.innerHeight - 0.5) * 2;
  }, { passive: true });

  function redimensionner() {
    const l = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    if (!l || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(l, h, false);
    camera.aspect = l / h;
    camera.updateProjectionMatrix();
  }
  if ("ResizeObserver" in window) new ResizeObserver(redimensionner).observe(canvas);
  else window.addEventListener("resize", redimensionner);
  redimensionner();

  let dernier = 0;
  let raf = 0;
  function boucle(t) {
    raf = 0;
    if (document.hidden) return;
    const dt = dernier ? Math.min(0.05, (t - dernier) / 1000) : 0;
    dernier = t;
    const temps = t / 1000;
    doux.x += (souris.x - doux.x) * 0.04;
    doux.y += (souris.y - doux.y) * 0.04;
    groupe.rotation.y = temps * 0.06 + doux.x * 0.35;
    groupe.rotation.x = doux.y * 0.28 + Math.sin(temps * 0.18) * 0.06;
    fil.rotation.z = temps * 0.05;
    noyau.rotation.x = temps * 0.35;
    noyau.rotation.y = temps * 0.22;
    particules.rotation.y = -temps * 0.02;
    anneau.rotation.z += dt * 0.05;
    anneau2.rotation.z -= dt * 0.07;
    camera.position.x = doux.x * 0.9;
    camera.position.y = -doux.y * 0.6;
    camera.lookAt(0, 0, 0);
    couleur1.lerp(cible1, 0.04);
    couleur2.lerp(cible2, 0.04);
    fil.material.color.copy(couleur1);
    particules.material.color.copy(couleur1);
    noyau.material.color.copy(couleur2);
    anneau.material.color.copy(couleur2);
    anneau2.material.color.copy(couleur1);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(boucle);
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !raf) { dernier = 0; raf = requestAnimationFrame(boucle); }
  });
  raf = requestAnimationFrame(boucle);
  return { destroy() { if (raf) cancelAnimationFrame(raf); renderer.dispose(); } };
}
