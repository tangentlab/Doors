/**
 * Hotspot System for A-Frame Video Sphere
 * Uses spherical coordinates (radius, azimuth, elevation) for consistent positioning
 */

/**
 * Spherical coordinates:
 * - radius: distance from center (consistent for all hotspots in layout)
 * - azimuth: horizontal rotation in degrees (0-360, where 0 = front, 90 = right, 180 = back, 270 = left)
 * - elevation: vertical rotation in degrees (-90 = bottom, 0 = center, 90 = top)
 */

const SPACE_TITLES = {
  entrance: "Entrance",
  funnel: "Funnel",
  heart: "Heart",
  lookout: "Lookout",
  bottoms: "Bottoms",
};

const SPACE_TEXT_MODELS = {
  entrance: "Entry_centered.gltf",
  funnel: "Funnel_Centered.gltf",
  heart: "Heart_Centered.gltf",
  lookout: "POV_Centered.gltf",
  bottoms: "Bottoms_Centered.gltf",
};

// Edit these settings to change the 3D titles' appearance.
const SPACE_TEXT_COLOR = "#32a852";
const SPACE_TEXT_HEIGHT = 34;
const SPACE_TEXT_MATERIAL = {
  color: SPACE_TEXT_COLOR,
  roughness: 0.65,
  metalness: 0,
};

// Fit the authored letters to a consistent world-space height.
AFRAME.registerComponent("environment-model", {
  init() {
    this.onLoaded = () => {
      const model = this.el.getObject3D("mesh");
      if (!model) return;
      this.textMaterial?.dispose();
      this.textMaterial = new THREE.MeshStandardMaterial(SPACE_TEXT_MATERIAL);
      // Measure in model coordinates, independent of the panorama's rotation.
      model.updateWorldMatrix(true, true);
      const inverse = model.matrixWorld.clone().invert();
      const bounds = new THREE.Box3();
      model.traverse((object) => {
        if (!object.isMesh) return;
        object.material = this.textMaterial;
        object.geometry.computeBoundingBox();
        const transform = new THREE.Matrix4().multiplyMatrices(
          inverse,
          object.matrixWorld,
        );
        bounds.union(
          object.geometry.boundingBox.clone().applyMatrix4(transform),
        );
      });
      const size = bounds.getSize(new THREE.Vector3());
      if (!Number.isFinite(size.y) || size.y <= 0) return;
      const center = bounds.getCenter(new THREE.Vector3());
      const scale = SPACE_TEXT_HEIGHT / size.y;
      model.scale.setScalar(scale);
      model.position.copy(center).multiplyScalar(-scale);
      this.el.parentElement
        .querySelector("a-text")
        ?.setAttribute("visible", false);
    };
    this.el.addEventListener("model-loaded", this.onLoaded);
  },
  remove() {
    this.el.removeEventListener("model-loaded", this.onLoaded);
    this.textMaterial?.dispose();
  },
});

// Turn off manual previews for the final release.
const ALLOW_SEASON_SWITCHING = true;

const SEASON_ASSETS = {
  winter: {
    entrance: "entrance",
    funnel: "funnel",
    heart: "heart",
    lookout: "lookout",
    bottoms: "bottoms",
  },
  spring: {
    entrance: "spring-entrance",
    funnel: "spring-funnel",
    heart: "spring-heart",
    lookout: "spring-lookout",
    bottoms: "spring-bottoms",
  },
  summer: {
    entrance: "summer-entrance",
    funnel: "summer-funnel",
    heart: "summer-heart",
    lookout: "summer-lookout",
    bottoms: "summer-bottoms",
  },
};

const SPACE_INFO = {
  entrance:
    "The threshold into Doors. Take a moment to look around, listen, and select a marker in the landscape when you are ready to move deeper into the site.",
  funnel:
    "An enveloping sound field shaped by stream recordings, contact microphones, and granular textures. Turning through the space reveals routes into the surrounding landscape.",
  heart:
    "A resonant listening space where sound and place meet. Its musical character is inspired by physical locations and trees within the site.",
  lookout:
    "A quieter place for observation and context. The restrained interaction leaves room to attend to the wider landscape and its layered history.",
  bottoms:
    "An archive embedded in the landscape. This area gathers trail-camera images, soundscape compositions, plant knowledge, and other traces of the site.",
};

// Adjust this value to make the sphere-to-sphere blink faster or slower.
// Use "normal" for the soft iris fade or "leaf" for the cutout.
const SPHERE_TRANSITION_STYLE = "leaf";
const SPHERE_TRANSITION_DURATION_MS = 4500;
const OVERLAY_FADE_DURATION_MS = 1500;
// Change to false to disable the zoom while keeping the iris transition.
const SPHERE_TRANSITION_ZOOM_ENABLED = true;

function startSphereTransition(transition) {
  if (!transition) return;
  const style = document.querySelector("#transition-style").value;
  transition.dataset.style = style;
  if (style === "leaf") {
    transition.style.setProperty("--leaf-angle", `${Math.random() * 360}deg`);
  }
  transition.classList.add("is-active");
}

// Change to false to remove the compass debugging label.
const DIRECTION_DEBUG_ENABLED = false;
// Hotspot text outline thickness.
const HOTSPOT_TEXT_OUTLINE_THICKNESS = 1;

/**
 * Keep an entity's local +Z face aligned with the active camera.
 *
 * The hotspot container is parented to the video sphere, which can have its own
 * rotation. Converting the camera's world quaternion into the hotspot's parent
 * space keeps the entire hotspot (button and label) facing the viewer.
 */
