import type { PetState, SpriteDefinition } from "./types";

const petAssetVersion = "1.8.5";
const petAsset = (fileName: string): string =>
  new URL(`../images/pet/${fileName}?v=${petAssetVersion}`, import.meta.url).href;

const petSprite = (fileName: string, fps: number, loop = true, offsetY = 0): SpriteDefinition => ({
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
  offsetY,
});

export const petSprites: Readonly<Record<PetState, SpriteDefinition>> = {
  // 窝沿在画布底部上方约 40px；趴姿抬高到露出前爪，坐姿保留耳尖余量。
  idle: petSprite("shiba-idle.png", 2.4, true, -32),
  sit: petSprite("shiba-sit.png", 2.2, true, -16),
  sleep: petSprite("shiba-sleep.png", 1.6, true, -32),
  wakeUp: petSprite("shiba-wake.png", 4, false, -30),
  leaveBed: petSprite("shiba-walk-v2.png", 7),
  walk: petSprite("shiba-walk-v2.png", 8, true, 0),
  floorRest: {
    ...petSprite("shiba-idle.png", 2.4, true, 0),
    visualScale: 0.95,
  },
  returnBed: petSprite("shiba-walk-v2.png", 8, true, 0),
  enterBed: petSprite("shiba-enter.png", 4, false, -30),
  // 窝外互动立即进入与 floorRest 相同尺寸的趴姿，避免原地踏步和旧互动帧尾巴串层。
  react: {
    ...petSprite("shiba-idle.png", 2.4),
    visualScale: 0.95,
  },
};

export const dogLiftSprite: SpriteDefinition = petSprite("shiba-lift.png", 6, true, 0);
export const bedReactSprite: SpriteDefinition = petSprites.idle;

export const bedBackSprite: SpriteDefinition = {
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
  offsetY: 0,
};

export const bedFrontSprite: SpriteDefinition = {
  ...bedBackSprite,
  src: petAsset("bed-front-mask.png"),
};

export const gazeSprite: SpriteDefinition = {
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
  offsetY: 0,
};

export const heartSprite: SpriteDefinition = {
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
  offsetY: 0,
};

export const spriteSheets = new Map([
  petSprites.idle, bedBackSprite, bedFrontSprite, petSprites.sit,
  ...Object.values(petSprites), dogLiftSprite, gazeSprite, heartSprite,
].map(sprite => [sprite.src, sprite]));
