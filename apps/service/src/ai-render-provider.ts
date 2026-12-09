import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Plan } from "../../../packages/scene-core/src/types.js";

export interface AiRenderStylePreset {
  id: string;
  label: string;
  tagline: string;
  swatches: [string, string, string];
  promptZh: string;
}

export interface AiRenderLightingMood {
  id: string;
  label: string;
  promptZh: string;
}

export const AI_RENDER_STYLE_PRESETS: AiRenderStylePreset[] = [
  {
    id: "preserve",
    label: "忠实增强原风格",
    tagline: "严格保留原有配色与材质，升级杂志级光影质感",
    swatches: ["#ece6dc", "#c8a982", "#353942"],
    promptZh:
      "忠实保持原3D场景的材质色系与家具风格，仅升级为真实室内建筑摄影质感：细腻的自然日光漫反射、柔和接触阴影、织物自然褶皱、木纹微光泽与通透玻璃反射。",
  },
  {
    id: "modern_luxury",
    label: "现代轻奢杂志风",
    tagline: "高级暖灰艺术漆 ｜ 哑光胡桃木 ｜ 细节点缀",
    swatches: ["#dcd6cd", "#6f4e37", "#2c3440"],
    promptZh:
      "仅将原图中已存在的表面材质与光影升级为现代轻奢室内建筑摄影质感：浅暖灰细腻墙面、温润木纹或哑光石材地面、已有家具呈现精细真实布艺/皮革与木纹肌理及柔和漫反射光，严禁新增原图不存在的家具或窗洞。",
  },
  {
    id: "cream_french",
    label: "法式奶油柔光风",
    tagline: "奶杏柔雾墙面 ｜ 柔暖棉麻肌理 ｜ 柔和日光",
    swatches: ["#f5efe6", "#dfc8b0", "#b89b7c"],
    promptZh:
      "仅将原图中已存在的表面材质与光影升级为法式奶油风室内摄影质感：柔滑奶白杏色墙面、温润浅色原木地板、已有软装呈现柔软棉麻织物褶皱与柔和晨光漫反射，严禁凭空增添原图没有的沙发、窗户或摆件。",
  },
  {
    id: "chinese_zen",
    label: "新中式禅意雅居",
    tagline: "深胡桃实木 ｜ 宣纸素白 ｜ 东方留白光影",
    swatches: ["#efe9df", "#5c3d28", "#8c9e8a"],
    promptZh:
      "仅将原图中已存在的表面材质与光影升级为现代新中式禅意摄影质感：已有木质家具呈现温润胡桃木纹、素雅米白墙面、棉麻素色织物与通透静谧光影，严格忠实原图每件物体的位置与轮廓。",
  },
  {
    id: "japanese_wood",
    label: "日式原木自然光",
    tagline: "白橡木纹理 ｜ 亚麻织物 ｜ 清透日光影",
    swatches: ["#f4f0e8", "#cfa97e", "#98a496"],
    promptZh:
      "仅将原图中已存在的表面材质与光影升级为日式原木自然光摄影质感：细腻浅白橡木地板与已有木质家具纹理、柔和亚麻织物与清澈自然光影，严禁修改家具数量、摆位或房间格局。",
  },
  {
    id: "aging_care_warm",
    label: "适老暖木康养风",
    tagline: "防眩暖木色 ｜ 防滑哑光面 ｜ 温馨无障碍氛围",
    swatches: ["#f2eadf", "#c99f72", "#6fa89b"],
    promptZh:
      "仅将原图中已存在的表面材质与光影升级为适老康养居家摄影质感：低眩光暖橡木与米白墙面、防滑哑光木纹地面、柔和家具材质质感，严格保持原有通道与全部物体位置不变。",
  },
];

