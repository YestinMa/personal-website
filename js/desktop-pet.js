var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

// ../src/components/DesktopPet/petAssets.ts
var petAssetVersion = "1.8.5";
var petAsset = (fileName) => new URL(`../images/pet/${fileName}?v=${petAssetVersion}`, import.meta.url).href;
var petSprite = (fileName, fps, loop = true, offsetY = 0) => ({
  src: petAsset(fileName),
  frameWidth: 256,
  frameHeight: 160,
  frameCount: 4,
  fps,
  loop,
  anchorX: 0.5,
  anchorY: 1,
  visualScale: 1,
  offsetX: 0,
  offsetY
});
var petSprites = {
  // 窝沿在画布底部上方约 40px；趴姿抬高到露出前爪，坐姿保留耳尖余量。
  idle: petSprite("shiba-idle.png", 2.4, true, -32),
  sit: petSprite("shiba-sit.png", 2.2, true, -16),
  sleep: petSprite("shiba-sleep.png", 1.6, true, -32),
  wakeUp: petSprite("shiba-wake.png", 4, false, -30),
  leaveBed: petSprite("shiba-walk-v2.png", 7),
  walk: petSprite("shiba-walk-v2.png", 8, true, 0),
  floorRest: {
    ...petSprite("shiba-idle.png", 2.4, true, 0),
    visualScale: 0.95
  },
  returnBed: petSprite("shiba-walk-v2.png", 8, true, 0),
  enterBed: petSprite("shiba-enter.png", 4, false, -30),
  // 窝外互动立即进入与 floorRest 相同尺寸的趴姿，避免原地踏步和旧互动帧尾巴串层。
  react: {
    ...petSprite("shiba-idle.png", 2.4),
    visualScale: 0.95
  }
};
var dogLiftSprite = petSprite("shiba-lift.png", 6, true, 0);
var bedReactSprite = petSprites.idle;
var bedBackSprite = {
  src: petAsset("bed-hotdog.png"),
  frameWidth: 256,
  frameHeight: 128,
  frameCount: 1,
  fps: 1,
  loop: false,
  anchorX: 0.5,
  anchorY: 1,
  visualScale: 1,
  offsetX: 0,
  offsetY: 0
};
var bedFrontSprite = {
  ...bedBackSprite,
  src: petAsset("bed-front-mask.png")
};
var gazeSprite = {
  src: petAsset("gaze.png"),
  frameWidth: 12,
  frameHeight: 6,
  frameCount: 9,
  fps: 1,
  loop: false,
  anchorX: 0.5,
  anchorY: 0.5,
  visualScale: 1,
  offsetX: 0,
  offsetY: 0
};
var heartSprite = {
  src: petAsset("effects-hearts.png"),
  frameWidth: 64,
  frameHeight: 64,
  frameCount: 4,
  fps: 1,
  loop: false,
  anchorX: 0.5,
  anchorY: 0.5,
  visualScale: 1,
  offsetX: 0,
  offsetY: 0
};
var spriteSheets = new Map([
  petSprites.idle,
  bedBackSprite,
  bedFrontSprite,
  petSprites.sit,
  ...Object.values(petSprites),
  dogLiftSprite,
  gazeSprite,
  heartSprite
].map((sprite) => [sprite.src, sprite]));

// ../src/components/DesktopPet/SpriteStore.ts
var SpriteStore = class {
  constructor(onReady) {
    this.onReady = onReady;
    __publicField(this, "images", /* @__PURE__ */ new Map());
    __publicField(this, "pending", /* @__PURE__ */ new Map());
    __publicField(this, "retries", /* @__PURE__ */ new Map());
    __publicField(this, "disposed", false);
    __publicField(this, "loadMissing", () => {
      for (const sprite of spriteSheets.values()) {
        if (!this.get(sprite) && !this.pending.has(sprite.src)) {
          window.clearTimeout(this.retries.get(sprite.src));
          this.retries.delete(sprite.src);
          void this.load(sprite, 0);
        }
      }
    });
  }
  get(sprite) {
    return this.images.get(sprite.src);
  }
  start() {
    window.addEventListener("online", this.loadMissing);
    this.loadMissing();
  }
  async load(sprite, attempt) {
    const { src, frameWidth, frameHeight, frameCount } = sprite;
    const image = new Image();
    this.pending.set(src, image);
    image.fetchPriority = src === petSprites.idle.src || src === bedBackSprite.src ? "high" : "auto";
    image.src = src;
    const timeout = window.setTimeout(() => image.removeAttribute("src"), 1e4);
    try {
      await image.decode();
      if (image.naturalWidth !== frameWidth * frameCount || image.naturalHeight !== frameHeight) {
        throw new Error("\u56FE\u96C6\u5C3A\u5BF8\u4E0E\u5E27\u5B9A\u4E49\u4E0D\u7B26");
      }
    } catch (error) {
      if (this.disposed) return;
      if (attempt < 3) {
        const retry = window.setTimeout(() => {
          this.retries.delete(src);
          void this.load(sprite, attempt + 1);
        }, 500 * 3 ** attempt);
        this.retries.set(src, retry);
      } else {
        console.warn("\u684C\u5BA0\u7D20\u6750\u6682\u4E0D\u53EF\u7528", src, error);
      }
      return;
    } finally {
      window.clearTimeout(timeout);
      this.pending.delete(src);
    }
    if (this.disposed) return;
    this.images.set(src, image);
    this.onReady(src);
  }
  destroy() {
    this.disposed = true;
    window.removeEventListener("online", this.loadMissing);
    this.pending.forEach((image) => image.removeAttribute("src"));
    this.retries.forEach((id) => window.clearTimeout(id));
    this.retries.clear();
    this.images.clear();
  }
};

