import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import {
  agentArtsConfigured,
  cloudTask,
  forwardAgentArts,
} from "./agentarts-proxy.js";
import { CloudTaskStore } from "./cloud-task-store.js";
import { checkScene } from "../../../packages/scene-core/src/index.js";
import type { ProjectStore } from "./store.js";

/**
 * Unified Agent Backend Façade.
 * Eliminates cloud/local split-brain by persisting cloud task records locally
 * and routing task polling, SSE events, resume, and cancel to the matching
 * AgentArts session when a task originated in the cloud.
 */
export function agentProxy(app: FastifyInstance, store?: ProjectStore) {
  const pending = new Set<AbortController>();
  const cloudTasks = store ? new CloudTaskStore(store) : undefined;
  let cloudDegradedUntil = 0;

  app.route({
    method: ["GET", "POST"],
    url: "/api/agent/*",
    schema: {
      description:
        "Conversation/task API proxy to local LangGraph or Huawei Cloud AgentArts",
    },
    handler: async (req, reply) => {
      const pathname = new URL(req.url, "http://service").pathname;
      const body = (req.body || {}) as Record<string, any>;

      // 1. Cloud Task Creation: POST /api/agent/conversations/:cid/tasks
      const convTaskMatch = pathname.match(
        /^\/api\/agent\/conversations\/([^/]+)\/tasks$/,
      );
      const localOnlyModes = new Set(["reconstruct_floorplan", "asset_import", "repair_layout"]);
      const preferLocal =
        Boolean(body.preferLocal) || localOnlyModes.has(String(body.mode || ""));
      delete body.preferLocal;
      const isRetryableCloudFailure = (rec: any): boolean => {
        if (!rec || rec.status !== "failed") return false;
        const errBlob = `${rec.error?.code || ""} ${rec.error?.message || ""} ${typeof rec.error === "string" ? rec.error : ""}`;
        return /SKILL_SELECTION_INVALID|没有主\s*Skill|AGENTARTS_INVALID_RESPONSE|AGENTARTS_UNAVAILABLE|TASK_NOT_FOUND|HTTP\s*50[234]/i.test(
          errBlob,
        );
      };

      if (
        req.method === "POST" &&
        convTaskMatch &&
        agentArtsConfigured() &&
        body.projectId &&
        !preferLocal &&
        Date.now() >= cloudDegradedUntil
      ) {
        const conversationId = convTaskMatch[1];
        try {
          const upstream = await forwardAgentArts(
            body,
            undefined,
            conversationId,
            "run_task",
          );
          const record = cloudTask(upstream, body, conversationId);
          const isMcpCheckFailure =
            record.status === "failed" &&
            (record.mode === "check" || record.result?.kind === "scene_check") &&
            /missing_credentials|MCP\s*网关检查失败|transport_error|http_40[13]|http_50[234]/i.test(
              `${record.error?.code || ""} ${record.error?.message || ""} ${typeof record.error === "string" ? record.error : ""}`,
            );
          if (isMcpCheckFailure && store) {
            const startedAt = Date.now();
            try {
              const project = store.get(String(body.projectId));
              const checked = checkScene(project.plan);
              const issues = Array.isArray(checked?.issues) ? checked.issues : [];
              const codes = issues
                .map((it: any) => String(it?.code || "").trim())
                .filter(Boolean);
              const detail = codes.length ? codes.join("、") : "未发现冲突";
              const issueNotes = issues
                .slice(0, 5)
                .map((it: any) => String(it?.message || "").trim())
                .filter(Boolean);
              const baseSummary = `只读检查完成（云端 MCP 凭据待配置，已由本地检查引擎兜底）：场景版本 revision=${project.revision}，检出 ${issues.length} 项冲突（${detail}）`;
              const summary = issueNotes.length
                ? `${baseSummary}。明细：${issueNotes.join("；")}`
                : baseSummary;
              const now = new Date().toISOString();
              const fallbackRecord = {
                ...record,
                status: "completed",
                mode: "check",
                cloud: false,
                error: null,
                updatedAt: now,
                result: {
                  ...(record.result && typeof record.result === "object" ? record.result : {}),
                  kind: "scene_check",
                  projectId: String(body.projectId),
                  requestId: record.requestId,
                  revision: project.revision,
                  issues,
                  codes,
                  fallback: "local_checks",
                  cloudError:
                    typeof record.error === "string"
                      ? record.error
                      : record.error?.message || "missing_credentials",
                  message: summary,
                  latencyMs: Date.now() - startedAt,
                },
              };
              console.warn(
                `[agent-proxy] Cloud MCP check failed (${fallbackRecord.result.cloudError}); served local checkScene fallback without tripping global circuit breaker`,
              );
              cloudTasks?.save(fallbackRecord as any);
              return reply.code(201).send(fallbackRecord);
            } catch (fallbackErr: any) {
              console.warn(
                `[agent-proxy] Local checkScene fallback failed: ${fallbackErr?.message || fallbackErr}`,
              );
            }
          }
          if (!isRetryableCloudFailure(record)) {
            cloudTasks?.save(record);
            return reply.code(201).send(record);
          }
          cloudDegradedUntil = Date.now() + 10 * 60_000;
          console.warn(
            `[agent-proxy] Cloud AgentArts returned retryable failure (${record.error?.code || record.error?.message}); circuit-breaker 10m -> falling back to local agent`,
          );
        } catch (error: any) {
          cloudDegradedUntil = Date.now() + 2 * 60_000;
          console.warn(
            `[agent-proxy] Cloud AgentArts error (${error?.message || error}); circuit-breaker 2m -> falling back to local agent`,
          );
        }
      }

      // 2. Cloud Task Lifecycle Routes: GET /tasks/:id, /events, POST /resume, POST /cancel
      const taskRouteMatch = pathname.match(
        /^\/api\/agent\/tasks\/([^/]+)(?:\/(events|resume|cancel))?$/,
      );
      if (taskRouteMatch && cloudTasks) {
        const [, taskId, subAction] = taskRouteMatch;
        const existing = cloudTasks.get(taskId);
        if (existing) {
          if (req.method === "GET" && !subAction) {
            return reply.code(200).send(existing);
          }
          if (req.method === "GET" && subAction === "events") {
            reply.hijack();
            reply.raw.writeHead(200, {
              "content-type": "text/event-stream",
              "cache-control": "no-cache",
              "x-accel-buffering": "no",
            });
            reply.raw.write(
              `event: task\ndata: ${JSON.stringify(existing)}\n\n`,
            );
            reply.raw.end();
            return;
          }
          if (req.method === "POST" && subAction === "cancel") {
            try {
              if (agentArtsConfigured()) {
                await forwardAgentArts(
                  { taskId: existing.id, projectId: existing.projectId },
                  undefined,
                  existing.sessionId,
                  "cancel_task",
                );
              }
            } catch {
              // Even if stateless cloud runtime already exited, release local waiting state
            }
            const cancelled = {
              ...existing,
              status: "cancelled",
              updatedAt: new Date().toISOString(),
            };
            cloudTasks.save(cancelled);
            return reply.code(200).send(cancelled);
          }
          if (req.method === "POST" && subAction === "resume" && agentArtsConfigured()) {
            let cloudResumeErr = "";
            try {
              const upstream = await forwardAgentArts(
                {
                  taskId: existing.id,
                  projectId: existing.projectId,
                  input: body.input || "",
                  requestId: body.requestId,
                  selectedIds: body.selectedIds || existing.selectedIds,
                },
                undefined,
                existing.sessionId,
                "resume_task",
              );
              const updated = cloudTask(
                upstream,
                body,
                existing.conversationId,
                existing,
              );
              if (!isRetryableCloudFailure(updated)) {
                cloudTasks.save(updated);
                return reply.code(200).send(updated);
              }
              cloudResumeErr = String(updated.error?.code || updated.error?.message || "retryable_cloud_failure");
            } catch (error: any) {
              cloudResumeErr = String(error?.message || error);
            }
            console.warn(
              `[agent-proxy] Cloud AgentArts resume failed (${cloudResumeErr}); falling back to local agent`,
            );
            try {
              const localBase = process.env.ACTISCAPE_AGENT_URL || "http://127.0.0.1:3132";
              const wsHeader = req.headers["x-actiscape-workspace"];
              const combinedInput = existing.input
                ? `${existing.input}\n用户补充确认：${body.input || ""}`
                : String(body.input || "");
              const localResp = await fetch(
                new URL(`/conversations/${encodeURIComponent(existing.conversationId)}/tasks`, localBase),
                {
                  method: "POST",
                  headers: {
                    "content-type": "application/json",
                    ...(typeof wsHeader === "string" && wsHeader.trim()
                      ? { "x-actiscape-workspace": wsHeader.trim() }
                      : {}),
                  },
                  body: JSON.stringify({
                    input: combinedInput,
                    selectedIds: body.selectedIds || existing.selectedIds || [],
                    mode: existing.mode || "edit",
                    requestId: body.requestId || randomUUID(),
                  }),
                },
              );
              const localRaw = await localResp.text();
              return reply
                .code(localResp.status)
                .type(localResp.headers.get("content-type") || "application/json")
                .send(localRaw);
            } catch (localErr: any) {
              return reply.code(503).send({
                error: "AGENT_UNAVAILABLE",
                message: localErr?.message || "本地与云端 Agent 均不可用，请稍后重试",
              });
            }
          }
        }
      }

      // 3. Forward to Local Agent Service (127.0.0.1:3132), merging cloud task history on GET conversation
      const convGetMatch =
        req.method === "GET"
          ? pathname.match(/^\/api\/agent\/conversations\/([^/]+)$/)
          : null;
      const convTasksListMatch =
        req.method === "GET"
          ? pathname.match(/^\/api\/agent\/conversations\/([^/]+)\/tasks$/)
          : null;

      const localBody = { ...body };
      if (
        convTaskMatch ||
        /^\/api\/agent\/tasks\/[^/]+\/resume$/.test(pathname)
      ) {
        delete localBody.projectId;
        if (!localBody.requestId) localBody.requestId = randomUUID();
      }

      const abort = new AbortController();
      pending.add(abort);
      const target = new URL(
        req.url.slice("/api/agent".length),
        process.env.ACTISCAPE_AGENT_URL || "http://127.0.0.1:3132",
      );
      const onClose = () => {
        if (!reply.raw.writableEnded) abort.abort();
      };
      reply.raw.on("close", onClose);
      try {
        const wsHeader = req.headers["x-actiscape-workspace"];
        const upstreamHeaders: Record<string, string> = {
          "content-type": "application/json",
          ...(typeof wsHeader === "string" && wsHeader.trim()
            ? { "x-actiscape-workspace": wsHeader.trim() }
            : {}),
        };
        const upstream = await fetch(target, {
          method: req.method,
          headers: upstreamHeaders,
          ...(req.method === "POST"
            ? { body: JSON.stringify(localBody) }
            : {}),
          signal: abort.signal,
        });
        if (
          upstream.headers.get("content-type")?.includes("text/event-stream")
        ) {
          reply.hijack();
          reply.raw.writeHead(upstream.status, {
            "content-type": "text/event-stream",
            "cache-control": "no-cache",
            "x-accel-buffering": "no",
          });
          if (upstream.body) {
            const reader = upstream.body.getReader();
            try {
              for (;;) {
                const { done, value } = await reader.read();
                if (done) break;
                reply.raw.write(value);
              }
            } finally {
              reader.releaseLock();
            }
          }
          reply.raw.end();
        } else {
          const rawText = await upstream.text();
          if (upstream.ok && cloudTasks && (convGetMatch || convTasksListMatch)) {
            const cid = (convGetMatch || convTasksListMatch)![1];
            const extra = cloudTasks.listByConversation(cid);
            if (extra.length) {
              try {
                const parsed = JSON.parse(rawText);
                if (Array.isArray(parsed)) {
                  const ids = new Set(parsed.map((t: any) => t.id));
                  const merged = [
                    ...parsed,
                    ...extra.filter((t) => !ids.has(t.id)),
                  ].sort((a, b) =>
                    String(a.createdAt || "").localeCompare(
                      String(b.createdAt || ""),
                    ),
                  );
                  return reply.code(upstream.status).send(merged);
                }
                if (parsed && Array.isArray(parsed.tasks)) {
                  const ids = new Set(parsed.tasks.map((t: any) => t.id));
                  parsed.tasks = [
                    ...parsed.tasks,
                    ...extra.filter((t) => !ids.has(t.id)),
                  ].sort((a, b) =>
                    String(a.createdAt || "").localeCompare(
                      String(b.createdAt || ""),
                    ),
                  );
                  return reply.code(upstream.status).send(parsed);
                }
              } catch {}
            }
          }
          return reply
            .code(upstream.status)
            .type(upstream.headers.get("content-type") || "application/json")
            .send(rawText);
        }
      } catch {
        if (!reply.raw.headersSent)
          return reply.code(503).send({
            error: "AGENT_UNAVAILABLE",
            message: "Agent 服务尚未启动或连接已中断；手工编辑仍可使用",
          });
        reply.raw.end();
      } finally {
        pending.delete(abort);
        reply.raw.off("close", onClose);
      }
    },
  });

  app.addHook("preClose", async () => {
    for (const abort of pending) abort.abort();
  });
}