AFRAME.registerComponent("face-camera", {
  schema: {
    positiveZ: { default: false },
    yawFollow: { default: 0 },
    maxYaw: { default: 8 },
  },
  init() {
    this.cameraWorldPosition = new THREE.Vector3();
    this.cameraParentPosition = new THREE.Vector3();
    this.lookAtMatrix = new THREE.Matrix4();
    this.viewDirection = new THREE.Vector3();
    this.titleDirection = new THREE.Vector3();
    this.yawQuaternion = new THREE.Quaternion();
    this.yawAxis = new THREE.Vector3(0, 1, 0);
    this.followYaw = 0;
  },

  tick(time, delta) {
    const camera = this.el.sceneEl && this.el.sceneEl.camera;
    const parent = this.el.object3D.parent;
    if (!camera || !parent) return;

    camera.getWorldPosition(this.cameraWorldPosition);
    this.cameraParentPosition.copy(this.cameraWorldPosition);
    parent.worldToLocal(this.cameraParentPosition);

    // Build the facing rotation entirely in the hotspot parent's coordinate
    // space. This avoids Object3D.lookAt's limitations with rotated parents.
    this.lookAtMatrix.lookAt(
      this.data.positiveZ
        ? this.cameraParentPosition
        : this.el.object3D.position,
      this.data.positiveZ
        ? this.el.object3D.position
        : this.cameraParentPosition,
      this.el.object3D.up,
    );
    this.el.object3D.quaternion.setFromRotationMatrix(this.lookAtMatrix);

    if (this.data.yawFollow) {
      camera.getWorldDirection(this.viewDirection);
      this.el.object3D.getWorldPosition(this.titleDirection);
      this.titleDirection.sub(this.cameraWorldPosition);
      const viewYaw = Math.atan2(this.viewDirection.x, this.viewDirection.z);
      const titleYaw = Math.atan2(this.titleDirection.x, this.titleDirection.z);
      // Wrap at +/-180 degrees so crossing north never flips the title.
      const difference = Math.atan2(
        Math.sin(viewYaw - titleYaw),
        Math.cos(viewYaw - titleYaw),
      );
      const limit = THREE.MathUtils.degToRad(this.data.maxYaw);
      const target = THREE.MathUtils.clamp(
        difference * this.data.yawFollow,
        -limit,
        limit,
      );
      this.followYaw +=
        (target - this.followYaw) *
        (1 - Math.exp(-Math.max(delta || 0, 0) / 150));
      this.yawQuaternion.setFromAxisAngle(this.yawAxis, this.followYaw);
      this.el.object3D.quaternion.multiply(this.yawQuaternion);
    }
  },
});

// Decorative A-Frame text can sit in front of a hotspot and become the first
// raycast intersection. Disable raycasting on those meshes so the cursor reaches
// the actual button surface behind them.
AFRAME.registerComponent("raycast-pass-through", {
  init() {
    const disableRaycast = () => {
      this.el.object3D.traverse((object) => {
        if (object.isMesh) object.raycast = () => {};
      });
    };
    this.el.addEventListener("object3dset", disableRaycast);
    disableRaycast();
  },
});

AFRAME.registerComponent("ui-depth-order", {
  schema: { order: { type: "number", default: 1 } },
  init() {
    const applyOrder = () => {
      this.el.object3D.traverse((object) => {
        object.renderOrder = this.data.order;
        if (object.material) {
          object.material.depthTest = false;
          object.material.depthWrite = false;
          object.material.needsUpdate = true;
        }
      });
    };
    this.el.addEventListener("object3dset", applyOrder);
    applyOrder();
  },
});

/**
 * Add information POIs to an area's `infoHotspots` array. Each POI needs a
 * unique id, spherical azimuth/elevation, title, and description. `label` and
 * `color` are optional. Navigation links use the shared colors below so they
 * remain visually consistent across every area.
 */
const LINK_HOTSPOT_COLOR = "#d6deae";
const LINK_HOTSPOT_CONTRAST = "#172018";

const HOTSPOT_LAYOUTS = {
  entrance: {
    //
    radius: 250,
    orientation: -90, // yaw (Y-axis) degrees to align this video's forward direction
    hotspots: [
      {
        id: "entrance-door",
        azimuth: 90,
        elevation: 1,
        label: "To Funnel",
        onClick: () => window.hotspotManager.changeVideo("funnel"),
      },
    ],
    // infoHotspots: [
    //   {
    //     id: "entrance-info-threshold",
    //     azimuth: 20,
    //     elevation: 3,
    //     title: "The Threshold",
    //     description:
    //       "This entrance marks the transition from the surrounding world into the recorded landscape. Pause here to notice how the site changes through image and sound.",
    //   },
    // ],
  },
  funnel: {
    radius: 250,
    orientation: 0,
    hotspots: [
      {
        id: "funnel-top",
        azimuth: 270,
        elevation: 1,
        label: "To Entrance",
        onClick: () => window.hotspotManager.changeVideo("entrance"),
      },
      {
        id: "funnel-bottom",
        azimuth: 90,
        elevation: 1,
        label: "To Bottoms",
        onClick: () => window.hotspotManager.changeVideo("bottoms"),
      },
      {
        id: "funnel-heart",
        azimuth: 105,
        elevation: 1,
        label: "To Heart",
        onClick: () => window.hotspotManager.changeVideo("heart"),
      },
      {
        id: "funnel-lookout",
        azimuth: 40,
        elevation: 1,
        label: "To Lookout",
        onClick: () => window.hotspotManager.changeVideo("lookout"),
      },
    ],
    infoHotspots: [
      {
        id: "funnel-info-inner-sphere",
        azimuth: 135,
        elevation: 5,
        title: "Spring in Funnel",
        description:
          "Look around to explore this video overlay. Close it to return to your current season.",
        // Replace with the dedicated 360° overlay footage when available.
        video: {
          assetId: "spring-funnel",
          orientation: 0,
        },
      },
      {
        id: "funnel-info-sound-field",
        azimuth: 180,
        elevation: 5,
        title: "Sound Field",
        description:
          "Funnel combines stream recordings, contact microphones, and granular textures into an enveloping field. Turning through the space changes how these layers are perceived.",
      },
    ],
  },
  heart: {
    radius: 250,
    orientation: 0,
    hotspots: [
      {
        id: "heart-center",
        azimuth: 90,
        elevation: 1,
        label: "To Bottoms",
        onClick: () => window.hotspotManager.changeVideo("bottoms"),
      },
      {
        id: "heart-left",
        azimuth: 0,
        elevation: 1,
        label: "To Lookout",
        onClick: () => window.hotspotManager.changeVideo("lookout"),
      },
      {
        id: "heart-right",
        azimuth: 270,
        elevation: 1,
        label: "To Funnel",
        onClick: () => window.hotspotManager.changeVideo("funnel"),
      },
    ],
    infoHotspots: [
      {
        id: "heart-info-resonance",
        azimuth: 150,
        elevation: 4,
        title: "Site Resonance",
        description:
          "The musical character of Heart is inspired by physical locations and trees within the site, treating the landscape as a resonant instrument.",
      },
    ],
  },
  lookout: {
    radius: 250,
    orientation: 0,
    hotspots: [
      {
        id: "lookout-vista",
        azimuth: -45,
        elevation: 1,
        label: "To Funnel",
        onClick: () => window.hotspotManager.changeVideo("funnel"),
      },
      {
        id: "lookout-ground",
        azimuth: 200,
        elevation: 1,
        label: "To Bottoms",
        onClick: () => window.hotspotManager.changeVideo("bottoms"),
      },
      {
        id: "lookout-sky",
        azimuth: 280,
        elevation: 1,
        label: "To Heart",
        onClick: () => window.hotspotManager.changeVideo("heart"),
      },
    ],
    infoHotspots: [
      {
        id: "lookout-info-observation",
        azimuth: 100,
        elevation: 6,
        title: "A Place to Observe",
        description:
          "Lookout is intentionally quiet and restrained, offering a place to attend to the wider landscape and the histories layered within it.",
      },
    ],
  },
  bottoms: {
    radius: 250,
    orientation: 0,
    hotspots: [
      {
        id: "bottoms-water",
        azimuth: 270,
        elevation: 1,
        label: "To Heart",
        onClick: () => window.hotspotManager.changeVideo("heart"),
      },
      {
        id: "bottoms-rocks",
        azimuth: -60,
        elevation: 1,
        label: "To Lookout",
        onClick: () => window.hotspotManager.changeVideo("lookout"),
      },
    ],
    infoHotspots: [
      {
        id: "bottoms-info-archive",
        azimuth: 40,
        elevation: 4,
        title: "Living Archive",
        description:
          "Bottoms gathers traces of the site, including trail-camera images, soundscape compositions, plant knowledge, and other forms of shared observation.",
      },
    ],
  },
};

