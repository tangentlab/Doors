/* global AFRAME */
// Media elements stream indefinitely; A-Frame's buffered sound loader cannot.
AFRAME.registerComponent("space-audio", {
  init() {
    this.tracks = [];
    this.isMuted = false;
    this.suspended = false;
    this.paused = true;
    this.unlocked = false;
    this.config = {};
    this.eye = new THREE.Vector3();
    this.forward = new THREE.Vector3();
    this.direction = new THREE.Vector3();
    this.ready = fetch("../config/space-audio.json")
      .then((response) => {
        if (!response.ok) throw new Error(`Audio configuration: ${response.status}`);
        return response.json();
      })
      .then((config) => {
        this.config = config;
        if (this.spaceId) this.select(this.spaceId);
      })
      .catch((error) => console.warn("Space audio unavailable:", error));
    this.onGesture = () => {
      this.unlocked = true;
      const context = THREE.AudioContext.getContext();
      if (context.state === "suspended") context.resume().catch(console.warn);
      if (!this.suspended) this.resumeTracks();
    };
    window.addEventListener("click", this.onGesture);
    window.addEventListener("keydown", this.onGesture);
  },
  select(spaceId) {
    this.stop();
    this.spaceId = spaceId;
    this.suspended = false;
    this.tracks = (this.config[spaceId] || []).filter((track) => track.enabled !== false).map((track) => {
      const entity = document.createElement("a-entity");
      entity.dataset.audioTitle = track.title;
      entity.dataset.volume = track.volume ?? 1;
      entity.setAttribute("position", sphericalToCartesian(12, track.azimuth ?? 0, track.elevation ?? 0));
      const audio = document.createElement("audio");
      audio.crossOrigin = "anonymous";
      audio.preload = "none";
      audio.loop = !track.live && Boolean(track.loop);
      audio.muted = this.isMuted;
      audio.src = track.src;
      audio.addEventListener("error", () => console.warn("Audio unavailable:", track.title));
      entity.appendChild(audio);
      (this.el.querySelector("#video-sphere") || this.el).appendChild(entity);
      const listener = this.el.audioListener ||= new THREE.AudioListener();
      if (this.el.camera) this.el.camera.add(listener);
      const emitter = new THREE.PositionalAudio(listener);
      emitter.setRefDistance(12);
      emitter.setVolume(0);
      emitter.setMediaElementSource(audio);
      entity.setObject3D("spatial-audio", emitter);
      return entity;
    });
    if (this.unlocked) this.resumeTracks();
  },
  tick() {
    const camera = this.el.camera;
    if (!camera || !this.tracks.length) return;
    const listener = this.el.audioListener;
    if (listener.parent !== camera) camera.add(listener);
    camera.getWorldPosition(this.eye);
    camera.getWorldDirection(this.forward);
    for (const entity of this.tracks) {
      const emitter = entity.getObject3D("spatial-audio");
      emitter.getWorldPosition(this.direction);
      this.direction.sub(this.eye).normalize();
      const facing = (1 + this.forward.dot(this.direction)) / 2;
      const gain = Number(entity.dataset.volume) * (0.12 + 0.88 * facing ** 3);
      emitter.gain.gain.setTargetAtTime(gain, emitter.context.currentTime, 0.08);
    }
  },
  setMuted(value) {
    this.isMuted = value;
    this.tracks.forEach((entity) => {
      const audio = entity.querySelector("audio");
      if (audio) audio.muted = value;
    });
  },
  resumeTracks() {
    this.suspended = false;
    if (!this.unlocked) return Promise.resolve();
    this.paused = false;
    return Promise.all(this.tracks.map((entity) => {
      const audio = entity.querySelector("audio");
      if (audio) {
        if (audio.paused) return audio.play().catch((error) => {
          if (error.name !== "AbortError") console.warn("Stream playback unavailable:", error);
        });
      }
    }));
  },
  pauseTracks() {
    this.suspended = true;
    this.paused = true;
    this.tracks.forEach((entity) => {
      entity.querySelector("audio")?.pause();
    });
  },
  stop() {
    this.paused = true;
    this.tracks.forEach((entity) => {
      const audio = entity.querySelector("audio");
      if (audio) {
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
      }
      const emitter = entity.getObject3D("spatial-audio");
      emitter.disconnect();
      emitter.gain.disconnect();
      entity.remove();
    });
    this.tracks = [];
  },
  remove() {
    this.stop();
    window.removeEventListener("click", this.onGesture);
    window.removeEventListener("keydown", this.onGesture);
  },
});
