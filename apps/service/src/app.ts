import Fastify from "fastify";
import multipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";
import swagger from "@fastify/swagger";
import fs from "node:fs";
import path from "node:path";
import type { ServerResponse } from "node:http";
import {
  catalogGroups,
  catalog,
  freeShapes,
  freeMaterials,
  furnitureStyles,
  styleTypes,
  openingTypes,
  blankPlan,
  checkScene,
  SceneError,
  type Mutation,
} from "../../../packages/scene-core/src/index.js";
import { ProjectStore } from "./store.js";
import { inspectGlb } from "./assets.js";
import {
  AssetProvider,
  type ReferenceImageInput,
  type ReferenceViewLabel,
} from "./asset-provider.js";
import { candidateRoutes } from "./candidate-routes.js";
import { floorplanRoutes } from "./floorplan-routes.js";
import { SceneDraftStore } from "./scene-drafts.js";
import { sceneDraftRoutes } from "./scene-draft-routes.js";
import { RoutedFloorplanStore } from "./scene-floorplan-drafts.js";
import { agentProxy } from "./agent-proxy.js";
import { agentArtsProxy } from "./agentarts-proxy.js";
import { safetyRoutes } from "./safety-routes.js";
import { agentartsHubRoutes } from "./agentarts-hub-routes.js";
import { harnessRoutes } from "./harness-routes.js";
import { aiRenderRoutes } from "./ai-render-routes.js";
import { remyRoutes } from "./remy-routes.js";
import { registerAssetDemo } from "./asset-demo.js";

const VALID_REF_VIEWS = new Set<ReferenceViewLabel>([
  "back",
  "left",
  "right",
  "top",
  "bottom",
]);


const WORKSPACE_ID_RE = /^[a-zA-Z0-9_-]{4,64}$/;
function cookieValue(req: any, name: string): string {
  const raw = typeof req.headers?.cookie === "string" ? req.headers.cookie : "";
  if (!raw) return "";
  const prefix = `${name}=`;
  const hit = raw
    .split(";")
    .map((part: string) => part.trim())
    .find((part: string) => part.startsWith(prefix));
  return hit ? decodeURIComponent(hit.slice(prefix.length)) : "";
}

function requestWorkspace(req: any): string | undefined {
  const fromHeader =
    typeof req.headers?.["x-actiscape-workspace"] === "string"
      ? req.headers["x-actiscape-workspace"]
      : "";
  let fromQuery = "";
  try {
    fromQuery =
      new URL(req.url, "http://service").searchParams.get("workspace") || "";
  } catch {}
  const fromCookie = cookieValue(req, "actiscape_ws");
  const clean = (fromHeader || fromQuery || fromCookie).trim();
  if (!clean || clean === "__admin__" || clean === "all") return undefined;
  return WORKSPACE_ID_RE.test(clean) ? clean : undefined;
}


const SUBPATH_PROXY_RE = /^\/(aiforward[0-9A-Za-z_-]+)(?=\/|\?|$)/;