// ../src/components/DesktopPet/SpriteAnimator.ts
var SpriteAnimator = class {
  constructor(element, store) {
    this.element = element;
    this.store = store;
    __publicField(this, "requested", petSprites.idle);
    __publicField(this, "displayed", null);
    __publicField(this, "frame", 0);
    __publicField(this, "timer", 0);
    __publicField(this, "paused", true);
    __publicField(this, "context");
    element.width = petSprites.idle.frameWidth;
    element.height = petSprites.idle.frameHeight;
    const context = element.getContext("2d");
    if (!context) throw new Error("\u65E0\u6CD5\u521D\u59CB\u5316\u684C\u5BA0\u753B\u5E03");
    this.context = context;
    context.globalCompositeOperation = "copy";
    context.imageSmoothingEnabled = false;
  }
  get currentDefinition() {
    return this.displayed;
  }
  setDefinition(definition) {
    this.requested = definition;
    this.refresh();
  }
  refresh() {
    const resting = this.requested.src === petSprites.walk.src && this.store.get(petSprites.floorRest);
    const next = this.store.get(this.requested) ? this.requested : resting ? petSprites.floorRest : this.displayed ?? [petSprites.idle, petSprites.sit, petSprites.sleep, petSprites.walk].find((sprite) => this.store.get(sprite));
    if (!next || next === this.displayed) return;
    window.clearTimeout(this.timer);
    this.displayed = next;
    this.frame = 0;
    this.element.style.setProperty("--sprite-visual-scale", String(next.visualScale));
    this.element.style.setProperty("--sprite-offset-x", next.offsetX + "px");
    this.draw();
  }
  draw() {
    const sprite = this.displayed;
    if (!sprite) return;
    const image = this.store.get(sprite);
    if (!image) return;
    const { frameWidth: w, frameHeight: h, frameCount, fps, loop } = sprite;
    this.context.drawImage(image, this.frame * w, 0, w, h, 0, 0, w, h);
    if (this.paused || !loop && this.frame === frameCount - 1) return;
    this.timer = window.setTimeout(() => {
      this.frame = (this.frame + 1) % frameCount;
      this.draw();
    }, 1e3 / fps);
  }
  pause() {
    this.paused = true;
    window.clearTimeout(this.timer);
  }
  resume() {
    if (!this.paused) return;
    this.paused = false;
    this.draw();
  }
  destroy() {
    this.pause();
  }
};

// ../src/components/DesktopPet/SpriteTransitionController.ts
var SpriteTransitionController = class {
  constructor(stage, commit) {
    this.stage = stage;
    this.commit = commit;
    __publicField(this, "animationFrame", 0);
    __publicField(this, "startedAt", 0);
    __publicField(this, "elapsed", 0);
    __publicField(this, "duration", 0);
    __publicField(this, "swapped", false);
    __publicField(this, "paused", false);
    __publicField(this, "definition", null);
    __publicField(this, "onComplete", null);
    __publicField(this, "tick", (time) => {
      if (this.paused || !this.definition) return;
      const progress = Math.min(1, (this.elapsed + time - this.startedAt) / this.duration);
      if (!this.swapped && progress >= 0.5) {
        this.swapped = true;
        this.commit(this.definition);
        this.stage.classList.remove("is-transitioning-out");
        this.stage.classList.add("is-transitioning-in");
      }
      if (progress >= 1) {
        const complete = this.onComplete;
        this.cancel();
        complete?.();
        return;
      }
      this.animationFrame = window.requestAnimationFrame(this.tick);
    });
  }
  get active() {
    return this.definition !== null;
  }
  run(definition, duration, onComplete) {
    this.cancel();
    if (duration <= 0) {
      this.commit(definition);
      onComplete();
      return;
    }
    this.definition = definition;
    this.duration = duration;
    this.onComplete = onComplete;
    this.startedAt = performance.now();
    this.stage.classList.add("is-transitioning-out");
    this.animationFrame = window.requestAnimationFrame(this.tick);
  }
  pause() {
    if (this.paused) return;
    this.paused = true;
    if (this.animationFrame) window.cancelAnimationFrame(this.animationFrame);
    this.animationFrame = 0;
    if (this.startedAt) this.elapsed += performance.now() - this.startedAt;
  }
  resume() {
    if (!this.paused) return;
    this.paused = false;
    if (!this.definition) return;
    this.startedAt = performance.now();
    this.animationFrame = window.requestAnimationFrame(this.tick);
  }
  cancel() {
    if (this.animationFrame) window.cancelAnimationFrame(this.animationFrame);
    this.animationFrame = 0;
    this.startedAt = 0;
    this.elapsed = 0;
    this.duration = 0;
    this.swapped = false;
    this.paused = false;
    this.definition = null;
    this.onComplete = null;
    this.stage.classList.remove("is-transitioning-out", "is-transitioning-in");
  }
  destroy() {
    this.cancel();
  }
};

// ../src/components/DesktopPet/petConfig.ts
var petConfig = {
  bottom: 18,
  right: 22,
  scale: 0.58,
  tabletScale: 0.5,
  mobileScale: 0.34,
  mobileBottom: 8,
  mobileRight: 8,
  movementSpeed: 58,
  walkingRange: {
    leftInset: 20,
    rightInset: 20
  },
  idleDuration: { min: 6e3, max: 14e3 },
  sitDuration: { min: 4e3, max: 9e3 },
  sleepAfter: { min: 35e3, max: 6e4 },
  sleepDuration: { min: 14e3, max: 28e3 },
  walkOpportunity: { min: 3e4, max: 7e4 },
  walkDuration: { min: 8e3, max: 18e3 },
  walkSegmentDuration: { min: 4e3, max: 8e3 },
  floorRestDuration: { min: 4e3, max: 9e3 },
  walkProbability: 0.62,
  wakeUpDuration: 1300,
  enterBedDuration: 1150,
  reactDuration: 2500,
  clickCooldown: 500,
  gazeRadius: 260,
  transitionDuration: 260,
  dragThreshold: 5,
  dragVerticalRange: 1e4,
  dragReleaseDuration: 240,
  fallDuration: 520,
  bedEntryRadius: 88,
  mobileBreakpoint: 640,
  tabletBreakpoint: 960
};

// ../src/components/DesktopPet/petMachine.ts
var allowedTransitions = {
  idle: ["sit", "sleep", "leaveBed", "react"],
  sit: ["idle", "sleep", "react"],
  sleep: ["wakeUp", "react"],
  wakeUp: ["idle"],
  leaveBed: ["walk"],
  walk: ["floorRest", "returnBed", "react"],
  floorRest: ["walk", "returnBed", "react"],
  returnBed: ["enterBed"],
  enterBed: ["idle"],
  react: ["idle", "sit", "sleep", "walk", "floorRest"]
};
var reactableStates = ["idle", "sit", "sleep", "walk", "floorRest"];
var PetMachine = class {
  constructor() {
    __publicField(this, "currentState", "idle");
    __publicField(this, "reactReturnState", "idle");
    __publicField(this, "listeners", /* @__PURE__ */ new Set());
  }
  get state() {
    return this.currentState;
  }
  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  transition(nextState) {
    if (!allowedTransitions[this.currentState].includes(nextState)) return false;
    this.setState(nextState);
    return true;
  }
  drop(nextState) {
    this.setState(nextState);
  }
  react(returnState) {
    if (!reactableStates.includes(this.currentState)) return false;
    this.reactReturnState = returnState ?? this.currentState;
    return this.transition("react");
  }
  finishReaction() {
    if (this.currentState !== "react") return false;
    return this.transition(this.reactReturnState);
  }
  setState(nextState) {
    const previous = this.currentState;
    this.currentState = nextState;
    this.listeners.forEach((listener) => listener({ previous, current: nextState }));
  }
};