export const AI_RENDER_LIGHTING_MOODS: AiRenderLightingMood[] = [
  {
    id: "daylight",
    label: "自然晴日柔光",
    promptZh: "柔和自然的室内漫反射日光均匀照亮画面，全局光照通透自然，无过曝死白；严格保留原图墙面饰面与开窗状态，严禁在无窗墙面凭空新增窗户或窗帘。",
  },
  {
    id: "warm_evening",
    label: "傍晚 3000K 暖居",
    promptZh: "温暖治愈的傍晚 3000K 室内暖光氛围，窗外微暮蓝调与室内台灯、隐形灯带暖光柔和交融。",
  },
  {
    id: "night_sleep_2700k",
    label: "深夜 2700K 起夜联动",
    promptZh: "静谧深夜适老睡眠光影氛围，顶灯熄灭压暗，床底与踢脚过道亮起柔和防眩的 2700K 琥珀色起夜感应暖光带，照亮安全通行地面。",
  },
];

export type AiRenderCameraMode = "overview_dollhouse" | "room_interior";

export interface AiRenderRecord {
  renderId: string;
  projectId: string;
  revision: number;
  createdAt: string;
  stylePreset: string;
  styleLabel: string;
  lightingMood: string;
  lightingLabel: string;
  cameraMode: AiRenderCameraMode;
  roomId?: string;
  roomName?: string;
  shotLabel?: string;
  albumId?: string;
  extraPrompt: string;
  provider: string;
  model: string;
  elapsedMs: number;
  cached: boolean;
  beforeUrl: string;
  afterUrl: string;
  promptUsed: string;
}

export interface AiRenderInput {
  projectId: string;
  plan: Plan;
  revision: number;
  snapshotDataUrl: string;
  stylePreset?: string;
  lightingMood?: string;
  cameraMode?: AiRenderCameraMode;
  roomId?: string;
  roomName?: string;
  shotLabel?: string;
  roomFurnitureNames?: string[];
  albumId?: string;
  extraPrompt?: string;
  forceRegenerate?: boolean;
}

export type ExternalImageRendererFn = (params: {
  snapshotDataUrl: string;
  prompt: string;
}) => Promise<{ imageBuffer: Buffer; provider: string; model: string }>;

