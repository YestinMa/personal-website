import { spriteSheets, petSprites, bedBackSprite } from "./petAssets";
import type { SpriteDefinition } from "./types";

// 每个 URL 只保留一份已解码的图集，动作切换不再触发 CSS 图片请求。
export class SpriteStore {
  private readonly images = new Map<string, HTMLImageElement>();
  private readonly pending = new Map<string, HTMLImageElement>();
  private readonly retries = new Map<string, number>();
  private disposed = false;

  constructor(private readonly onReady: (src: string) => void) {}

  get(sprite: SpriteDefinition): HTMLImageElement | undefined {
    return this.images.get(sprite.src);
  }

  start(): void {
    window.addEventListener("online", this.loadMissing);
    this.loadMissing();
  }

  private readonly loadMissing = (): void => {
    for (const sprite of spriteSheets.values()) {
      if (!this.get(sprite) && !this.pending.has(sprite.src)) {
        window.clearTimeout(this.retries.get(sprite.src));
        this.retries.delete(sprite.src);
        void this.load(sprite, 0);
      }
    }
  };

  private async load(sprite: SpriteDefinition, attempt: number): Promise<void> {
    const { src, frameWidth, frameHeight, frameCount } = sprite;
    const image = new Image();
    this.pending.set(src, image);
    image.fetchPriority = src === petSprites.idle.src || src === bedBackSprite.src ? "high" : "auto";
    image.src = src;
    // 请求悬挂时取消该张图片，不让装饰性素材阻塞首帧。
    const timeout = window.setTimeout(() => image.removeAttribute("src"), 10000);
    try {
      await image.decode();
      if (image.naturalWidth !== frameWidth * frameCount || image.naturalHeight !== frameHeight) {
        throw new Error("图集尺寸与帧定义不符");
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
        console.warn("桌宠素材暂不可用", src, error);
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

  destroy(): void {
    this.disposed = true;
    window.removeEventListener("online", this.loadMissing);
    this.pending.forEach(image => image.removeAttribute("src"));
    this.retries.forEach(id => window.clearTimeout(id));
    this.retries.clear();
    this.images.clear();
  }
}