function buildSubpathShim(basePrefix: string): string {
  const b = JSON.stringify(basePrefix);
  return `<script>(function(){var B=${b};window.__ACTISCAPE_BASE__=B;var AP=/^\\/(api|assets|favicon\\.svg|fonts|hero-assets|landing-showcase|models|remy-samples|showcase-renders|showcase-thumbs|textures|uploads)(\\/|\\?|$)/;var ORIG=window.location.origin;function p(u){if(typeof u!=="string")return u;if(u.indexOf(ORIG+"/")===0){var rel=u.slice(ORIG.length);if(rel.indexOf(B+"/")!==0&&rel!==B&&AP.test(rel))return ORIG+B+rel;return u;}if(u.indexOf(B+"/")===0||u===B)return u;if(AP.test(u))return B+u;return u;}function rwHtml(s){if(typeof s!=="string"||s.indexOf("/")<0)return s;s=s.replace(/((?:src|href)\\s*=\\s*["'])\\/(api|assets|favicon\\.svg|fonts|hero-assets|landing-showcase|models|remy-samples|showcase-renders|showcase-thumbs|textures|uploads)(?=\\/|\\?|["'])/g,"$1"+B+"/$2");s=s.replace(/(url\\(\\s*['"]?)\\/(api|assets|favicon\\.svg|fonts|hero-assets|landing-showcase|models|remy-samples|showcase-renders|showcase-thumbs|textures|uploads)(?=\\/)/g,"$1"+B+"/$2");return s;}try{var ofetch=window.fetch.bind(window);window.fetch=function(input,init){if(typeof input==="string"){input=p(input);}else if(input instanceof URL){input=new URL(p(input.href));}else if(input&&typeof input==="object"&&typeof input.url==="string"){var nu=p(input.url);if(nu!==input.url)input=new Request(nu,input);}return ofetch(input,init);};}catch(e){}try{var OES=window.EventSource;if(OES){var WES=function(u,cfg){var nu=typeof u==="string"?p(u):(u instanceof URL?p(u.href):u);return cfg!==undefined?new OES(nu,cfg):new OES(nu);};WES.prototype=OES.prototype;WES.CONNECTING=OES.CONNECTING;WES.OPEN=OES.OPEN;WES.CLOSED=OES.CLOSED;window.EventSource=WES;}}catch(e){}try{var oxhr=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(m,u){var a=Array.prototype.slice.call(arguments);if(typeof u==="string")a[1]=p(u);else if(u instanceof URL)a[1]=p(u.href);return oxhr.apply(this,a);};}catch(e){}try{var oopen=window.open;window.open=function(u){var a=Array.prototype.slice.call(arguments);if(typeof u==="string")a[0]=p(u);return oopen.apply(this,a);};}catch(e){}function patchProp(proto,prop){try{var d=Object.getOwnPropertyDescriptor(proto,prop);if(d&&d.set){Object.defineProperty(proto,prop,{configurable:true,enumerable:d.enumerable,get:d.get,set:function(v){return d.set.call(this,p(v));}});}}catch(e){}}patchProp(HTMLImageElement.prototype,"src");patchProp(HTMLAnchorElement.prototype,"href");patchProp(HTMLLinkElement.prototype,"href");patchProp(HTMLScriptElement.prototype,"src");try{var oset=Element.prototype.setAttribute;Element.prototype.setAttribute=function(k,v){if((k==="src"||k==="href")&&typeof v==="string")v=p(v);return oset.call(this,k,v);};}catch(e){}try{var ih=Object.getOwnPropertyDescriptor(Element.prototype,"innerHTML");if(ih&&ih.set){Object.defineProperty(Element.prototype,"innerHTML",{configurable:true,enumerable:ih.enumerable,get:ih.get,set:function(v){return ih.set.call(this,rwHtml(v));}});}}catch(e){}try{var oiah=Element.prototype.insertAdjacentHTML;Element.prototype.insertAdjacentHTML=function(pos,html){return oiah.call(this,pos,rwHtml(html));};}catch(e){}try{["replaceState","pushState"].forEach(function(fn){var orig=history[fn];if(!orig)return;history[fn]=function(st,ti,u){if(typeof u==="string"&&u.charAt(0)==="/"&&u.charAt(1)!=="/"&&u.indexOf(B+"/")!==0&&u!==B)u=B+u;return orig.call(this,st,ti,u);};});}catch(e){}})();</script>`;
}