export function buildGeometryLockedRenderPrompt(params: {
  plan: Plan;
  stylePreset: AiRenderStylePreset;
  lightingMood: AiRenderLightingMood;
  cameraMode?: AiRenderCameraMode;
  roomName?: string;
  roomFurnitureNames?: string[];
  extraPrompt?: string;
}): string {
  const { plan, stylePreset, lightingMood, extraPrompt } = params;
  const cameraMode: AiRenderCameraMode = params.cameraMode || "room_interior";
  const hasSafety = Boolean(plan.source?.safetyProfile?.enabled);
  const safetyNote = hasSafety
    ? "注意保留场景中的无障碍宽通道、防滑地面与适老/康养安全设施布局，不可随意增塞挡路杂物。"
    : "";
  const extra = (extraPrompt || "").trim();

  if (cameraMode === "overview_dollhouse") {
    const roomNames = (plan.rooms || [])
      .map((r) => r.name)
      .filter(Boolean)
      .slice(0, 8);
    const dollhouseLight =
      lightingMood.id === "warm_evening"
        ? "采用温暖柔和的 3000K 室内漫反射暖光照亮各个房间内部地面与家具，墙外建筑底板保持素净柔和浅暖灰，严禁凭空绘制室外天空或阳台夜景。"
        : lightingMood.id === "night_sleep_2700k"
          ? "采用静谧深夜 2700K 低眩光适老地脚感应暖光从床底与过道柔和照亮各房间地面，整体光影层次清晰，墙外底板保持克制柔暗素色。"
          : "采用柔和明亮的自然天光从高处斜洒照亮整个无顶剖切模型内部，阴影柔和自然，材质肌理清晰，墙外保持干净浅象牙建筑展示底色。";

    return [
      "【严格 3D 俯视剖切模型锁定指令】输入图是一张无天花板的 3D 全屋俯视剖切建筑模型（等轴测/45度鸟瞰沙盘视角）。",
      "你必须 100% 严格保持原图的俯视剖切机位角度、全部房间的隔墙拓扑轮廓、墙体顶部切面、门窗开口以及每一件家具的相对位置、比例与朝向完全一致！",
      "【绝对禁令】严格禁止将机位改为室内平视人眼视角！严格禁止添加天花板封顶！严格禁止只放大绘制单个房间！严格禁止凭空增删或移动主要家具！",
      roomNames.length ? `全屋真实房间拓扑包含：${roomNames.join("、")}。` : "",
      `材质与风格升级（仅应用于该 3D 剖切模型内部材质与光影）：${stylePreset.promptZh}`,
      dollhouseLight,
      safetyNote,
      extra ? `额外细节要求：${extra}。` : "",
      "最终输出一张无文字、无水印、无UI标注气泡的建筑大师工作室级超清 3D 剖切沙盘实景渲染图（Architectural Cutaway Dollhouse Photorealistic Rendering）。",
    ]
      .filter(Boolean)
      .join("");
  }

  // room_interior: pixel-aligned Image-to-Image photorealistic relighting strictly locked to visible 3D pixels!
  const rawFurn =
    Array.isArray(params.roomFurnitureNames) && params.roomFurnitureNames.length
      ? params.roomFurnitureNames
      : (plan.furniture || []).map((f) => f.name);
  const scopedFurn = [...new Set(
    rawFurn
      .filter(Boolean)
      .map((nm) => String(nm).replace(/（.*?）|\(.*?\)/g, "").replace(/\s*[A-Za-z]?\d+[A-Za-z]?$/g, "").trim())
      .filter((nm) => Boolean(nm) && !/窗帘|curtain/i.test(nm)),
  )].slice(0, 6);
  const roomHeader = params.roomName
    ? `当前画面为该户型中「${params.roomName}」内部 1.45 米真实人眼平视室内透视图，墙体与天花板完整。`
    : `当前画面为真实室内人眼平视透视图。${(plan.rooms || []).map((r) => r.name).filter(Boolean).length ? `当前空间包含：${(plan.rooms || []).map((r) => r.name).filter(Boolean).slice(0, 4).join("、")}。` : ""}`;

  return [
    "请对输入的 3D 室内工程图进行「严格像素对齐级写实重渲染（Image-to-Image Photorealistic Material & Lighting Refinement）」，严禁重新构图：",
    roomHeader,
    "1. 100%严格保持输入图的相机机位、焦距视野、透视消失点、画面裁切边界，以及画面中每一件已有物体的精确坐标、尺寸比例、朝向与颜色基调（严格保留原图中的每一面墙体饰面材质如木格栅/乳胶漆、挂画、床具、柜体、桌椅、绿植与桌面摆件，不可改换结构或风格布局）。",
    "2. 严禁拉远、旋转或平移镜头！严禁在画面中凭空新增输入图里原本没有出现的窗户、窗帘、茶几、椅子、沙发、绿植或其他任何家具，严禁删除、移动或替换原图中已有的家具与墙面，也禁止切换为俯视图。",
    scopedFurn.length
      ? `（仅作画面内已有物体的材质识别参考，若某项未出现在当前镜头视野中严禁补画：${scopedFurn.join("、")}。）`
      : "",
    `3. 仅做真实物理材质与光影升级：${stylePreset.promptZh}${lightingMood.promptZh}`,
    safetyNote,
    extra ? `4. 额外细节微调（仅在不改变原图几何的前提下应用）：${extra}。` : "",
    "自然消除 3D 模型硬边与塑料感，增强真实织物褶皱、实木微光泽与柔和接触阴影，绝对禁止添加任何文字、标签、箭头或水印，输出建筑杂志级超清室内实景照片。",
  ]
    .filter(Boolean)
    .join("");
}

async function fetchBuffer(url: string, timeoutMs = 45_000): Promise<Buffer> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { signal: ctrl.signal });
    if (!resp.ok) throw new Error(`Download rendered image HTTP ${resp.status}`);
    const arr = await resp.arrayBuffer();
    return Buffer.from(arr);
  } finally {
    clearTimeout(timer);
  }
}