/**
 * Convert spherical coordinates to cartesian coordinates
 * @param {number} radius - distance from center
 * @param {number} azimuth - horizontal angle in degrees (0-360)
 * @param {number} elevation - vertical angle in degrees (-90 to 90)
 * @returns {object} cartesian coordinates {x, y, z}
 */
function sphericalToCartesian(radius, azimuth, elevation) {
  const azimuthRad = (azimuth * Math.PI) / 180;
  const elevationRad = (elevation * Math.PI) / 180;

  const x = radius * Math.cos(elevationRad) * Math.sin(azimuthRad);
  const y = radius * Math.sin(elevationRad);
  const z = -radius * Math.cos(elevationRad) * Math.cos(azimuthRad);

  return { x, y, z };
}

class HotspotManager {
  constructor(sceneSelector = "a-scene") {
    this.scene = document.querySelector(sceneSelector);
    this.currentHotspots = [];
    this.hotspotsContainer = null;
    this.currentVideoId = "entrance";
    this.arrivalSeason = calendarSeason(new Date());
    // Summer is the latest available landscape until fall footage is added.
    this.currentSeason = SEASON_ASSETS[this.arrivalSeason] ? this.arrivalSeason : "summer";
    this.isTransitioning = false;
    // Remember the last leg so an immediate return can face back along it.
    this.lastJourney = null;
    /** Active A-Frame streaming audio controller. */
    this.currentHotspotAudio = null;
    this.isAudioMuted = false;
    this.muteButton = document.querySelector("#mute-button");
    this.infoButton = document.querySelector("#info-button");
    this.infoBackdrop = document.querySelector("#info-panel-backdrop");
    this.infoPanel = document.querySelector("#info-panel");
    this.infoCloseButton = document.querySelector("#info-close");
    this.infoEyebrow = document.querySelector("#info-panel-eyebrow");
    this.infoHeading = document.querySelector("#info-panel-heading");
    this.infoDescription = document.querySelector("#info-panel-description");
    this.overlaySphere = document.querySelector("#overlay-video-sphere");
    this.overlayVideo = document.querySelector("#overlay-video");
    this.overlayStatus = document.querySelector("#overlay-video-status");
    this.directionDebug = document.querySelector("#direction-debug");
    this.seasonSelect = document.querySelector("#season-select");
    this.viewDirection = new THREE.Vector3();
    this.lastDirectionLabel = "";
    this.lastInfoFocus = null;
    this.infoCloseTimer = null;
    this.init();
  }

  init() {
    // Create container for hotspots
    this.hotspotsContainer = document.createElement("a-entity");
    this.hotspotsContainer.id = "hotspots-container";

    // Attach the hotspots container to the video sphere so hotspots rotate together with the video content.
    this.videoSphere = document.querySelector("#video-sphere");
    if (this.videoSphere) {
      this.videoSphere.appendChild(this.hotspotsContainer);
    } else {
      this.scene.appendChild(this.hotspotsContainer);
    }

    // Setup event listener for video changes
    this.setupVideoChangeListener();
    this.setupSceneControls();
    document.querySelector("#transition-style").value = SPHERE_TRANSITION_STYLE;
    this.setupInfoPanel();
    this.setupMuteButton();
    if (DIRECTION_DEBUG_ENABLED && this.directionDebug) {
      this.directionDebug.hidden = false;
      this.updateDirectionDebug();
    }
  }

  setupMuteButton() {
    this.muteButton?.addEventListener("click", (event) => {
      event.stopPropagation();
      this.isAudioMuted = !this.isAudioMuted;
      document.querySelectorAll("audio").forEach((audio) => {
        audio.muted = this.isAudioMuted;
      });
      if (this.currentHotspotAudio)
        this.currentHotspotAudio.setMuted(this.isAudioMuted);
      // A-Frame sound components use Web Audio rather than the asset's mute flag.
      const listener = this.scene.audioListener;
      if (listener) {
        if (this.isAudioMuted) {
          this.unmutedMasterVolume = listener.getMasterVolume();
        }
        listener.setMasterVolume(
          this.isAudioMuted ? 0 : (this.unmutedMasterVolume ?? 1),
        );
      }
      const label = this.isAudioMuted ? "Unmute audio" : "Mute audio";
      this.muteButton.setAttribute("aria-pressed", String(this.isAudioMuted));
      this.muteButton.setAttribute("aria-label", label);
      this.muteButton.title = label;
      if (!this.isAudioMuted && this.currentHotspotAudio) {
        this.currentHotspotAudio.resumeTracks().catch((error) => {
          console.warn("Space audio play failed:", error);
        });
      }
    });
  }

