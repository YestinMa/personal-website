import type { SpriteDefinition } from "./types";
import type { SpriteStore } from "./SpriteStore";
import { petSprites } from "./petAssets";

export class SpriteAnimator {
  private requested = petSprites.idle;
  private displayed: SpriteDefinition | null = null;
  private frame = 0;
  private timer = 0;
  private paused = true;
  private readonly context: CanvasRenderingContext2D;

  constructor(private readonly element: HTMLCanvasElement, private readonly store: SpriteStore) {
    element.width = petSprites.idle.frameWidth;
    element.height = petSprites.idle.frameHeight;
    const context = element.getContext("2d");
    if (!context) throw new Error("无法初始化桌宠画布");
    this.context = context;
    // 整帧覆盖透明像素，无需先清空可见画布。
    context.globalCompositeOperation = "copy";
    context.imageSmoothingEnabled = false;
  }

  get currentDefinition(): SpriteDefinition | null {
    return this.displayed;
  }

  setDefinition(definition: SpriteDefinition): void {
    this.requested = definition;
    this.refresh();
  }

  refresh(): void {
    // 只兑现当前动作，迟到的旧请求不能把已切换的姿态覆盖回去。
    // 落地后可原地休息，但保留步态请求，解码完成时自动换帧。
    const resting = this.requested.src === petSprites.walk.src && this.store.get(petSprites.floorRest);
    const next = this.store.get(this.requested) ? this.requested :
      resting ? petSprites.floorRest :
      this.displayed ?? [petSprites.idle, petSprites.sit, petSprites.sleep, petSprites.walk]
        .find(sprite => this.store.get(sprite));
    if (!next || next === this.displayed) return;
    window.clearTimeout(this.timer);
    this.displayed = next;
    this.frame = 0;
    this.element.style.setProperty("--sprite-visual-scale", String(next.visualScale));
    this.element.style.setProperty("--sprite-offset-x", next.offsetX + "px");
    this.draw();
  }

  private draw(): void {
    const sprite = this.displayed;
    if (!sprite) return;
    const image = this.store.get(sprite);
    if (!image) return;
    const { frameWidth: w, frameHeight: h, frameCount, fps, loop } = sprite;
    this.context.drawImage(image, this.frame * w, 0, w, h, 0, 0, w, h);
    // 像素动画仅在换帧时唤醒，非循环动作停在最后一帧。
    if (this.paused || (!loop && this.frame === frameCount - 1)) return;
    this.timer = window.setTimeout(() => {
      this.frame = (this.frame + 1) % frameCount;
      this.draw();
    }, 1000 / fps);
  }

  pause(): void {
    this.paused = true;
    window.clearTimeout(this.timer);
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.draw();
  }

  destroy(): void {
    this.pause();
  }
}