async function callDashScopeQwenImage2(
  apiKey: string,
  model: string,
  snapshotDataUrl: string,
  prompt: string,
): Promise<{ imageBuffer: Buffer; provider: string; model: string }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 75_000);
  try {
    const resp = await fetch(
      "https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          input: {
            messages: [
              {
                role: "user",
                content: [{ image: snapshotDataUrl }, { text: prompt }],
              },
            ],
          },
          parameters: {
            n: 1,
            watermark: false,
            prompt_extend: false,
            negative_prompt:
              "改变相机视角，拉远镜头，重新构图，改变墙面饰面材质，凭空增加窗户或窗帘，凭空增加茶几或椅子，新增原图不存在的家具，删除原有家具，移动家具位置，卡通画风，文字标注，水印",
          },
        }),
        signal: ctrl.signal,
      },
    );
    const data: any = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(
        `DashScope ${model} HTTP ${resp.status}: ${data?.message || JSON.stringify(data).slice(0, 200)}`,
      );
    }
    const content = data?.output?.choices?.[0]?.message?.content;
    const imgItem = Array.isArray(content)
      ? content.find((c: any) => typeof c?.image === "string" && c.image)
      : undefined;
    if (!imgItem?.image) {
      throw new Error(`DashScope ${model} returned no image url`);
    }
    const imageBuffer = await fetchBuffer(imgItem.image);
    return { imageBuffer, provider: "dashscope-multimodal", model };
  } finally {
    clearTimeout(timer);
  }
}

async function callDashScopeWanxImageEdit(
  apiKey: string,
  snapshotDataUrl: string,
  prompt: string,
): Promise<{ imageBuffer: Buffer; provider: string; model: string }> {
  const model = "wanx2.1-imageedit";
  const submitResp = await fetch(
    "https://dashscope.aliyuncs.com/api/v1/services/aigc/image2image/image-synthesis",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "X-DashScope-Async": "enable",
      },
      body: JSON.stringify({
        model,
        input: {
          function: "description_edit",
          prompt,
          base_image_url: snapshotDataUrl,
        },
        parameters: {
          n: 1,
          watermark: false,
          prompt_extend: false,
          negative_prompt:
            "改变相机视角，改变房间格局，增删或移动家具，文字标注，水印",
        },
      }),
    },
  );
  const submitData: any = await submitResp.json().catch(() => ({}));
  if (!submitResp.ok || !submitData?.output?.task_id) {
    throw new Error(
      `DashScope ${model} submit HTTP ${submitResp.status}: ${submitData?.message || "no task_id"}`,
    );
  }
  const taskId = String(submitData.output.task_id);
  for (let i = 0; i < 32; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const pollResp = await fetch(
      `https://dashscope.aliyuncs.com/api/v1/tasks/${encodeURIComponent(taskId)}`,
      { headers: { Authorization: `Bearer ${apiKey}` } },
    );
    const pollData: any = await pollResp.json().catch(() => ({}));
    const status = pollData?.output?.task_status;
    if (status === "SUCCEEDED") {
      const url = pollData?.output?.results?.[0]?.url;
      if (!url) throw new Error("Wanx succeeded without result URL");
      const imageBuffer = await fetchBuffer(url);
      return { imageBuffer, provider: "dashscope-wanx-async", model };
    }
    if (status === "FAILED" || status === "CANCELED") {
      throw new Error(
        `Wanx task ${status}: ${pollData?.output?.message || pollData?.output?.code || "unknown"}`,
      );
    }
  }
  throw new Error("DashScope wanx2.1-imageedit timed out");
}

export class AiRenderService {
  private readonly rendersRoot: string;
  private readonly customRenderer?: ExternalImageRendererFn;

  constructor(dataDir: string, customRenderer?: ExternalImageRendererFn) {
    this.rendersRoot = path.join(dataDir, "ai-renders");
    fs.mkdirSync(this.rendersRoot, { recursive: true });
    this.customRenderer = customRenderer;
  }

  private resolveApiKey(): string {
    return (
      process.env.ACTISCAPE_RENDER_API_KEY?.trim() ||
      process.env.ACTISCAPE_VISION_API_KEY?.trim() ||
      process.env.DEEPSEEK_API_KEY?.trim() ||
      ""
    );
  }

  status() {
    const hasKey = Boolean(this.resolveApiKey() || this.customRenderer);
    return {
      configured: hasKey,
      primaryModel: process.env.ACTISCAPE_RENDER_MODEL?.trim() || "qwen-image-2.0",
      fallbackModel: "wanx2.1-imageedit",
      providerMode: process.env.ACTISCAPE_RENDER_PROVIDER?.trim() || "dashscope-pluggable",
      presets: AI_RENDER_STYLE_PRESETS,
      lightingMoods: AI_RENDER_LIGHTING_MOODS,
    };
  }