  setupSceneControls() {
    this.updateSeasonStatus();
    const panel = document.querySelector("#season-control");
    if (!panel) return;
    document.addEventListener("keydown", (event) => {
      if (
        event.shiftKey || event.key.toLowerCase() !== "s" ||
        event.ctrlKey || event.altKey || event.metaKey ||
        event.repeat || event.defaultPrevented || event.isComposing ||
        event.target.isContentEditable || event.target.matches?.("input, textarea") ||
        this.isInfoPanelOpen()
      ) return;

      event.preventDefault();
      panel.hidden = !panel.hidden;
      if (!panel.hidden) panel.querySelector("select:enabled").focus();
    });

    if (!this.seasonSelect) return;
    if (!ALLOW_SEASON_SWITCHING) {
      this.seasonSelect.hidden = true;
      this.seasonSelect.labels[0].hidden = true;
      this.seasonSelect.disabled = true;
      return;
    }
    this.seasonSelect.value = this.currentSeason;
    this.seasonSelect.addEventListener("change", () => {
      this.changeSeason(this.seasonSelect.value);
    });
  }

  updateSeasonStatus() {
    const label = this.currentSeason[0].toUpperCase() + this.currentSeason.slice(1);
    document.querySelector("#scene-season").textContent =
      SEASON_ASSETS[this.arrivalSeason] ? label : `Fall · ${label} preview`;
  }

  getAssetId(spaceId, season = this.currentSeason) {
    return SEASON_ASSETS[season]?.[spaceId] || null;
  }

  updateDirectionDebug() {
    const camera = this.scene?.camera;
    if (camera) {
      camera.getWorldDirection(this.viewDirection);
      const heading = this.normalizeHeading(
        (Math.atan2(this.viewDirection.x, -this.viewDirection.z) * 180) /
          Math.PI,
      );
      const directions = ["NORTH", "EAST", "SOUTH", "WEST"];
      const direction =
        directions[Math.round(heading / 90) % directions.length];
      const degrees = String(Math.round(heading) % 360).padStart(3, "0");
      const label = `${direction} · ${degrees}°`;
      if (label !== this.lastDirectionLabel) {
        this.directionDebug.value = label;
        this.lastDirectionLabel = label;
      }
    }

    window.requestAnimationFrame(() => this.updateDirectionDebug());
  }