// ../src/components/DesktopPet/DesktopPet.ts
var randomBetween = (range) => range.min + Math.random() * (range.max - range.min);
var isMotionState = (state) => state === "leaveBed" || state === "walk" || state === "returnBed";
var clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));
var DesktopPet = class {
  constructor(config = petConfig) {
    __publicField(this, "machine", new PetMachine());
    __publicField(this, "root", document.createElement("div"));
    __publicField(this, "bedBack", document.createElement("canvas"));
    __publicField(this, "bedVisualFront", document.createElement("canvas"));
    __publicField(this, "bedFront", document.createElement("button"));
    __publicField(this, "actor", document.createElement("button"));
    __publicField(this, "spriteStage", document.createElement("span"));
    __publicField(this, "sprite", document.createElement("canvas"));
    __publicField(this, "gaze", document.createElement("span"));
    __publicField(this, "effectsLayer", document.createElement("div"));
    __publicField(this, "dialogueLayer", document.createElement("div"));
    __publicField(this, "dialogue", document.createElement("span"));
    __publicField(this, "dialogueHeart", document.createElement("span"));
    __publicField(this, "animator");
    __publicField(this, "transitionController");
    __publicField(this, "reducedMotion", window.matchMedia("(prefers-reduced-motion: reduce)"));
    __publicField(this, "config");
    __publicField(this, "unsubscribe");
    __publicField(this, "footer", document.querySelector(".site-footer"));
    __publicField(this, "footerLabels", this.footer?.querySelectorAll("p, .footer-contact > *, .footer-social"));
    __publicField(this, "labelBounds", []);
    __publicField(this, "layoutObserver", new ResizeObserver(() => this.updateContentOverlap()));
    __publicField(this, "scale", 1);
    __publicField(this, "bedX", 0);
    __publicField(this, "bedY", 0);
    __publicField(this, "actorX", 0);
    __publicField(this, "actorY", 0);
    __publicField(this, "facing", "right");
    __publicField(this, "walkingDirection", -1);
    __publicField(this, "petLocation", "bed");
    __publicField(this, "dragSession", { type: "none" });
    __publicField(this, "layoutPasses", 0);
    __publicField(this, "stateTimer", 0);
    __publicField(this, "timerDeadline", 0);
    __publicField(this, "timerRemaining", 0);
    __publicField(this, "timerCallback", null);
    __publicField(this, "motionFrame", 0);
    __publicField(this, "motionTime", 0);
    __publicField(this, "fallFrame", 0);
    __publicField(this, "fallAnimation", null);
    __publicField(this, "gazeFrame", 0);
    __publicField(this, "pointerX", -1e4);
    __publicField(this, "pointerY", -1e4);
    __publicField(this, "paused", document.hidden);
    __publicField(this, "lastInteraction", performance.now());
    __publicField(this, "sleepThreshold");
    __publicField(this, "nextWalkAt");
    __publicField(this, "lastReactionAt", -Infinity);
    __publicField(this, "ignoreClickUntil", -Infinity);
    __publicField(this, "walkBudgetRemaining", 0);
    __publicField(this, "activeWalkSegmentDuration", 0);
    __publicField(this, "store", new SpriteStore((src) => this.assetReady(src)));
    __publicField(this, "started", false);
    __publicField(this, "fallbackTimer", 0);
    __publicField(this, "handleActorClick", () => this.triggerReaction());
    __publicField(this, "handleBedClick", () => {
      if (this.petLocation === "bed") this.triggerReaction();
    });
    __publicField(this, "handleDogPointerDown", (event) => this.beginDrag("draggingDog", event));
    __publicField(this, "handleBedPointerDown", (event) => this.beginDrag("draggingBed", event));
    __publicField(this, "handleDragMove", (event) => {
      const session = this.dragSession;
      if (session.type === "none" || event.pointerId !== session.pointerId) return;
      const deltaX = event.clientX - session.startPointerX;
      const deltaY = event.clientY - session.startPointerY;
      if (session.phase === "pending") {
        if (Math.hypot(deltaX, deltaY) < this.config.dragThreshold) return;
        session.phase = "active";
        this.root.dataset.dragTarget = session.type === "draggingDog" ? "dog" : "bed";
        if (session.type === "draggingDog" || this.petLocation === "bed") {
          session.timer = this.suspendStateTimer();
        }
        if (session.type === "draggingDog") {
          this.stopMotion();
          this.transitionController.pause();
          this.commitPose(dogLiftSprite);
        }
      }
      if (session.type === "draggingDog") {
        const bounds = this.actorDragBounds();
        this.actorX = clamp(session.startActorX + deltaX, bounds.left, bounds.right);
        this.actorY = clamp(session.startActorY + deltaY, bounds.top, bounds.bottom);
      } else {
        const bounds = this.bedDragBounds();
        this.bedX = clamp(session.startBedX + deltaX, bounds.left, bounds.right);
        this.bedY = clamp(session.startBedY + deltaY, bounds.top, bounds.bottom);
        if (this.petLocation === "bed") this.alignActorWithBed();
      }
      this.renderPositions();
    });
    __publicField(this, "handleDragEnd", (event) => {
      const session = this.dragSession;
      if (session.type === "none" || event.pointerId !== session.pointerId) return;
      this.releasePointerCapture(session);
      delete this.root.dataset.dragTarget;
      if (session.phase === "pending") {
        this.dragSession = { type: "none" };
        if (!this.transitionController.active && isMotionState(this.machine.state)) this.startMotion();
        return;
      }
      this.ignoreClickUntil = performance.now() + this.config.clickCooldown;
      this.dragSession = { type: "none" };
      if (session.type === "draggingBed") {
        const fallTarget = this.petLocation === "bed" ? "bedWithDog" : "bed";
        this.startFall(fallTarget, () => this.resumeSuspendedBehavior(session.timer));
        return;
      }
      this.petLocation = "floor";
      this.root.dataset.petLocation = "floor";
      this.updatePoseLayout();
      this.renderPositions();
      this.startFall("dog", () => this.finishDogDrop());
    });
    __publicField(this, "handleDragCancel", (event) => {
      const session = this.dragSession;
      if (session.type === "none" || event.pointerId !== session.pointerId) return;
      this.cancelDrag(session);
    });
    __publicField(this, "handlePointerEnter", () => this.actor.classList.add("is-hovered"));
    __publicField(this, "handlePointerExit", () => this.actor.classList.remove("is-hovered"));
    __publicField(this, "handlePointerMove", (event) => {
      this.pointerX = event.clientX;
      this.pointerY = event.clientY;
      this.recordInteraction(performance.now());
      if (!this.gazeFrame && !this.paused) this.gazeFrame = window.requestAnimationFrame(this.renderGaze);
    });
    __publicField(this, "handlePointerLeave", () => {
      this.pointerX = -1e4;
      this.pointerY = -1e4;
      this.renderGazeNow();
    });
    __publicField(this, "updateContentOverlap", () => {
      if (!this.footer) return;
      const footerTop = this.footer.getBoundingClientRect().top;
      this.root.toggleAttribute("data-over-content", footerTop > window.innerHeight + 24);
      this.labelBounds = footerTop < window.innerHeight && this.footerLabels ? Array.from(this.footerLabels, (label) => label.getBoundingClientRect()) : [];
      this.updateTextOverlap();
    });
    __publicField(this, "handleResize", () => {
      if (this.dragSession.type !== "none") this.cancelDrag(this.dragSession);
      const fall = this.fallAnimation;
      if (fall) this.cancelFall();
      this.updateLayout();
      this.updateContentOverlap();
      if (fall) this.finishFall(fall.target, fall.onComplete);
      if (!this.walkingEnabled() && (this.machine.state === "walk" || this.machine.state === "floorRest" || this.machine.state === "leaveBed")) {
        if (this.machine.state === "leaveBed") this.machine.transition("walk");
        this.machine.transition("returnBed");
      }
    });
    __publicField(this, "handleMotionPreference", () => this.handleResize());
    __publicField(this, "handleVisibilityChange", () => {
      if (document.hidden) {
        if (this.dragSession.type !== "none") this.cancelDrag(this.dragSession);
        this.pause();
      } else this.resume();
    });
    __publicField(this, "fall", (time) => {
      const animation = this.fallAnimation;
      if (!animation || this.paused) return;
      const progress = Math.min(1, (animation.elapsed + time - animation.startedAt) / animation.duration);
      const gravityProgress = progress * progress;
      if (animation.target !== "bed") {
        this.actorY = animation.fromActorY + (animation.toActorY - animation.fromActorY) * gravityProgress;
      }
      if (animation.target !== "dog") {
        this.bedY = animation.fromBedY + (animation.toBedY - animation.fromBedY) * gravityProgress;
        if (animation.target === "bedWithDog") this.alignActorWithBed();
      }
      this.renderPositions();
      if (progress >= 1) {
        this.fallFrame = 0;
        this.fallAnimation = null;
        delete this.root.dataset.fallTarget;
        this.finishFall(animation.target, animation.onComplete);
        return;
      }
      this.fallFrame = window.requestAnimationFrame(this.fall);
    });
    __publicField(this, "move", (time) => {
      this.motionFrame = 0;
      if (this.paused || this.dragSession.type === "draggingDog" && this.dragSession.phase === "active") return;
      const delta = this.motionTime ? Math.min((time - this.motionTime) / 1e3, 0.05) : 0;
      this.motionTime = time;
      const state = this.machine.state;
      const speed = this.config.movementSpeed;
      const bounds = this.actorBounds();
      if (state === "leaveBed") {
        const target = Math.max(bounds.left, this.bedX - 110);
        this.actorX = Math.max(target, this.actorX - speed * delta);
        if (this.actorX <= target + 0.5) {
          this.machine.transition("walk");
          return;
        }
      } else if (state === "walk") {
        this.actorX += speed * this.walkingDirection * delta;
        if (this.actorX <= bounds.left) {
          this.actorX = bounds.left;
          this.walkingDirection = 1;
        } else if (this.actorX >= bounds.right) {
          this.actorX = bounds.right;
          this.walkingDirection = -1;
        }
        this.setFacing(this.walkingDirection < 0 ? "left" : "right");
      } else if (state === "returnBed") {
        const targetX = this.bedX;
        const targetY = this.bedActorY();
        const differenceX = targetX - this.actorX;
        const differenceY = targetY - this.actorY;
        const distance = Math.hypot(differenceX, differenceY);
        const step = speed * 1.15 * delta;
        this.setFacing(differenceX < 0 ? "left" : "right");
        if (distance <= step + 1) {
          this.actorX = targetX;
          this.actorY = targetY;
          this.renderPositions();
          this.machine.transition("enterBed");
          return;
        }
        if (distance > 0) {
          this.actorX += differenceX / distance * step;
          this.actorY += differenceY / distance * step;
        }
      } else {
        return;
      }
      this.renderPositions();
      this.motionFrame = window.requestAnimationFrame(this.move);
    });
    __publicField(this, "renderGaze", () => {
      this.gazeFrame = 0;
      this.renderGazeNow();
    });
    this.config = config;
    this.sleepThreshold = randomBetween(config.sleepAfter);
    this.nextWalkAt = performance.now() + randomBetween(config.walkOpportunity);
    this.buildDom();
    this.animator = new SpriteAnimator(this.sprite, this.store);
    this.transitionController = new SpriteTransitionController(this.spriteStage, (sprite) => this.commitPose(sprite));
    this.unsubscribe = this.machine.subscribe(({ previous, current }) => this.enterState(previous, current));
  }
  mount(parent = document.body) {
    if (document.querySelector("[data-desktop-pet]")) return;
    this.root.dataset.assetStatus = "loading";
    if (this.paused) this.root.dataset.paused = "true";
    parent.append(this.root);
    this.updateLayout();
    this.addListeners();
    if (this.footer) {
      this.updateContentOverlap();
      this.layoutObserver.observe(document.body);
      this.layoutObserver.observe(this.footer);
      this.footerLabels?.forEach((label) => this.layoutObserver.observe(label));
      window.addEventListener("scroll", this.updateContentOverlap, { passive: true });
    }
    this.store.start();
  }
  destroy() {
    this.layoutObserver.disconnect();
    window.removeEventListener("scroll", this.updateContentOverlap);
    this.store.destroy();
    window.clearTimeout(this.fallbackTimer);
    this.clearStateTimer();
    this.stopMotion();
    this.pauseFall();
    this.cancelFall();
    if (this.gazeFrame) window.cancelAnimationFrame(this.gazeFrame);
    this.animator.destroy();
    this.transitionController.destroy();
    this.unsubscribe();
    window.removeEventListener("resize", this.handleResize);
    window.removeEventListener("pointermove", this.handlePointerMove);
    document.removeEventListener("mouseleave", this.handlePointerLeave);
    document.removeEventListener("visibilitychange", this.handleVisibilityChange);
    this.reducedMotion.removeEventListener("change", this.handleMotionPreference);
    this.root.remove();
  }
  assetReady(src) {
    if (src === bedBackSprite.src) this.drawBed(this.bedBack, bedBackSprite);
    if (src === bedFrontSprite.src) this.drawBed(this.bedVisualFront, bedFrontSprite);
    if (src === gazeSprite.src) this.gaze.style.backgroundImage = `url("${src}")`;
    if (src === heartSprite.src) {
      this.dialogueHeart.textContent = "";
      this.dialogueHeart.style.backgroundImage = `url("${src}")`;
    }
    if (!this.started && !this.store.get(petSprites.idle)) {
      if (!this.fallbackTimer) this.fallbackTimer = window.setTimeout(() => this.refreshPose(), 180);
      return;
    }
    this.refreshPose();
    const state = this.machine.state;
    if (src === petSprites.walk.src && isMotionState(state) && !this.transitionController.active && this.animator.currentDefinition === petSprites[state]) {
      this.beginStateBehavior(state);
    }
  }
  refreshPose() {
    window.clearTimeout(this.fallbackTimer);
    this.fallbackTimer = 0;
    this.animator.refresh();
    if (!this.animator.currentDefinition) return;
    if (!this.started) {
      this.started = true;
      this.root.dataset.assetStatus = "ready";
      this.enterState("idle", "idle");
      if (!this.paused) this.animator.resume();
    }
    this.updatePoseLayout();
  }
  commitPose(sprite) {
    const state = this.machine.state;
    if (sprite !== dogLiftSprite) {
      if (state === "leaveBed" || state === "walk") this.setFacing(this.walkingDirection < 0 ? "left" : "right");
      else if (this.petLocation === "bed") this.setFacing("right");
    }
    this.animator.setDefinition(sprite);
    this.root.dataset.petLocation = this.petLocation;
    this.updatePoseLayout();
  }
  updatePoseLayout() {
    const pose = this.animator.currentDefinition;
    const bedReady = !!this.store.get(bedBackSprite);
    this.bedFront.hidden = !bedReady;
    this.bedVisualFront.hidden = !bedReady || !this.store.get(bedFrontSprite);
    const inBed = bedReady && this.root.dataset.petLocation === "bed" && this.root.dataset.dragTarget !== "dog";
    const lift = inBed ? pose?.offsetY || -30 : 0;
    this.spriteStage.style.setProperty("--bed-offset", lift + "px");
    this.renderGazeNow();
  }
  buildDom() {
    this.root.className = "desktop-pet-root";
    this.root.dataset.desktopPet = "true";
    this.root.style.setProperty("--pet-transition-half", `${this.config.transitionDuration / 2}ms`);
    this.root.style.setProperty("--pet-release-duration", `${this.config.dragReleaseDuration}ms`);
    this.root.setAttribute("role", "group");
    this.root.setAttribute("aria-label", "\u53EF\u4E92\u52A8\u3001\u53EF\u62D6\u52A8\u7684\u50CF\u7D20\u67F4\u72AC\u7F51\u9875\u684C\u5BA0");
    this.bedBack.className = "desktop-pet-bed desktop-pet-bed--back pixel-sprite";
    this.bedVisualFront.className = "desktop-pet-bed desktop-pet-bed--visual-front pixel-sprite";
    this.bedFront.type = "button";
    this.bedFront.className = "desktop-pet-bed desktop-pet-bed--front";
    this.bedFront.setAttribute("aria-label", "\u62D6\u52A8 Hotdog \u67F4\u72AC\u5C0F\u7A9D");
    this.bedFront.style.width = `${bedFrontSprite.frameWidth}px`;
    this.bedFront.style.height = `${bedFrontSprite.frameHeight}px`;
    this.actor.type = "button";
    this.actor.className = "desktop-pet-actor";
    this.actor.setAttribute("aria-label", "\u548C\u50CF\u7D20\u67F4\u72AC\u4E92\u52A8\u6216\u62D6\u52A8\u67F4\u72AC");
    this.spriteStage.className = "desktop-pet-sprite-stage";
    this.sprite.className = "desktop-pet-sprite pixel-sprite";
    this.gaze.className = "desktop-pet-gaze pixel-sprite";
    this.gaze.style.backgroundSize = `${gazeSprite.frameWidth * gazeSprite.frameCount}px ${gazeSprite.frameHeight}px`;
    this.spriteStage.append(this.sprite, this.gaze);
    this.actor.append(this.spriteStage);
    this.effectsLayer.className = "desktop-pet-effects";
    this.dialogueLayer.className = "desktop-pet-dialogue-layer";
    this.dialogue.className = "desktop-pet-dialogue";
    this.dialogue.setAttribute("role", "status");
    this.dialogue.setAttribute("aria-label", "\u67F4\u72AC\u5F88\u5F00\u5FC3");
    this.dialogueHeart.className = "desktop-pet-dialogue-heart pixel-sprite";
    const dialogueHeartScale = 0.5;
    this.dialogueHeart.style.backgroundSize = `${heartSprite.frameWidth * heartSprite.frameCount * dialogueHeartScale}px ${heartSprite.frameHeight * dialogueHeartScale}px`;
    this.dialogueHeart.style.backgroundPosition = `${-2 * heartSprite.frameWidth * dialogueHeartScale}px 0`;
    this.dialogue.append(this.dialogueHeart);
    this.dialogueLayer.append(this.dialogue);
    this.root.append(
      this.bedBack,
      this.actor,
      this.bedVisualFront,
      this.effectsLayer,
      this.dialogueLayer,
      this.bedFront
    );
  }
  addListeners() {
    this.actor.addEventListener("click", this.handleActorClick);
    this.bedFront.addEventListener("click", this.handleBedClick);
    this.actor.addEventListener("pointerdown", this.handleDogPointerDown);
    this.bedFront.addEventListener("pointerdown", this.handleBedPointerDown);
    this.root.addEventListener("pointermove", this.handleDragMove);
    this.root.addEventListener("pointerup", this.handleDragEnd);
    this.root.addEventListener("pointercancel", this.handleDragCancel);
    this.root.addEventListener("lostpointercapture", this.handleDragCancel);
    this.actor.addEventListener("pointerenter", this.handlePointerEnter);
    this.actor.addEventListener("pointerleave", this.handlePointerExit);
    window.addEventListener("resize", this.handleResize, { passive: true });
    window.addEventListener("pointermove", this.handlePointerMove, { passive: true });
    document.addEventListener("mouseleave", this.handlePointerLeave);
    document.addEventListener("visibilitychange", this.handleVisibilityChange);
    this.reducedMotion.addEventListener("change", this.handleMotionPreference);
  }
  triggerReaction() {
    const now = performance.now();
    if (this.fallAnimation || this.dragSession.type !== "none" || now < this.ignoreClickUntil || now - this.lastReactionAt < this.config.clickCooldown) return;
    this.recordInteraction(now);
    const returnState = this.petLocation === "floor" ? "floorRest" : void 0;
    if (!this.machine.react(returnState)) return;
    this.lastReactionAt = now;
  }
  beginDrag(type, event) {
    if (event.button !== 0 || this.dragSession.type !== "none" || this.transitionController.active || this.fallAnimation) return;
    event.preventDefault();
    const captureElement = type === "draggingDog" ? this.actor : this.bedFront;
    captureElement.setPointerCapture(event.pointerId);
    const data = {
      phase: "pending",
      pointerId: event.pointerId,
      captureElement,
      startPointerX: event.clientX,
      startPointerY: event.clientY,
      startActorX: this.actorX,
      startActorY: this.actorY,
      startBedX: this.bedX,
      startBedY: this.bedY,
      timer: null
    };
    this.dragSession = type === "draggingDog" ? { type, ...data } : { type, ...data };
  }
  cancelDrag(session) {
    this.dragSession = { type: "none" };
    this.releasePointerCapture(session);
    if (session.phase === "pending") {
      if (!this.transitionController.active && isMotionState(this.machine.state)) this.startMotion();
      return;
    }
    if (session.type === "draggingDog") {
      this.actorX = session.startActorX;
      this.actorY = session.startActorY;
    } else {
      this.bedX = session.startBedX;
      this.bedY = session.startBedY;
      if (this.petLocation === "bed") this.alignActorWithBed();
    }
    this.ignoreClickUntil = performance.now() + this.config.clickCooldown;
    delete this.root.dataset.dragTarget;
    if (session.type === "draggingDog") this.restoreCurrentSprite();
    this.renderPositions();
    if (!session.timer && session.type === "draggingDog" && this.machine.state === "walk") {
      this.transitionController.resume();
      this.beginStateBehavior("walk");
    } else this.resumeSuspendedBehavior(session.timer);
  }
  releasePointerCapture(session) {
    if (session.captureElement.hasPointerCapture(session.pointerId)) {
      session.captureElement.releasePointerCapture(session.pointerId);
    }
  }
  updateTextOverlap() {
    const overlaps = (x, y, sprite) => this.labelBounds.some((rect) => x < rect.right + 4 && x + sprite.frameWidth * this.scale > rect.left - 4 && y < rect.bottom && y + sprite.frameHeight * this.scale > rect.top);
    this.root.toggleAttribute("data-dog-over-text", overlaps(this.actorX, this.actorY, petSprites.walk));
    this.root.toggleAttribute("data-bed-over-text", overlaps(this.bedX, this.bedY, bedBackSprite));
  }
  enterState(previous, current) {
    if (previous === "walk") this.consumeActiveWalkSegment();
    this.clearStateTimer();
    this.stopMotion();
    this.transitionController.cancel();
    this.root.dataset.petState = current;
    this.dialogue.classList.remove("is-visible");
    this.effectsLayer.replaceChildren();
    if (current === "leaveBed") this.walkingDirection = -1;
    if (current === "idle" || current === "sit" || current === "sleep" || current === "wakeUp" || current === "enterBed") {
      this.petLocation = "bed";
      this.alignActorWithBed();
    } else if (current === "leaveBed" || current === "walk" || current === "floorRest" || current === "returnBed") {
      this.petLocation = "floor";
    }
    this.renderGazeNow();
    this.renderPositions();
    const animation = this.spriteForState(current);
    if (current === "react") {
      this.commitPose(animation);
      this.showReaction();
      this.beginStateBehavior(current);
      return;
    }
    const transitionDuration = previous === current || this.reducedMotion.matches ? 0 : this.config.transitionDuration;
    this.transitionController.run(animation, transitionDuration, () => this.beginStateBehavior(current));
  }
  beginStateBehavior(current) {
    if (isMotionState(current) && this.animator.currentDefinition !== petSprites[current]) return;
    switch (current) {
      case "idle":
        this.scheduleState(() => this.finishIdle(), randomBetween(this.config.idleDuration));
        break;
      case "sit":
        this.scheduleState(() => this.finishSit(), randomBetween(this.config.sitDuration));
        break;
      case "sleep":
        this.scheduleState(() => this.machine.transition("wakeUp"), randomBetween(this.config.sleepDuration));
        break;
      case "wakeUp":
        this.scheduleState(() => this.machine.transition("idle"), this.config.wakeUpDuration);
        break;
      case "leaveBed":
        this.walkBudgetRemaining = randomBetween(this.config.walkDuration);
        this.startMotion();
        break;
      case "walk": {
        if (this.walkBudgetRemaining <= 0) this.walkBudgetRemaining = randomBetween(this.config.walkDuration);
        this.activeWalkSegmentDuration = Math.min(
          this.walkBudgetRemaining,
          randomBetween(this.config.walkSegmentDuration)
        );
        this.scheduleState(() => this.finishWalkSegment(), this.activeWalkSegmentDuration);
        this.startMotion();
        break;
      }
      case "floorRest":
        this.scheduleState(() => this.finishFloorRest(), randomBetween(this.config.floorRestDuration));
        break;
      case "returnBed":
        this.walkBudgetRemaining = 0;
        this.activeWalkSegmentDuration = 0;
        this.startMotion();
        break;
      case "enterBed":
        this.scheduleState(() => this.machine.transition("idle"), this.config.enterBedDuration);
        break;
      case "react":
        this.scheduleState(() => this.machine.finishReaction(), this.config.reactDuration);
        break;
    }
  }
  consumeActiveWalkSegment() {
    if (this.activeWalkSegmentDuration <= 0) return;
    const remaining = this.currentTimerRemaining() ?? 0;
    const elapsed = Math.max(0, this.activeWalkSegmentDuration - remaining);
    this.walkBudgetRemaining = Math.max(0, this.walkBudgetRemaining - elapsed);
    this.activeWalkSegmentDuration = 0;
  }
  finishWalkSegment() {
    this.walkBudgetRemaining = Math.max(0, this.walkBudgetRemaining - this.activeWalkSegmentDuration);
    this.activeWalkSegmentDuration = 0;
    if (this.walkBudgetRemaining <= 0) this.machine.transition("returnBed");
    else this.machine.transition("floorRest");
  }
  finishFloorRest() {
    if (this.walkBudgetRemaining > 0 && this.walkingEnabled()) this.machine.transition("walk");
    else this.machine.transition("returnBed");
  }
  finishIdle() {
    const now = performance.now();
    if (now - this.lastInteraction >= this.sleepThreshold) {
      this.machine.transition("sleep");
      return;
    }
    if (this.walkingEnabled() && this.store.get(petSprites.walk) && now >= this.nextWalkAt) {
      this.nextWalkAt = now + randomBetween(this.config.walkOpportunity);
      if (Math.random() <= this.config.walkProbability) {
        this.machine.transition("leaveBed");
        return;
      }
    }
    this.machine.transition("sit");
  }
  finishSit() {
    if (performance.now() - this.lastInteraction >= this.sleepThreshold) this.machine.transition("sleep");
    else this.machine.transition("idle");
  }
  recordInteraction(now) {
    this.lastInteraction = now;
    this.sleepThreshold = randomBetween(this.config.sleepAfter);
  }
  showReaction() {
    this.dialogue.classList.add("is-visible");
    this.dialogueHeart.textContent = this.store.get(heartSprite) ? "" : "\u2665";
    if (!this.store.get(heartSprite)) return;
    const heartCount = 2 + Math.floor(Math.random() * 3);
    for (let index = 0; index < heartCount; index += 1) {
      const heart = document.createElement("span");
      const frame = Math.floor(Math.random() * heartSprite.frameCount);
      heart.className = "desktop-pet-heart pixel-sprite";
      heart.style.left = `${80 + Math.random() * 105}px`;
      heart.style.top = `${24 + Math.random() * 24}px`;
      heart.style.animationDelay = `${index * 90}ms`;
      heart.style.backgroundImage = `url("${heartSprite.src}")`;
      heart.style.backgroundSize = `${heartSprite.frameWidth * heartSprite.frameCount}px ${heartSprite.frameHeight}px`;
      heart.style.backgroundPosition = `${-frame * heartSprite.frameWidth}px 0`;
      heart.addEventListener("animationend", () => heart.remove(), { once: true });
      this.effectsLayer.append(heart);
    }
  }
  startMotion() {
    const state = this.machine.state;
    if (!isMotionState(state) || this.animator.currentDefinition !== petSprites[state]) return;
    if (this.motionFrame || this.paused || this.fallAnimation?.target === "dog" || this.dragSession.type === "draggingDog") return;
    this.motionTime = 0;
    this.motionFrame = window.requestAnimationFrame(this.move);
  }
  stopMotion() {
    if (this.motionFrame) window.cancelAnimationFrame(this.motionFrame);
    this.motionFrame = 0;
    this.motionTime = 0;
  }
  startFall(target, onComplete) {
    this.cancelFall();
    const actorGroundY = this.actorBounds().bottom;
    const bedGroundY = this.bedBounds().bottom;
    const toActorY = target === "bedWithDog" ? bedGroundY - (petSprites.idle.frameHeight - bedFrontSprite.frameHeight) * this.scale : actorGroundY;
    const toBedY = bedGroundY;
    const actorDistance = target === "bed" ? 0 : Math.max(0, toActorY - this.actorY);
    const bedDistance = target === "dog" ? 0 : Math.max(0, toBedY - this.bedY);
    if (this.reducedMotion.matches || Math.max(actorDistance, bedDistance) < 1) {
      if (target !== "bed") this.actorY = toActorY;
      if (target !== "dog") this.bedY = toBedY;
      if (target === "bedWithDog") this.alignActorWithBed();
      this.renderPositions();
      this.finishFall(target, onComplete);
      return;
    }
    this.fallAnimation = {
      target,
      fromActorY: this.actorY,
      fromBedY: this.bedY,
      toActorY,
      toBedY,
      duration: this.config.fallDuration,
      onComplete,
      elapsed: 0,
      startedAt: performance.now()
    };
    this.root.dataset.fallTarget = target;
    this.fallFrame = window.requestAnimationFrame(this.fall);
  }
  finishFall(target, onComplete) {
    if (target === "dog") this.playDogReleaseAnimation();
    onComplete();
  }
  finishDogDrop() {
    this.petLocation = "floor";
    if (this.isDogAtBedEntrance()) {
      this.alignActorWithBed();
      this.petLocation = "bed";
      this.machine.drop("enterBed");
    } else if (this.walkingEnabled()) {
      this.walkingDirection = this.facing === "left" ? -1 : 1;
      this.machine.drop("walk");
    } else {
      this.machine.drop("returnBed");
    }
  }
  cancelFall() {
    if (this.fallFrame) window.cancelAnimationFrame(this.fallFrame);
    this.fallFrame = 0;
    this.fallAnimation = null;
    delete this.root.dataset.fallTarget;
  }
  pauseFall() {
    const animation = this.fallAnimation;
    if (!animation) return;
    if (this.fallFrame) window.cancelAnimationFrame(this.fallFrame);
    this.fallFrame = 0;
    animation.elapsed += performance.now() - animation.startedAt;
  }
  resumeFall() {
    const animation = this.fallAnimation;
    if (!animation || this.fallFrame) return;
    animation.startedAt = performance.now();
    this.fallFrame = window.requestAnimationFrame(this.fall);
  }
  updateLayout() {
    const isMobile = window.innerWidth <= this.config.mobileBreakpoint;
    this.scale = isMobile ? this.config.mobileScale : window.innerWidth <= this.config.tabletBreakpoint ? this.config.tabletScale : this.config.scale;
    const right = isMobile ? this.config.mobileRight : this.config.right;
    const bottom = isMobile ? this.config.mobileBottom : this.config.bottom;
    const defaultBedX = window.innerWidth - right - bedFrontSprite.frameWidth * this.scale;
    const defaultBedY = window.innerHeight - bottom - bedFrontSprite.frameHeight * this.scale;
    if (this.layoutPasses === 0) {
      this.bedX = Math.max(0, defaultBedX);
      this.bedY = defaultBedY;
      this.alignActorWithBed();
    } else {
      const bedBounds = this.bedBounds();
      this.bedX = clamp(this.bedX, bedBounds.left, bedBounds.right);
      this.bedY = clamp(this.bedY, bedBounds.top, bedBounds.bottom);
      if (this.petLocation === "bed") this.alignActorWithBed();
      else {
        const actorBounds = this.actorBounds();
        this.actorX = clamp(this.actorX, actorBounds.left, actorBounds.right);
        this.actorY = clamp(this.actorY, actorBounds.top, actorBounds.bottom);
      }
    }
    this.layoutPasses += 1;
    this.renderPositions();
  }
  actorBounds() {
    const isMobile = window.innerWidth <= this.config.mobileBreakpoint;
    const bottomInset = isMobile ? this.config.mobileBottom : this.config.bottom;
    const width = petSprites.walk.frameWidth * this.scale;
    const height = petSprites.walk.frameHeight * this.scale;
    const bottom = window.innerHeight - bottomInset - height;
    return {
      left: this.config.walkingRange.leftInset,
      right: Math.max(this.config.walkingRange.leftInset, window.innerWidth - width - this.config.walkingRange.rightInset),
      top: bottom,
      bottom
    };
  }
  actorDragBounds() {
    const ground = this.actorBounds();
    return { ...ground, top: Math.max(0, ground.bottom - this.config.dragVerticalRange) };
  }
  bedBounds() {
    const isMobile = window.innerWidth <= this.config.mobileBreakpoint;
    const bottomInset = isMobile ? this.config.mobileBottom : this.config.bottom;
    const width = bedFrontSprite.frameWidth * this.scale;
    const height = bedFrontSprite.frameHeight * this.scale;
    const bottom = window.innerHeight - bottomInset - height;
    return {
      left: this.config.walkingRange.leftInset,
      right: Math.max(this.config.walkingRange.leftInset, window.innerWidth - width - this.config.walkingRange.rightInset),
      top: bottom,
      bottom
    };
  }
  bedDragBounds() {
    const ground = this.bedBounds();
    const headroom = this.petLocation === "bed" ? 44 * this.scale : 0;
    return { ...ground, top: Math.max(headroom, ground.bottom - this.config.dragVerticalRange) };
  }
  bedActorY() {
    return this.bedY - (petSprites.idle.frameHeight - bedFrontSprite.frameHeight) * this.scale;
  }
  alignActorWithBed() {
    this.actorX = this.bedX;
    this.actorY = this.bedActorY();
  }
  isDogAtBedEntrance() {
    return Math.hypot(this.actorX - this.bedX, this.actorY - this.bedActorY()) <= this.config.bedEntryRadius * this.scale;
  }
  renderPositions() {
    const bedTransform = `translate3d(${this.bedX}px, ${this.bedY}px, 0) scale(${this.scale})`;
    const actorTransform = `translate3d(${this.actorX}px, ${this.actorY}px, 0) scale(${this.scale})`;
    this.bedBack.style.transform = bedTransform;
    this.bedVisualFront.style.transform = bedTransform;
    this.bedFront.style.transform = bedTransform;
    this.actor.style.transform = actorTransform;
    this.effectsLayer.style.transform = actorTransform;
    this.dialogueLayer.style.transform = actorTransform;
    this.updateTextOverlap();
  }
  restoreCurrentSprite() {
    this.commitPose(this.spriteForState(this.machine.state));
  }
  spriteForState(state) {
    if (state === "react" && this.petLocation === "bed") return bedReactSprite;
    return petSprites[state];
  }
  setFacing(facing) {
    this.facing = facing;
    this.sprite.style.setProperty("--sprite-facing", facing === "left" ? "-1" : "1");
  }
  renderGazeNow() {
    const state = this.machine.state;
    if (state !== "idle" && state !== "sit" || this.animator.currentDefinition !== petSprites[state] || this.root.dataset.dragTarget === "dog" || this.fallAnimation?.target === "dog") {
      this.gaze.classList.remove("is-visible");
      return;
    }
    const headX = this.actorX + 174 * this.scale;
    const headY = this.actorY + (state === "sit" ? 42 : 52) * this.scale;
    const deltaX = this.pointerX - headX;
    const deltaY = this.pointerY - headY;
    if (Math.hypot(deltaX, deltaY) > this.config.gazeRadius) {
      this.setGazeFrame(4);
      return;
    }
    const column = deltaX < -28 ? 0 : deltaX > 28 ? 2 : 1;
    const row = deltaY < -24 ? 0 : deltaY > 24 ? 2 : 1;
    this.setGazeFrame(row * 3 + column);
  }
  setGazeFrame(frame) {
    this.gaze.style.backgroundPosition = `${-frame * gazeSprite.frameWidth}px 0`;
    this.gaze.classList.toggle("is-visible", this.machine.state === "idle" || this.machine.state === "sit");
  }
  scheduleState(callback, delay) {
    this.clearStateTimer();
    this.timerCallback = callback;
    this.timerRemaining = delay;
    this.timerDeadline = performance.now() + delay;
    if (this.paused || this.dragSession.type === "draggingDog" && this.dragSession.phase === "active") return;
    this.stateTimer = window.setTimeout(() => {
      this.stateTimer = 0;
      this.timerCallback = null;
      callback();
    }, delay);
  }
  currentTimerRemaining() {
    if (!this.timerCallback) return null;
    return this.stateTimer ? Math.max(0, this.timerDeadline - performance.now()) : this.timerRemaining;
  }
  suspendStateTimer() {
    if (!this.timerCallback) return null;
    const snapshot = {
      callback: this.timerCallback,
      remaining: this.currentTimerRemaining() ?? 0
    };
    if (this.stateTimer) window.clearTimeout(this.stateTimer);
    this.stateTimer = 0;
    this.timerCallback = null;
    this.timerRemaining = 0;
    return snapshot;
  }
  resumeSuspendedBehavior(timer) {
    this.transitionController.resume();
    if (timer) this.scheduleState(timer.callback, timer.remaining);
    if (!this.transitionController.active && isMotionState(this.machine.state)) this.startMotion();
  }
  clearStateTimer() {
    if (this.stateTimer) window.clearTimeout(this.stateTimer);
    this.stateTimer = 0;
    this.timerCallback = null;
    this.timerRemaining = 0;
  }
  pause() {
    if (this.paused) return;
    this.paused = true;
    this.root.dataset.paused = "true";
    if (this.stateTimer) {
      window.clearTimeout(this.stateTimer);
      this.stateTimer = 0;
      this.timerRemaining = Math.max(0, this.timerDeadline - performance.now());
    }
    this.stopMotion();
    this.pauseFall();
    if (this.gazeFrame) window.cancelAnimationFrame(this.gazeFrame);
    this.gazeFrame = 0;
    this.animator.pause();
    this.transitionController.pause();
  }
  resume() {
    if (!this.paused) return;
    this.paused = false;
    delete this.root.dataset.paused;
    if (this.started) this.animator.resume();
    this.resumeFall();
    if (this.dragSession.type !== "draggingDog" && this.fallAnimation?.target !== "dog") this.transitionController.resume();
    if (this.timerCallback) {
      const callback = this.timerCallback;
      const remaining = this.timerRemaining;
      this.scheduleState(callback, remaining);
    }
    if (!this.transitionController.active && isMotionState(this.machine.state)) this.startMotion();
    this.renderGazeNow();
  }
  playDogReleaseAnimation() {
    if (this.reducedMotion.matches) return;
    this.spriteStage.classList.remove("is-settling");
    void this.spriteStage.offsetWidth;
    this.spriteStage.classList.add("is-settling");
    this.spriteStage.addEventListener("animationend", () => this.spriteStage.classList.remove("is-settling"), { once: true });
  }
  walkingEnabled() {
    return window.innerWidth > this.config.mobileBreakpoint && !this.reducedMotion.matches;
  }
  drawBed(layer, definition) {
    const image = this.store.get(definition);
    if (!image) return;
    layer.width = definition.frameWidth;
    layer.height = definition.frameHeight;
    layer.getContext("2d")?.drawImage(image, 0, 0);
  }
};
new DesktopPet().mount();
export {
  DesktopPet
};
