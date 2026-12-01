import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";

export default defineConfig(({mode}) => {
  // 两页共用组件，构建目标只允许写入对应作品目录。
  if (!["ts-tl","treasury-options"].includes(mode)) throw new Error("请选择利率作品目录");
  return { root:fileURLToPath(new URL(mode+"/",import.meta.url)), base:"./", plugins:[react()],
    build:{outDir:fileURLToPath(new URL("../../"+mode+"/",import.meta.url)),emptyOutDir:true} };
});