  setupInfoPanel() {
    if (!this.infoButton || !this.infoBackdrop || !this.infoCloseButton) return;

    this.infoButton.addEventListener("click", () => this.openInfoPanel());
    this.infoCloseButton.addEventListener("click", () => this.closeInfoPanel());
    this.infoBackdrop.addEventListener("click", (event) => {
      if (event.target === this.infoBackdrop) this.closeInfoPanel();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && this.isInfoPanelOpen()) {
        this.closeInfoPanel();
      }
      if (event.key === "Tab" && this.isInfoPanelOpen()) {
        this.keepInfoFocusInside(event);
      }
    });
  }

  isInfoPanelOpen() {
    return Boolean(this.infoBackdrop?.classList.contains("is-open"));
  }

  openInfoPanel(content = null) {
    if (!this.infoBackdrop) return;
    window.clearTimeout(this.infoCloseTimer);
    if (!this.isInfoPanelOpen()) this.lastInfoFocus = document.activeElement;
    this.closeVideoOverlay();
    if (content) {
      if (this.infoEyebrow) {
        this.infoEyebrow.textContent = content.eyebrow || "Point of interest";
      }
      if (this.infoHeading) this.infoHeading.textContent = content.title;
      if (this.infoDescription) {
        this.infoDescription.textContent = content.description;
      }
    } else {
      this.updateInfoPanel(this.currentVideoId);
    }

    this.infoBackdrop.hidden = false;
    this.infoOpenFrame = window.requestAnimationFrame(() => {
      this.infoBackdrop.classList.add("is-open");
      this.infoButton?.setAttribute("aria-expanded", "true");
      this.infoCloseButton?.focus();
    });
  }

  openInfoHotspot(hotspot) {
    this.openInfoPanel({
      eyebrow: "Point of interest",
      title: hotspot.title,
      description: hotspot.description,
    });
    if (hotspot.video) this.openVideoOverlay(hotspot.video);
  }

  openVideoOverlay(video) {
    if (!this.overlayVideo || !this.overlaySphere) return;
    this.infoBackdrop.classList.add("is-video-overlay");
    this.overlayStatus.textContent = "Loading video…";
    const asset = document.getElementById(video.assetId);
    this.overlaySphere.setAttribute("src", `#${asset.id}-still`);
    this.overlayStatus.hidden = window.landscapePlayback.imageOnly;
    this.overlayVideo.onplaying = () => {
      this.overlayStatus.hidden = true;
      this.overlaySphere.setAttribute("src", "#overlay-video");
    };
    this.overlayVideo.onerror = () => {
      this.overlayStatus.hidden = false;
      this.overlayStatus.textContent =
        "This video could not be loaded. Close to return to the landscape.";
    };
    this.overlaySphere.setAttribute(
      "rotation",
      `0 ${video.orientation ?? 0} 0`,
    );
    this.overlaySphere.removeAttribute("animation__overlayfade");
    this.overlaySphere.setAttribute("material", "transparent", true);
    this.overlaySphere.setAttribute("material", "opacity", 1);
    this.overlaySphere.setAttribute("visible", true);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      this.overlaySphere.setAttribute("animation__overlayfade", {
        property: "material.opacity",
        from: 0,
        to: 1,
        dur: OVERLAY_FADE_DURATION_MS,
        easing: "easeInOutSine",
      });
    }
    this.hotspotsContainer.setAttribute("visible", false);
    this.hotspotsContainer.querySelectorAll(".clickable").forEach((el) => {
      el.classList.remove("clickable");
      el.classList.add("overlay-disabled");
    });
    this.environmentTitle?.setAttribute("visible", false);
    this.overlayPausedAudio =
      this.currentHotspotAudio && !this.currentHotspotAudio.paused
        ? this.currentHotspotAudio
        : null;
    this.overlayPausedAudio?.pauseTracks();
    if (window.landscapePlayback.imageOnly) return;
    this.overlayVideo.src = asset.dataset.src;
    this.overlayVideo.play().catch(() => {
      this.overlayStatus.hidden = false;
      this.overlayStatus.textContent =
        "Video playback is unavailable. Close to return to the landscape.";
    });
  }

  closeVideoOverlay() {
    if (!this.infoBackdrop?.classList.contains("is-video-overlay")) return;
    this.infoBackdrop.classList.remove("is-video-overlay");
    this.overlayVideo.pause();
    this.overlayVideo.onplaying = null;
    this.overlayVideo.onerror = null;
    this.overlayVideo.removeAttribute("src");
    this.overlayVideo.load();
    this.overlaySphere.removeAttribute("animation__overlayfade");
    this.overlaySphere.setAttribute("visible", false);
    this.overlaySphere.setAttribute("material", "opacity", 0);
    this.overlayStatus.hidden = true;
    this.hotspotsContainer.setAttribute("visible", true);
    this.hotspotsContainer
      .querySelectorAll(".overlay-disabled")
      .forEach((el) => {
        el.classList.remove("overlay-disabled");
        el.classList.add("clickable");
      });
    this.environmentTitle?.setAttribute("visible", true);
    this.overlayPausedAudio?.resumeTracks().catch(() => {});
    this.overlayPausedAudio = null;
  }

  closeInfoPanel({ restoreFocus = true } = {}) {
    if (!this.infoBackdrop) return;
    window.cancelAnimationFrame(this.infoOpenFrame);
    this.closeVideoOverlay();
    this.infoBackdrop.classList.remove("is-open");
    this.infoButton?.setAttribute("aria-expanded", "false");

    const finishClose = () => {
      this.infoBackdrop.hidden = true;
      if (restoreFocus) {
        const focusTarget = this.lastInfoFocus || this.infoButton;
        focusTarget?.focus();
      }
    };

    this.infoCloseTimer = window.setTimeout(finishClose, 180);
  }

  keepInfoFocusInside(event) {
    const focusable = this.infoPanel?.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    );
    if (!focusable?.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  setupVideoChangeListener() {
    const videoSphere = document.querySelector("#video-sphere");
    if (!videoSphere) return;

    this.loadHotspotsForVideo(this.currentVideoId);
    this.applyVideoOrientation(this.currentVideoId);
    this.updateSpaceTitle(this.currentVideoId);
    this.playSpaceAudio(this.currentVideoId);

    // Listen for panorama source changes across seasons.
    const observer = new MutationObserver(() => {
      const currentSrc = videoSphere.getAttribute("src");
      if (currentSrc) {
        const assetId = currentSrc.replace("#", "").replace(/-still$/, "");
        const videoId = Object.keys(SEASON_ASSETS[this.currentSeason]).find(
          (spaceId) => SEASON_ASSETS[this.currentSeason][spaceId] === assetId,
        );
        if (!videoId) return;
        if (videoId !== this.currentVideoId) {
          this.currentVideoId = videoId;
          this.loadHotspotsForVideo(videoId);
          this.applyVideoOrientation(videoId);
          this.updateSpaceTitle(videoId);
          this.playSpaceAudio(videoId);
          console.log(`HotspotManager: Changed hotspots to "${videoId}"`);
        }
      }
    });

    observer.observe(videoSphere, {
      attributes: true,
      attributeFilter: ["src"],
    });
  }

  async changeSeason(season) {
    if (
      this.isTransitioning ||
      !ALLOW_SEASON_SWITCHING ||
      season === this.currentSeason ||
      !SEASON_ASSETS[season]
    ) {
      if (this.seasonSelect) this.seasonSelect.value = this.currentSeason;
      return;
    }

    const assetId = this.getAssetId(this.currentVideoId, season);
    const asset = assetId && document.querySelector(`#${assetId}`);
    const transition = document.querySelector("#sphere-transition");
    if (!asset || !this.videoSphere) return;

    if (this.isInfoPanelOpen()) this.closeInfoPanel({ restoreFocus: false });
    this.isTransitioning = true;
    this.hotspotsContainer.setAttribute("visible", false);
    transition?.style.setProperty(
      "--sphere-transition-duration",
      `${SPHERE_TRANSITION_DURATION_MS}ms`,
    );
    startSphereTransition(transition);
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const duration = reducedMotion ? 160 : SPHERE_TRANSITION_DURATION_MS;

    await new Promise((resolve) => window.setTimeout(resolve, duration / 2));
    this.currentSeason = season;
    this.updateSeasonStatus();
    window.landscapePlayback.display(this.videoSphere, asset);
    document.querySelectorAll("a-assets video").forEach((video) => {
      if (video !== asset) video.pause();
    });

    await new Promise((resolve) => window.setTimeout(resolve, duration / 2));
    transition?.classList.remove("is-active");
    this.hotspotsContainer.setAttribute("visible", true);
    this.isTransitioning = false;
  }

  loadHotspotsForVideo(videoId) {
    // Clear existing hotspots
    this.clearHotspots();

    // Get hotspots for this video
    const layout = HOTSPOT_LAYOUTS[videoId];
    if (!layout) return;

    const { radius, hotspots = [], infoHotspots = [] } = layout;

    // Create hotspots
    hotspots.forEach((hotspot) => {
      this.createHotspot(hotspot, radius);
    });

    infoHotspots.forEach((hotspot) => {
      this.createHotspot(
        {
          ...hotspot,
          type: "info",
          label: hotspot.label || hotspot.title,
          color: hotspot.color || "#d6deae",
          onClick: () => this.openInfoHotspot(hotspot),
        },
        radius,
      );
    });

    this.currentHotspots = [...hotspots, ...infoHotspots];
    this.currentRadius = radius;
  }

  createHotspot(hotspotData, radius) {
    const hotspot = document.createElement("a-entity");
    hotspot.id = hotspotData.id;
    hotspot.setAttribute("class", "hotspot");

    // Convert spherical to cartesian coordinates
    const cartesian = sphericalToCartesian(
      radius,
      hotspotData.azimuth,
      hotspotData.elevation,
    );
    hotspot.setAttribute(
      "position",
      `${cartesian.x} ${cartesian.y} ${cartesian.z}`,
    );
    hotspot.setAttribute("face-camera", "");

    // Store spherical data on the element for easy access
    hotspot.hotspotData = hotspotData;
    hotspot.radius = radius;

    // One activation handler is shared by every raycastable part of a POI.
    const activateHotspot = (e) => {
      e.stopPropagation();
      const clickSound = document.querySelector("#click-sound");
      if (clickSound) {
        try {
          clickSound.currentTime = 0;
          clickSound.play();
        } catch (err) {
          /* ignore autoplay/security errors */
        }
      }
      hotspotData.onClick();
    };

    const hotspotColor =
      hotspotData.type === "info" ? hotspotData.color : LINK_HOTSPOT_COLOR;

    // A dark outer ring gives navigation links a stable edge against both
    // light and dark parts of the panoramic footage.
    if (hotspotData.type !== "info") {
      const contrastRing = document.createElement("a-circle");
      contrastRing.setAttribute("radius", "6.5");
      contrastRing.setAttribute("position", "0 0 -0.1");
      contrastRing.setAttribute("color", LINK_HOTSPOT_CONTRAST);
      contrastRing.setAttribute("opacity", "0.9");
      contrastRing.setAttribute("side", "double");
      contrastRing.setAttribute("ui-depth-order", "order: 1");
      hotspot.appendChild(contrastRing);
    }

    // Visual representation (circle)
    const visual = document.createElement("a-circle");
    visual.setAttribute("class", "clickable");
    visual.setAttribute("radius", hotspotData.type === "info" ? "8" : "5");
    visual.setAttribute("color", hotspotColor);
    visual.setAttribute("opacity", "0.95");
    visual.setAttribute("ui-depth-order", "order: 2");
    // A-Frame circles and text have opposite front-face directions. Rendering
    // both sides keeps the button visible and raycastable while its parent
    // billboards toward the camera.
    visual.setAttribute("side", "double");
    visual.setAttribute(
      "animation__scale-in",
      "property: scale; from: 0 0 0; to: 1 1 1; duration: 300; easing: easeInOutQuad",
    );

    // Hover effects
    visual.setAttribute(
      "event-set__mouseenter",
      "scale: 1.3 1.3 1.3; opacity: 1",
    );
    visual.setAttribute("event-set__mouseleave", "scale: 1 1 1; opacity: 0.95");

    // Change OS mouse cursor when hovering hotspots (desktop)
    visual.addEventListener("mouseenter", () => {
      document.body.style.cursor = "pointer";
    });
    visual.addEventListener("mouseleave", () => {
      document.body.style.cursor = "";
    });

    // Mouse down/up visual feedback (scales the visual slightly) — works for mouse and cursor events
    visual.addEventListener("mousedown", () => {
      visual.object3D.scale.set(0.8, 0.8, 0.8);
    });
    visual.addEventListener("mouseup", () => {
      visual.object3D.scale.set(1, 1, 1);
    });

    // Click handler (works for mouse & VR).
    visual.addEventListener("click", activateHotspot);

    if (hotspotData.type !== "info") {
      hotspot.appendChild(visual);
    }

    const infoLabelWidth = hotspotData.label
      ? Math.min(96, Math.max(52, hotspotData.label.length * 4.5 + 12))
      : 52;
    const infoIconX = -(infoLabelWidth / 2 + 15);

    if (hotspotData.type === "info") {
      const infoButton = document.createElement("a-circle");
      infoButton.setAttribute("class", "clickable");
      infoButton.setAttribute("radius", "6");
      infoButton.setAttribute("position", `${infoIconX} 11 0.2`);
      infoButton.setAttribute("color", hotspotData.color);
      infoButton.setAttribute("opacity", "0.95");
      infoButton.setAttribute("side", "double");
      infoButton.setAttribute("ui-depth-order", "order: 2");
      infoButton.addEventListener("click", activateHotspot);
      infoButton.addEventListener("mouseenter", () => {
        document.body.style.cursor = "pointer";
      });
      infoButton.addEventListener("mouseleave", () => {
        document.body.style.cursor = "";
      });
      hotspot.appendChild(infoButton);

      const infoGlyph = document.createElement("a-text");
      infoGlyph.setAttribute("value", "i");
      infoGlyph.setAttribute("position", `${infoIconX} 11 0.4`);
      infoGlyph.setAttribute("align", "center");
      infoGlyph.setAttribute("anchor", "center");
      infoGlyph.setAttribute("baseline", "center");
      infoGlyph.setAttribute("width", "18");
      infoGlyph.setAttribute("scale", "10 10 10");
      infoGlyph.setAttribute("color", "#172018");
      infoGlyph.setAttribute("side", "double");
      infoGlyph.setAttribute("raycast-pass-through", "");
      infoGlyph.setAttribute("ui-depth-order", "order: 3");
      hotspot.appendChild(infoGlyph);
    }

    // Optional: Add label (positioned above the hotspot and facing the camera)
    if (hotspotData.label) {
      const isInfoHotspot = hotspotData.type === "info";
      const labelY = isInfoHotspot ? 11 : 10;
      const labelBaseline = isInfoHotspot ? "center" : "bottom";
      const labelWidth = isInfoHotspot ? "38" : "30";

      // Layer dark text copies behind the label to create an outline without
      // using a rectangular back panel.
      const diagonalOutlineOffset = HOTSPOT_TEXT_OUTLINE_THICKNESS / Math.SQRT2;
      [
        [-HOTSPOT_TEXT_OUTLINE_THICKNESS, 0],
        [HOTSPOT_TEXT_OUTLINE_THICKNESS, 0],
        [0, -HOTSPOT_TEXT_OUTLINE_THICKNESS],
        [0, HOTSPOT_TEXT_OUTLINE_THICKNESS],
        [-diagonalOutlineOffset, -diagonalOutlineOffset],
        [-diagonalOutlineOffset, diagonalOutlineOffset],
        [diagonalOutlineOffset, -diagonalOutlineOffset],
        [diagonalOutlineOffset, diagonalOutlineOffset],
      ].forEach(([offsetX, offsetY]) => {
        const outline = document.createElement("a-text");
        outline.setAttribute("value", hotspotData.label);
        outline.setAttribute("position", `${offsetX} ${labelY + offsetY} 0.1`);
        outline.setAttribute("align", "center");
        outline.setAttribute("anchor", "center");
        outline.setAttribute("baseline", labelBaseline);
        outline.setAttribute("width", labelWidth);
        outline.setAttribute("scale", "6 6 6");
        outline.setAttribute("color", "#172018");
        outline.setAttribute("side", "double");
        outline.setAttribute("raycast-pass-through", "");
        outline.setAttribute("ui-depth-order", "order: 2");
        hotspot.appendChild(outline);
      });

      const label = document.createElement("a-text");
      label.setAttribute("value", hotspotData.label);
      // Position above the visual circle (circle radius is 5)
      label.setAttribute("position", `0 ${labelY} 0.2`);
      label.setAttribute("align", "center");
      label.setAttribute("anchor", "center");
      label.setAttribute("baseline", labelBaseline);
      // Wider width so the text is readable and increase scale for larger text
      label.setAttribute("width", labelWidth);
      label.setAttribute("scale", "6 6 6");
      label.setAttribute(
        "color",
        isInfoHotspot ? "#f3f1e9" : LINK_HOTSPOT_COLOR,
      );
      // Use double-sided so it remains visible from different angles
      label.setAttribute("side", "double");
      label.setAttribute("raycast-pass-through", "");
      label.setAttribute("ui-depth-order", "order: 3");

      hotspot.appendChild(label);
    }

    this.hotspotsContainer.appendChild(hotspot);
  }

  clearHotspots() {
    this.hotspotsContainer.innerHTML = "";
    this.currentHotspots = [];
  }

  // Method to update hotspot position using spherical coordinates
  updateHotspotPosition(hotspotId, azimuth, elevation) {
    const hotspot = document.querySelector(`#${hotspotId}`);
    if (hotspot) {
      const cartesian = sphericalToCartesian(
        hotspot.radius,
        azimuth,
        elevation,
      );
      hotspot.setAttribute(
        "position",
        `${cartesian.x} ${cartesian.y} ${cartesian.z}`,
      );

      // Update in data structure
      if (hotspot.hotspotData) {
        hotspot.hotspotData.azimuth = azimuth;
        hotspot.hotspotData.elevation = elevation;
      }
    }
  }

  // Method to update hotspot radius (distance from center)
  updateHotspotRadius(newRadius) {
    this.currentRadius = newRadius;
    const hotspots = this.hotspotsContainer.querySelectorAll(".hotspot");
    hotspots.forEach((hotspot) => {
      if (hotspot.hotspotData) {
        const cartesian = sphericalToCartesian(
          newRadius,
          hotspot.hotspotData.azimuth,
          hotspot.hotspotData.elevation,
        );
        hotspot.setAttribute(
          "position",
          `${cartesian.x} ${cartesian.y} ${cartesian.z}`,
        );
        hotspot.radius = newRadius;
      }
    });
  }

  // Method to add a new hotspot to current video
  addHotspot(hotspotData) {
    this.createHotspot(hotspotData, this.currentRadius);
    this.currentHotspots.push(hotspotData);
  }

  // Method to get all current hotspots with their spherical coordinates
  getHotspots() {
    return this.currentHotspots;
  }

  // Method to get hotspot by ID
  getHotspotById(hotspotId) {
    const hotspot = document.querySelector(`#${hotspotId}`);
    if (hotspot && hotspot.hotspotData) {
      return {
        ...hotspot.hotspotData,
        radius: hotspot.radius,
      };
    }
    return null;
  }

  updateSpaceTitle(spaceId) {
    const title = document.querySelector("#space-title");
    if (title) title.textContent = SPACE_TITLES[spaceId] || spaceId;
    this.updateEnvironmentModel(spaceId);
    this.updateInfoPanel(spaceId);
  }

  updateEnvironmentModel(spaceId) {
    if (this.environmentModelSpace === spaceId) return;
    this.environmentModelSpace = spaceId;
    this.environmentTitle?.remove();

    const title = document.createElement("a-entity");
    title.id = "3dtext";
    const position = sphericalToCartesian(250, 0, 15);
    title.setAttribute("position", position);
    title.setAttribute(
      "face-camera",
      "positiveZ: false; yawFollow: 0.25; maxYaw: 12",
    );
    const fallback = document.createElement("a-text");
    fallback.setAttribute("value", SPACE_TITLES[spaceId] || spaceId);
    fallback.setAttribute("align", "center");
    fallback.setAttribute("color", SPACE_TEXT_COLOR);
    fallback.setAttribute("width", "200");
    fallback.setAttribute("side", "double");
    fallback.setAttribute("raycast-pass-through", "");
    title.appendChild(fallback);

    const file = SPACE_TEXT_MODELS[spaceId];
    if (file) {
      const model = document.createElement("a-entity");
      model.setAttribute("environment-model", "");
      model.setAttribute("raycast-pass-through", "");
      model.setAttribute(
        "gltf-model",
        `url(../media/models/GLTF_Oct22/${file})`,
      );
      title.appendChild(model);
    }
    // Anchor to the panorama so the title stays in the environment while panning.
    (this.videoSphere || this.scene).appendChild(title);
    this.environmentTitle = title;
  }

  updateInfoPanel(spaceId) {
    const spaceTitle = SPACE_TITLES[spaceId] || spaceId;
    if (this.infoEyebrow) this.infoEyebrow.textContent = "About this place";
    if (this.infoHeading) this.infoHeading.textContent = spaceTitle;
    if (this.infoDescription) {
      this.infoDescription.textContent =
        SPACE_INFO[spaceId] || "Explore this place through sight and sound.";
    }
    this.infoButton?.setAttribute("aria-label", `About ${spaceTitle}`);
  }

  /** Select the configured streams for the active space. */
  playSpaceAudio(spaceId) {
    const controller = this.scene.components["space-audio"];
    if (!controller) {
      this.scene.addEventListener(
        "loaded",
        () => this.playSpaceAudio(this.currentVideoId),
        { once: true },
      );
      return;
    }
    controller.setMuted(this.isAudioMuted);
    controller.select(spaceId);
    this.currentHotspotAudio = controller;
  }

  // Method to change video
  async changeVideo(videoId) {
    if (this.isTransitioning || videoId === this.currentVideoId) return;

    const fromVideoId = this.currentVideoId;
    const departureHeading = this.getViewHeading();
    const isReturnJourney =
      this.lastJourney?.from === videoId &&
      this.lastJourney?.to === fromVideoId;
    const arrivalHeading = isReturnJourney
      ? this.normalizeHeading(this.lastJourney.heading + 180)
      : departureHeading;

    if (this.isInfoPanelOpen()) {
      this.closeInfoPanel({ restoreFocus: false });
    }

    const videoSphere = document.querySelector("#video-sphere");
    const assetId = this.getAssetId(videoId);
    const newVideo = assetId && document.querySelector(`#${assetId}`);
    const transition = document.querySelector("#sphere-transition");
    if (!videoSphere || !newVideo) return;

    if (this.isInfoPanelOpen()) this.closeInfoPanel({ restoreFocus: false });
    this.isTransitioning = true;
    this.hotspotsContainer.setAttribute("visible", false);
    transition?.style.setProperty(
      "--sphere-transition-duration",
      `${SPHERE_TRANSITION_DURATION_MS}ms`,
    );
    document.body.style.setProperty(
      "--sphere-transition-duration",
      `${SPHERE_TRANSITION_DURATION_MS}ms`,
    );
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (SPHERE_TRANSITION_ZOOM_ENABLED && !reducedMotion) {
      document.body.classList.add("sphere-zoom-active");
    }
    startSphereTransition(transition);

    const transitionDuration = reducedMotion
      ? 160
      : SPHERE_TRANSITION_DURATION_MS;

    // Swap the texture at the moment the iris is fully closed.
    await new Promise((resolve) =>
      window.setTimeout(resolve, transitionDuration / 2),
    );
    window.landscapePlayback.display(videoSphere, newVideo);
    document.querySelectorAll("a-assets video").forEach((video) => {
      if (video !== newVideo) video.pause();
    });
    this.setViewHeading(arrivalHeading);
    this.lastJourney = isReturnJourney
      ? null
      : { from: fromVideoId, to: videoId, heading: departureHeading };

    await new Promise((resolve) =>
      window.setTimeout(resolve, transitionDuration / 2),
    );
    transition?.classList.remove("is-active");
    document.body.classList.remove("sphere-zoom-active");
    this.hotspotsContainer.setAttribute("visible", true);
    this.isTransitioning = false;
  }

  normalizeHeading(degrees) {
    return ((degrees % 360) + 360) % 360;
  }

  // Keep the visitor's horizontal view stable while the panorama changes.
  getViewHeading() {
    const camera = this.scene?.querySelector("[camera]");
    const rotation = camera?.getAttribute("rotation");
    return this.normalizeHeading(rotation?.y || 0);
  }

  setViewHeading(heading) {
    const camera = this.scene?.querySelector("[camera]");
    if (!camera || typeof heading !== "number") return;
    const rotation = camera.getAttribute("rotation") || { x: 0, y: 0, z: 0 };
    camera.setAttribute("rotation", {
      x: rotation.x,
      y: this.normalizeHeading(heading),
      z: rotation.z,
    });
  }

  // Apply configured orientation (yaw) for a given video so the forward direction stays consistent
  applyVideoOrientation(videoId) {
    const layout = HOTSPOT_LAYOUTS[videoId];
    if (!layout || typeof layout.orientation === "undefined") return;
    if (!this.videoSphere)
      this.videoSphere = document.querySelector("#video-sphere");
    if (!this.videoSphere) return;
    const yaw = layout.orientation;
    // Set Y rotation; keep X/Z at 0 for typical video spheres
    this.videoSphere.setAttribute("rotation", `0 ${yaw} 0`);
  }

  // Set orientation for a video (degrees yaw) — updates layout and applies immediately if active
  setVideoOrientation(videoId, yawDegrees) {
    if (!HOTSPOT_LAYOUTS[videoId])
      HOTSPOT_LAYOUTS[videoId] = { radius: 250, hotspots: [] };

    HOTSPOT_LAYOUTS[videoId].orientation = yawDegrees;
    if (this.currentVideoId === videoId) this.applyVideoOrientation(videoId);
  }

  // Get orientation for a video (degrees yaw)
  getVideoOrientation(videoId) {
    const layout = HOTSPOT_LAYOUTS[videoId];
    return layout ? layout.orientation : undefined;
  }
}

// Initialize on page load
document.addEventListener("DOMContentLoaded", () => {
  window.hotspotManager = new HotspotManager("a-scene");

  const entrance = document.getElementById(window.hotspotManager.getAssetId("entrance"));
  window.landscapePlayback.display(document.querySelector("#video-sphere"), entrance);
});

document.addEventListener("DOMContentLoaded", () => {
  const dateElement = document.querySelector("#scene-date");
  if (!dateElement) return;
  const formatter = new Intl.DateTimeFormat(undefined, {
    year: "numeric", month: "short", day: "numeric",
  });
  let timer;
  function refreshDate() {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    dateElement.dateTime = `${now.getFullYear()}-${month}-${day}`;
    dateElement.textContent = formatter.format(now);
    const midnight = new Date(now);
    midnight.setHours(24, 0, 0, 0);
    clearTimeout(timer);
    timer = setTimeout(refreshDate, midnight - now);
  }
  refreshDate();
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refreshDate();
  });
});