  private safeProjectDir(projectId: string): string {
    const safe = projectId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80);
    return path.join(this.rendersRoot, safe);
  }

  private indexFile(projectId: string): string {
    return path.join(this.safeProjectDir(projectId), "index.json");
  }

  listRenders(projectId: string): AiRenderRecord[] {
    const idxPath = this.indexFile(projectId);
    if (!fs.existsSync(idxPath)) return [];
    try {
      const parsed = JSON.parse(fs.readFileSync(idxPath, "utf8"));
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  getFilePath(projectId: string, filename: string): string | undefined {
    const cleanFile = path.basename(filename);
    if (!/^[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp)$/i.test(cleanFile)) return undefined;
    const full = path.join(this.safeProjectDir(projectId), cleanFile);
    if (!fs.existsSync(full)) return undefined;
    return full;
  }

  async renderPhotoreal(input: AiRenderInput): Promise<AiRenderRecord> {
    const startedAt = Date.now();
    const stylePreset =
      AI_RENDER_STYLE_PRESETS.find((s) => s.id === input.stylePreset) ||
      AI_RENDER_STYLE_PRESETS[0];
    const lightingMood =
      AI_RENDER_LIGHTING_MOODS.find((m) => m.id === input.lightingMood) ||
      AI_RENDER_LIGHTING_MOODS[0];
    const extraPrompt = (input.extraPrompt || "").trim().slice(0, 300);

    const dataUriMatch = input.snapshotDataUrl.match(
      /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=\s]+)$/i,
    );
    if (!dataUriMatch) {
      throw new Error("无效的 3D 视口截图格式（需要 Base64 Data URI）");
    }
    const ext = dataUriMatch[1].toLowerCase() === "png" ? "png" : "jpg";
    const beforeBuffer = Buffer.from(dataUriMatch[2].replace(/\s+/g, ""), "base64");
    if (beforeBuffer.length < 200 || beforeBuffer.length > 12 * 1024 * 1024) {
      throw new Error("视口截图大小超出限制");
    }

    const cameraMode: AiRenderCameraMode = input.cameraMode || "room_interior";
    const promptUsed = buildGeometryLockedRenderPrompt({
      plan: input.plan,
      stylePreset,
      lightingMood,
      cameraMode,
      roomName: input.roomName,
      roomFurnitureNames: input.roomFurnitureNames,
      extraPrompt,
    });

    const hash = crypto
      .createHash("sha256")
      .update(beforeBuffer)
      .update("|")
      .update(stylePreset.id)
      .update("|")
      .update(lightingMood.id)
      .update("|")
      .update(cameraMode)
      .update("|")
      .update(input.roomId || "")
      .update("|")
      .update(extraPrompt)
      .digest("hex")
      .slice(0, 14);

    const existing = this.listRenders(input.projectId);
    if (!input.forceRegenerate) {
      const hit = existing.find((r) => r.renderId === hash);
      if (hit && this.getFilePath(input.projectId, path.basename(hit.afterUrl))) {
        return { ...hit, cached: true, elapsedMs: Date.now() - startedAt };
      }
      // Also recover if rendered PNG already exists on disk (e.g. from parallel batch)
      const diskAfter = this.getFilePath(input.projectId, `${hash}-after.png`);
      const diskBefore =
        this.getFilePath(input.projectId, `${hash}-before.${ext}`) ||
        this.getFilePath(input.projectId, `${hash}-before.jpg`) ||
        this.getFilePath(input.projectId, `${hash}-before.png`);
      if (diskAfter && diskBefore) {
        const safePid = encodeURIComponent(
          input.projectId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80),
        );
        const recovered: AiRenderRecord = {
          renderId: hash,
          projectId: input.projectId,
          revision: input.revision,
          createdAt: new Date().toISOString(),
          stylePreset: stylePreset.id,
          styleLabel: stylePreset.label,
          lightingMood: lightingMood.id,
          lightingLabel: lightingMood.label,
          cameraMode,
          ...(input.roomId ? { roomId: input.roomId } : {}),
          ...(input.roomName ? { roomName: input.roomName } : {}),
          ...(input.shotLabel ? { shotLabel: input.shotLabel } : {}),
          ...(input.albumId ? { albumId: input.albumId } : {}),
          extraPrompt,
          provider: "dashscope-multimodal",
          model: process.env.ACTISCAPE_RENDER_MODEL?.trim() || "qwen-image-2.0",
          elapsedMs: Date.now() - startedAt,
          cached: true,
          beforeUrl: `/api/ai-renders/${safePid}/${path.basename(diskBefore)}`,
          afterUrl: `/api/ai-renders/${safePid}/${path.basename(diskAfter)}`,
          promptUsed,
        };
        const latest = this.listRenders(input.projectId);
        const merged = [recovered, ...latest.filter((r) => r.renderId !== hash)].slice(0, 24);
        fs.writeFileSync(this.indexFile(input.projectId), JSON.stringify(merged, null, 2));
        return recovered;
      }
    }

    const renderId = input.forceRegenerate
      ? `${hash}-${Date.now().toString(36).slice(-4)}`
      : hash;

    let rendered: { imageBuffer: Buffer; provider: string; model: string };
    if (this.customRenderer) {
      rendered = await this.customRenderer({
        snapshotDataUrl: input.snapshotDataUrl,
        prompt: promptUsed,
      });
    } else {
      const apiKey = this.resolveApiKey();
      if (!apiKey) {
        throw new Error(
          "未检测到图生图 API Key（请配置 ACTISCAPE_RENDER_API_KEY 或 ACTISCAPE_VISION_API_KEY）",
        );
      }
      const primaryModel =
        process.env.ACTISCAPE_RENDER_MODEL?.trim() || "qwen-image-2.0";
      try {
        rendered = await callDashScopeQwenImage2(
          apiKey,
          primaryModel,
          input.snapshotDataUrl,
          promptUsed,
        );
      } catch (primaryErr) {
        rendered = await callDashScopeWanxImageEdit(
          apiKey,
          input.snapshotDataUrl,
          promptUsed,
        ).catch((fallbackErr) => {
          throw new Error(
            `写实渲染主备接口均失败：主(${String(primaryErr)})；备(${String(fallbackErr)})`,
          );
        });
      }
    }

    const projDir = this.safeProjectDir(input.projectId);
    fs.mkdirSync(projDir, { recursive: true });
    const beforeFile = `${renderId}-before.${ext}`;
    const afterFile = `${renderId}-after.png`;
    fs.writeFileSync(path.join(projDir, beforeFile), beforeBuffer);
    fs.writeFileSync(path.join(projDir, afterFile), rendered.imageBuffer);

    const safePid = encodeURIComponent(
      input.projectId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80),
    );
    const record: AiRenderRecord = {
      renderId,
      projectId: input.projectId,
      revision: input.revision,
      createdAt: new Date().toISOString(),
      stylePreset: stylePreset.id,
      styleLabel: stylePreset.label,
      lightingMood: lightingMood.id,
      lightingLabel: lightingMood.label,
      cameraMode,
      ...(input.roomId ? { roomId: input.roomId } : {}),
      ...(input.roomName ? { roomName: input.roomName } : {}),
      ...(input.shotLabel ? { shotLabel: input.shotLabel } : {}),
      ...(input.albumId ? { albumId: input.albumId } : {}),
      extraPrompt,
      provider: rendered.provider,
      model: rendered.model,
      elapsedMs: Date.now() - startedAt,
      cached: false,
      beforeUrl: `/api/ai-renders/${safePid}/${beforeFile}`,
      afterUrl: `/api/ai-renders/${safePid}/${afterFile}`,
      promptUsed,
    };

    // Re-read index.json synchronously AFTER async render completes so parallel album workers never clobber each other!
    const latestExisting = this.listRenders(input.projectId);
    const nextList = [
      record,
      ...latestExisting.filter((r) => r.renderId !== record.renderId),
    ].slice(0, 24);
    fs.writeFileSync(this.indexFile(input.projectId), JSON.stringify(nextList, null, 2));
    return record;
  }
}