function rewriteHtmlForSubpath(html: string, basePrefix: string): string {
  const rewritten = html.replace(
    /((?:src|href)=["'])\/(?!\/)/g,
    `$1${basePrefix}/`,
  );
  const shim = buildSubpathShim(basePrefix);
  if (/<head[^>]*>/i.test(rewritten)) {
    return rewritten.replace(/<head[^>]*>/i, (m) => `${m}${shim}`);
  }
  return `${shim}${rewritten}`;
}

function rewriteCssForSubpath(css: string, basePrefix: string): string {
  return css.replace(/(url\(\s*['"]?)\/(?!\/)/g, `$1${basePrefix}/`);
}

async function readPayloadUtf8(payload: unknown): Promise<string | null> {
  if (typeof payload === "string") return payload;
  if (Buffer.isBuffer(payload)) return payload.toString("utf8");
  if (payload && typeof (payload as any)[Symbol.asyncIterator] === "function") {
    const chunks: Buffer[] = [];
    for await (const chunk of payload as AsyncIterable<Buffer | string>) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks).toString("utf8");
  }
  return null;
}

export async function createApp(options: {
  dataDir: string;
  staticDir?: string;
  logger?: boolean;
  asset?: {
    cacheDir?: string;
    serviceUrl?: string;
    apiKey?: string;
    demoAssetPath?: string;
    timeoutMs?: number;
  };
}) {
  const app = Fastify({
    logger: options.logger ?? true,
    bodyLimit: 20 * 1024 * 1024,
    ajv: { customOptions: { removeAdditional: false } },
    rewriteUrl(req) {
      const raw = req.url || "/";
      const m = SUBPATH_PROXY_RE.exec(raw);
      if (!m) return raw;
      const prefix = `/${m[1]}`;
      (req as any).__actiscapeBasePrefix = prefix;
      const rest = raw.slice(prefix.length);
      (req as any).__actiscapeNeedsTrailingSlash =
        rest === "" || rest.startsWith("?");
      if (!rest || rest.startsWith("?")) return `/${rest}`;
      return rest;
    },
  });
  const store = new ProjectStore(options.dataDir),
    streams = new Map<string, Set<ServerResponse>>();
  const assetProvider = new AssetProvider({
    store,
    dataDir: options.dataDir,
    logger: app.log,
    ...(options.asset || {}),
  });
  const notify = (id: string, revision: number) => {
    for (const stream of streams.get(id) || [])
      stream.write(
        `id: ${revision}\nevent: revision\ndata: ${JSON.stringify({ revision })}\n\n`,
      );
  };
  await app.register(swagger, {
    openapi: {
      info: {
        title: "ActiScape scene tools",
        version: "1.0.0",
        description:
          "All scene lengths are mm. Mutations require operationId and baseRevision. Trusted single-user development service.",
      },
    },
  });
  await app.register(multipart, {
    limits: { fileSize: 50 * 1024 * 1024, files: 6 },
  });
  app.setErrorHandler((error: any, _request, reply) => {
    const status =
      error instanceof SceneError ? error.status : error.statusCode || 500;
    reply.code(status).send({
      error: error.code || "INTERNAL_ERROR",
      message: status === 500 ? "服务内部错误，请查看日志" : error.message,
      ...(error.details ? { details: error.details } : {}),
    });
    if (status >= 500) app.log.error(error);
  });
  app.addHook("onRequest", async (request, reply) => {
    const basePrefix = (request.raw as any).__actiscapeBasePrefix as
      | string
      | undefined;
    if (basePrefix && (request.raw as any).__actiscapeNeedsTrailingSlash) {
      const rawUrl = request.raw.url || "";
      const qIdx = rawUrl.indexOf("?");
      const qs = qIdx >= 0 ? rawUrl.slice(qIdx) : "";
      reply.code(302).header("location", `${basePrefix}/${qs}`).send();
      return reply;
    }
    const token = process.env.ACTISCAPE_TOOL_TOKEN?.trim();
    if (!token) return;
    const pathname = (request.url || request.raw.url || "").split("?")[0];
    if (!pathname.startsWith("/api/") || pathname === "/api/health") {
      const qTok = new URL(request.url, "http://service").searchParams.get("token");
      if (qTok === token) {
        const isHttps = request.headers["x-forwarded-proto"] === "https";
        reply.header(
          "set-cookie",
          `actiscape_token=${token}; Path=/; HttpOnly; SameSite=Lax${isHttps ? "; Secure" : ""}`,
        );
      }
      return;
    }
    const authorization = request.headers.authorization;
    const headerToken = request.headers["x-actiscape-token"];
    const queryToken = new URL(request.url, "http://service").searchParams.get(
      "token",
    );
    const cookieToken = (request.headers.cookie || "")
      .split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith("actiscape_token="))
      ?.slice("actiscape_token=".length);
    const allowed =
      authorization === `Bearer ${token}` ||
      headerToken === token ||
      queryToken === token ||
      cookieToken === token;
    if (allowed) {
      if (cookieToken !== token) {
        const isHttps = request.headers["x-forwarded-proto"] === "https";
        reply.header(
          "set-cookie",
          `actiscape_token=${token}; Path=/; HttpOnly; SameSite=Lax${isHttps ? "; Secure" : ""}`,
        );
      }
      return;
    }
    // Public studio mode (default enabled unless ACTISCAPE_REQUIRE_UI_TOKEN=1):
    // Browser visitors carry an isolated x-actiscape-workspace ID and are strictly sandboxed by preHandler.
    const requireUiToken = process.env.ACTISCAPE_REQUIRE_UI_TOKEN === "1";
    const visitorWs = !requireUiToken ? requestWorkspace(request) : undefined;
    if (visitorWs) {
      if (cookieValue(request, "actiscape_ws") !== visitorWs) {
        const isHttps = request.headers["x-forwarded-proto"] === "https";
        reply.header(
          "set-cookie",
          `actiscape_ws=${encodeURIComponent(visitorWs)}; Path=/; HttpOnly; SameSite=Lax${isHttps ? "; Secure" : ""}`,
        );
      }
      return;
    }
    return reply.code(401).send({
      error: "UNAUTHORIZED",
      message: "缺少或错误的 ACTISCAPE_TOOL_TOKEN Bearer 令牌",
    });
  });
  // Per-browser visitor workspace isolation guard.
  // Internal service/Agent calls and automated tests omit x-actiscape-workspace and stay unrestricted.
  app.addHook("preHandler", async (request, reply) => {
    const ws = requestWorkspace(request);
    if (!ws) return;
    const pathname = (request.raw.url || "").split("?")[0];
    const projMatch = pathname.match(/^\/api\/projects\/([^/]+)(\/.*)?$/);
    if (projMatch) {
      const pid = decodeURIComponent(projMatch[1]);
      const sub = projMatch[2] || "";
      if (store.hasProject(pid)) {
        const owner = store.getOwner("project", pid);
        if (owner !== ws && owner !== "public") {
          return reply.code(403).send({
            error: "WORKSPACE_FORBIDDEN",
            message: "该项目属于其他访客的独立工作空间，无法访问或修改",
          });
        }
        const readOnlySafePost =
          sub === "/fork" ||
          sub === "/checks" ||
          sub === "/safety-audit" ||
          sub === "/export-mujoco" ||
          sub === "/render" ||
          sub === "/ai-render";
        if (owner === "public" && request.method !== "GET" && !readOnlySafePost) {
          return reply.code(403).send({
            error: "PUBLIC_READONLY",
            message: "公共演示项目为只读保护，请点击「创建个人副本」后再编辑",
          });
        }
      }
      return;
    }
    if (
      request.method === "POST" &&
      pathname.startsWith("/api/agent/conversations")
    ) {
      const pid = (request.body as any)?.projectId;
      if (typeof pid === "string" && pid && store.hasProject(pid)) {
        const owner = store.getOwner("project", pid);
        if (owner !== ws && owner !== "public") {
          return reply.code(403).send({
            error: "WORKSPACE_FORBIDDEN",
            message: "该项目属于其他访客的独立工作空间，无法访问或发起 AI 任务",
          });
        }
        const isTaskSubmit = /^\/api\/agent\/conversations\/[^/]+\/tasks$/.test(
          pathname,
        );
        if (owner === "public" && isTaskSubmit) {
          return reply.code(403).send({
            error: "PUBLIC_READONLY",
            message: "公共演示项目为只读保护，请先创建个人副本后再使用 AI 编辑",
          });
        }
      }
      return;
    }
    const assetMatch = pathname.match(/^\/api\/assets\/([^/]+)(\/.*)?$/);
    if (
      assetMatch &&
      assetMatch[1] !== "providers" &&
      assetMatch[1] !== "jobs" &&
      assetMatch[1] !== "generate-from-image"
    ) {
      const aid = decodeURIComponent(assetMatch[1]);
      if (store.hasAsset(aid)) {
        const owner = store.getOwner("asset", aid);
        if (owner !== ws && owner !== "public") {
          return reply.code(403).send({
            error: "WORKSPACE_FORBIDDEN",
            message: "该 3D 资产属于其他访客的独立工作空间，无法访问",
          });
        }
      }
    }
  });
  app.get(
    "/api/health",
    { schema: { description: "Service and database readiness" } },
    async () => ({
      ok: store.db.prepare("SELECT 1").get() !== undefined,
      service: "ActiScape",
      formatVersion: 1,
    }),
  );
  app.get("/api/openapi.json", async () => app.swagger());
  const sceneDrafts = new SceneDraftStore(store);
  const floorplans = new RoutedFloorplanStore(store, sceneDrafts);
  const candidates = candidateRoutes(app, store, notify, floorplans);
  floorplanRoutes(app, floorplans);
  sceneDraftRoutes(app, sceneDrafts);
  agentProxy(app, store);
  agentArtsProxy(app);
  safetyRoutes(app, store, notify);
  agentartsHubRoutes(app, store, assetProvider);
  void harnessRoutes(app, { store, agentBaseUrl: process.env.ACTISCAPE_AGENT_URL || "http://127.0.0.1:3132" });
  aiRenderRoutes(app, store, options.dataDir, (options as any).customAiRenderer);
  remyRoutes(app, store, requestWorkspace);
  app.get(
    "/api/catalog",
    {
      schema: {
        description:
          "Complete upstream catalogue, defaults and supported recipes",
      },
    },
    async () => ({
      groups: catalogGroups,
      items: catalog,
      freeShapes,
      freeMaterials,
      furnitureStyles,
      styleTypes,
      openingTypes,
      capabilities: [
        "dimensions",
        "transform",
        "color",
        "style",
        "cabinet",
        "kitchen",
        "free-form",
        "glb",
      ],
    }),
  );

  const withWorkspaceMeta = (proj: any, ws?: string) => {
    if (!ws) return proj;
    const ownerId = store.getOwner("project", proj.id);
    return { ...proj, ownerId, isPublic: ownerId === "public" };
  };
  app.get("/api/projects", async (req) => store.list(requestWorkspace(req)));
  app.post(
    "/api/projects",
    {
      schema: {
        description:
          "Create/import HouseSpec, legacy single-floor v2, or ActiScape v1. Missing model references return 422 with IDs.",
        body: {
          type: "object",
          properties: {
            document: { type: "object", additionalProperties: true },
            imageMap: {
              type: "object",
              additionalProperties: { type: "string" },
            },
            assetMap: {
              type: "object",
              additionalProperties: { type: "string" },
            },
          },
        },
      },
    },
    async (req, reply) => {
      const body = req.body as any;
      const created = store.create(
        body.document ?? blankPlan(),
        body.assetMap,
        body.imageMap,
      );
      const ws = requestWorkspace(req);
      if (ws) store.setOwner("project", created.id, ws);
      return reply.code(201).send(withWorkspaceMeta(store.get(created.id), ws));
    },
  );
  app.get("/api/projects/:id", async (req) =>
    withWorkspaceMeta(store.get((req.params as any).id), requestWorkspace(req)),
  );
  app.post("/api/projects/:id/fork", async (req, reply) => {
    const id = (req.params as any).id;
    const ws = requestWorkspace(req);
    const customName =
      typeof (req.body as any)?.name === "string" ? (req.body as any).name : undefined;
    return reply.code(201).send(withWorkspaceMeta(store.fork(id, ws, customName), ws));
  });
  app.get("/api/projects/:id/export", async (req, reply) => {
    const project = store.get((req.params as any).id);
    return reply
      .header(
        "content-disposition",
        'attachment; filename="actiscape-project.json"',
      )
      .send({
        ...project,
        assetManifest: project.assets.map((id) => store.asset(id)),
        ...(project.plan.source?.kind === "floorplan"
          ? {
              sourceImageManifest: [
                floorplans.image(project.plan.source.imageId),
              ],
            }
          : {}),
      });
  });
  app.get("/api/projects/:id/history", async (req) =>
    store.history((req.params as any).id),
  );
  app.get("/api/projects/:id/checks", async (req) => {
    const p = store.get((req.params as any).id);
    return { revision: p.revision, ...checkScene(p.plan) };
  });
  const bodySchema = {
    type: "object",
    required: ["operationId", "baseRevision"],
    properties: {
      operationId: { type: "string", minLength: 1, maxLength: 200 },
      baseRevision: { type: "integer", minimum: 0 },
      summary: { type: "string", maxLength: 200 },
      commands: {
        type: "array",
        items: { type: "object", additionalProperties: true },
      },
    },
    additionalProperties: false,
  } as const;
  for (const kind of ["commands", "undo", "redo"] as const)
    app.post(
      `/api/projects/:id/${kind}`,
      {
        schema: {
          description:
            kind === "commands"
              ? "Atomically apply structured commands. 409 on stale revision or operation ID reuse with different content. Identical retries return the original result."
              : "Persist history cursor and advance revision.",
          body: bodySchema,
        },
      },
      async (req) => {
        const id = (req.params as any).id,
          result = store.mutate(id, kind, req.body as Mutation);
        if (!result.replayed) notify(id, result.project.revision);
        return result;
      },
    );
  try {
    (app.server as any).keepAliveTimeout = 65000;
    (app.server as any).headersTimeout = 66000;
  } catch {}
  app.get("/api/projects/:id/events", async (req, reply) => {
    const id = (req.params as any).id,
      project = store.get(id);
    reply.hijack();
    const stream = reply.raw;
    stream.writeHead(200, {
      ...(reply.getHeaders() as any),
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    });
    stream.flushHeaders?.();
    stream.write(
      `:${" ".repeat(2048)}\nretry: 1500\nevent: revision\ndata: ${JSON.stringify({ revision: project.revision })}\n\n`,
    );
    const set = streams.get(id) || new Set();
    set.add(stream);
    streams.set(id, set);
    const heartbeat = setInterval(() => {
      if (!stream.writableEnded && !stream.destroyed) {
        stream.write(": heartbeat\n\n");
      }
    }, 5000);
    // Cleanly close chunked HTTP stream (emitting valid 0\r\n\r\n EOF) before reverse-proxy idle timeout kills socket mid-chunk
    const cleanRotate = setTimeout(() => {
      clearInterval(heartbeat);
      set.delete(stream);
      if (!set.size) streams.delete(id);
      if (!stream.writableEnded && !stream.destroyed) {
        try {
          stream.end();
        } catch {}
      }
    }, 55000);
    req.raw.on("close", () => {
      clearInterval(heartbeat);
      clearTimeout(cleanRotate);
      set.delete(stream);
      if (!set.size) streams.delete(id);
    });
  });
  app.get("/api/assets/providers", async () => assetProvider.providers());
  app.get("/api/assets/jobs", async () => ({ jobs: assetProvider.listJobs() }));
  app.get("/api/assets/jobs/:id", async (req) => {
    try {
      return await assetProvider.poll((req.params as any).id);
    } catch (error) {
      throw new SceneError(
        "ASSET_JOB_NOT_FOUND",
        error instanceof Error ? error.message : "资产任务不存在",
        404,
      );
    }
  });
  const generateFromImage = async (req: any, reply: any) => {
    let image: Buffer | undefined, filename: string | undefined;
    const referenceImages: ReferenceImageInput[] = [];
    const fields: Record<string, string> = {};
    for await (const part of req.parts()) {
      if (part.type === "file") {
        const buf = await part.toBuffer();
        if (
          part.fieldname === "reference_images" ||
          part.fieldname === "referenceImages"
        ) {
          if (buf.length > 10 * 1024 * 1024)
            throw new SceneError(
              "IMAGE_TOO_LARGE",
              "参考视角照片不能超过 10 MB",
              413,
            );
          if (buf.length)
            referenceImages.push({ image: buf, filename: part.filename });
        } else if (!image) {
          image = buf;
          filename = part.filename;
        } else {
          if (buf.length > 10 * 1024 * 1024)
            throw new SceneError(
              "IMAGE_TOO_LARGE",
              "参考视角照片不能超过 10 MB",
              413,
            );
          if (buf.length)
            referenceImages.push({ image: buf, filename: part.filename });
        }
      } else fields[part.fieldname] = String(part.value);
    }
    if (!image?.length)
      throw new SceneError("MISSING_IMAGE", "需要一张物品照片", 400);
    if (image.length > 10 * 1024 * 1024)
      throw new SceneError("IMAGE_TOO_LARGE", "物品照片不能超过 10 MB", 413);
    if (referenceImages.length > 5)
      throw new SceneError(
        "TOO_MANY_REFERENCES",
        "最多支持 5 张多视角参考照片",
        400,
      );
    let referenceViews: ReferenceViewLabel[] | undefined;
    const rawViews = fields.referenceViews || fields.reference_views;
    if (rawViews) {
      try {
        const parsed = JSON.parse(rawViews);
        if (
          !Array.isArray(parsed) ||
          parsed.length !== referenceImages.length ||
          parsed.some((v) => !VALID_REF_VIEWS.has(v)) ||
          new Set(parsed).size !== parsed.length
        ) {
          throw new Error("invalid reference_views");
        }
        referenceViews = parsed as ReferenceViewLabel[];
      } catch {
        throw new SceneError(
          "INVALID_REFERENCE_VIEWS",
          "reference_views 必须是与参考图一一对应的唯一视角数组（back/left/right/top/bottom）",
          400,
        );
      }
    }
    const target = fields.targetHeightMm || fields.target_height_mm;
    const targetHeightMm = target ? Number(target) : undefined;
    try {
      const result = await assetProvider.generate({
        image,
        filename,
        name: fields.name,
        category: fields.category,
        targetHeightMm:
          targetHeightMm && Number.isFinite(targetHeightMm)
            ? targetHeightMm
            : undefined,
        ...(referenceImages.length ? { referenceImages } : {}),
        ...(referenceViews ? { referenceViews } : {}),
      });
      return reply
        .code(result.job.status === "succeeded" ? 201 : 202)
        .send(result);
    } catch (error) {
      throw new SceneError(
        "ASSET_GENERATION_FAILED",
        error instanceof Error ? error.message : "资产生成失败",
        422,
      );
    }
  };
  app.post("/api/assets/generate-from-image", generateFromImage);
  app.post("/api/assets/jobs", generateFromImage);
  app.post("/api/assets/:assetId/calibrate", async (req) => {
    const body = req.body as any;
    if (!body || typeof body.targetHeightMm !== "number")
      throw new SceneError(
        "INVALID_CALIBRATION",
        "需要 targetHeightMm（毫米）",
        400,
      );
    try {
      return {
        asset: assetProvider.calibrate(
          (req.params as any).assetId,
          body.targetHeightMm,
        ),
      };
    } catch (error) {
      if (error instanceof SceneError) throw error;
      throw new SceneError(
        "ASSET_NOT_FOUND",
        error instanceof Error ? error.message : "资产不存在",
        404,
      );
    }
  });
  app.get("/api/assets", async (req) => store.assets(requestWorkspace(req)));
  app.post(
    "/api/assets",
    {
      schema: {
        description:
          "Upload one self-contained, static, uncompressed GLB (max 50 MB). Returns immutable identity, checksum and normalized dimensions.",
      },
    },
    async (req, reply) => {
      const file = await req.file();
      if (!file) throw new SceneError("MISSING_FILE", "需要 GLB 文件");
      const buffer = await file.toBuffer(),
        record = inspectGlb(buffer, file.filename),
        existed = store.hasAsset(record.id),
        savedAsset = store.saveAsset(record, buffer),
        ws = requestWorkspace(req);
      if (ws && !existed) store.setOwner("asset", savedAsset.id, ws);
      return reply.code(201).send(savedAsset);
    },
  );
  app.get("/api/assets/:id", async (req) =>
    store.asset((req.params as any).id),
  );
  app.get("/api/assets/:id/file", async (req, reply) => {
    const id = (req.params as any).id;
    const file = store.assetPath(id);
    return reply
      .type("model/gltf-binary")
      .header("cache-control", "public, max-age=31536000, immutable")
      .send(fs.createReadStream(file));
  });
  const fixtures = path.resolve("fixtures");
  app.get("/api/examples", async () => [
    { id: "living-dining", name: "客餐厅" },
    { id: "full-home-showcase", name: "全屋样板间" },
    { id: "modeling-gallery", name: "家具与建模展台" },
    { id: "glb-display", name: "贴图 GLB 展台" },
    { id: "elderly-care-hazard", name: "适老与鸿蒙看护隐患房" },
    { id: "seismic-bedroom-hazard", name: "7度地震震害推演房" },
  ]);
  app.get("/api/examples/:name", async (req) => {
    const name = (req.params as any).name;
    if (
      ![
        "living-dining",
        "full-home-showcase",
        "modeling-gallery",
        "glb-display",
        "elderly-care-hazard",
        "seismic-bedroom-hazard",
      ].includes(name)
    )
      throw new SceneError("NOT_FOUND", "样例不存在", 404);
    return JSON.parse(
      fs.readFileSync(path.join(fixtures, `${name}.plan.json`), "utf8"),
    );
  });
  app.get("/api/example-asset", async (_req, reply) =>
    reply
      .type("model/gltf-binary")
      .send(fs.createReadStream(path.join(fixtures, "textured-vase.glb"))),
  );
  registerAssetDemo(app);
  if (options.staticDir && fs.existsSync(options.staticDir))
    await app.register(fastifyStatic, {
      root: options.staticDir,
      cacheControl: false,
      setHeaders: (res, filePath) => {
        const norm = filePath.replace(/\\/g, "/");
        if (norm.endsWith(".html") || norm.endsWith(".json")) {
          res.header("Cache-Control", "no-cache, must-revalidate");
        } else if (norm.includes("/assets/")) {
          res.header("Cache-Control", "public, max-age=31536000, immutable");
        } else if (
          norm.includes("/hero-assets/") ||
          norm.includes("/textures/") ||
          /\.(glb|hdr|ktx2|jpg|jpeg|png|webp|woff2?)$/i.test(norm)
        ) {
          res.header(
            "Cache-Control",
            "public, max-age=86400, stale-while-revalidate=604800",
          );
        }
      },
    });
  app.addHook("onSend", async (request, reply, payload) => {
    const basePrefix = (request.raw as any).__actiscapeBasePrefix as
      | string
      | undefined;
    if (!basePrefix || payload == null) return payload;
    const ct = String(reply.getHeader("content-type") || "").toLowerCase();
    if (ct.includes("text/html")) {
      const html = await readPayloadUtf8(payload);
      if (html === null) return payload;
      reply.removeHeader("content-length");
      return rewriteHtmlForSubpath(html, basePrefix);
    }
    if (ct.includes("text/css")) {
      const css = await readPayloadUtf8(payload);
      if (css === null) return payload;
      reply.removeHeader("content-length");
      return rewriteCssForSubpath(css, basePrefix);
    }
    return payload;
  });
  app.addHook("preClose", async () => {
    for (const set of streams.values()) for (const stream of set) stream.end();
  });
  app.addHook("onClose", async () => store.close());
  return { app, store, candidates, floorplans, sceneDrafts, assetProvider };
}
