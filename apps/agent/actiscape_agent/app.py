import asyncio
import contextlib
import json
from contextlib import asynccontextmanager
from importlib.metadata import version
from pathlib import Path

import httpx
from fastapi import FastAPI, Header, Query, Request
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field

from .capability_registry import capability_document
from .client import SceneFailure
from .config import model_api_key, model_settings, state_directory
from .floorplan_vision import get_provider_registry
from .manager import TaskManager
from .schemas import ResumeInput, TaskInput
from .skill_registry import get_registry
from .store import TERMINAL, TaskError
from .versions import runtime_versions
from .vision_client import vision_service_status


class FloorplanConfirmInput(BaseModel):
    requestId: str = Field(min_length=1, max_length=200)
    draftId: str = Field(min_length=1, max_length=200)
    draftRevision: int = Field(ge=0)
    draftHash: str = Field(pattern=r"^[a-f0-9]{64}$")


class ConversationInput(BaseModel):
    projectId: str = Field(min_length=1, max_length=200)


def create_app(directory: Path | None = None, manager_factory=TaskManager):
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        manager = manager_factory(directory or state_directory())
        app.state.manager = manager
        await manager.start()
        try:
            yield
        finally:
            await manager.close()

    app = FastAPI(title="ActiScape local-edit agents", version="0.3.0", lifespan=lifespan)

    @app.exception_handler(TaskError)
    async def task_error(_request: Request, error: TaskError):
        return JSONResponse(
            status_code=error.status,
            content={
                "error": error.code,
                "message": str(error),
                **({"details": error.details} if error.details else {}),
            },
        )

    @app.exception_handler(SceneFailure)
    async def scene_failure(_request: Request, error: SceneFailure):
        return JSONResponse(status_code=error.status, content=error.data)

    def manager():
        return app.state.manager

    @app.get("/skills")
    async def skills(
        mode: str | None = None,
        roomKind: str | None = None,
        area: float | None = Query(default=None, ge=0),
        kind: str | None = None,
        status: str | None = None,
        activation: str | None = Query(default="active"),
    ):
        registry = get_registry()
        items = []
        for snapshot in registry.all():
            applies = snapshot["appliesTo"]
            if mode and mode not in applies["modes"]:
                continue
            if (
                roomKind
                and "any" not in applies["roomKinds"]
                and roomKind not in applies["roomKinds"]
            ):
                continue
            if area is not None and not (applies["areaM2"][0] <= area <= applies["areaM2"][1]):
                continue
            if kind and snapshot["kind"] != kind:
                continue
            if status and snapshot["status"] != status:
                continue
            if activation and activation != "all" and snapshot["activation"] != activation:
                continue
            items.append(registry.public_record(snapshot))
        return {
            "pool": registry.pool_summary(),
            "items": items,
        }

    @app.get("/vision/providers")
    async def vision_providers(status: str = "all"):
        return {
            "schemaVersion": "actiscape.vision-provider-list.v1",
            "items": get_provider_registry().public_records(status=status),
        }

    @app.get("/capabilities")
    async def capabilities():
        return capability_document()

    @app.get("/skills/{skill_id}")
    async def skill(skill_id: str):
        return get_registry().public_record(get_registry().load(skill_id))

    @app.get("/health")
    async def health():
        vision = await vision_service_status()
        return {
            "ok": True,
            "service": "ActiScape agents",
            "modelConfigured": bool(model_api_key()),
            "visionConfigured": vision["configured"],
            "visionAvailable": vision["available"],
            "visionModel": vision["model"],
            "visionBaseUrl": vision["baseUrl"],
            "model": model_settings()["model"],
            "langgraph": version("langgraph"),
            "langchain": version("langchain"),
            "skillPool": get_registry().pool_summary(),
            "versions": runtime_versions(),
        }

    @app.get("/conversations")
    async def conversations(projectId: str):
        return manager().store.conversations(projectId)

    @app.post("/conversations", status_code=201)
    async def create_conversation(body: ConversationInput):
        from .client import SceneFailure

        try:
            await manager().client.request(f"/projects/{body.projectId}")
        except SceneFailure as e:
            raise TaskError(e.code, str(e), e.status) from None
        return manager().store.create_conversation(body.projectId)

    @app.get("/conversations/{id}")
    async def conversation(id: str):
        return manager().store.conversation(id)

    @app.get("/conversations/{id}/tasks")
    async def conversation_tasks(id: str):
        return manager().store.tasks(id)

    @app.post("/conversations/{id}/tasks", status_code=202)
    async def create_task(
        id: str,
        body: TaskInput,
        x_actiscape_workspace: str | None = Header(default=None, alias="x-actiscape-workspace"),
    ):
        payload = body.model_dump()
        if x_actiscape_workspace and x_actiscape_workspace.strip():
            payload["workspaceId"] = x_actiscape_workspace.strip()
        task = manager().store.create_task(id, payload)
        manager().enqueue(task["id"])
        return task

    async def reconcile(id: str):
        from .client import SceneFailure

        with contextlib.suppress(SceneFailure, TaskError, httpx.HTTPError):
            await manager().reconcile_floorplan_confirmation(id)

    @app.get("/tasks/{id}")
    async def task(id: str):
        await reconcile(id)
        return manager().store.task(id)

    @app.get("/tasks/{id}/trace")
    async def trace(id: str, after: int = 0):
        return manager().store.events(id, max(0, after))

    @app.post("/tasks/{id}/confirm-floorplan", status_code=202)
    async def confirm_floorplan(id: str, body: FloorplanConfirmInput):
        return await manager().confirm_floorplan(id, body.model_dump())

    @app.post("/tasks/{id}/preview-hybrid-floorplan")
    async def preview_hybrid_floorplan(id: str, body: dict):
        return await manager().preview_hybrid_floorplan(id, body)

    @app.post("/tasks/{id}/confirm-hybrid-floorplan", status_code=202)
    async def confirm_hybrid_floorplan(id: str, body: dict):
        return await manager().confirm_hybrid_floorplan(id, body)

    @app.post("/tasks/{id}/confirm-commit")
    async def confirm_commit(id: str, body: dict):
        return await manager().confirm_commit(id, body)

    @app.post("/tasks/{id}/recheck-floorplan")
    async def recheck_floorplan(id: str, body: FloorplanConfirmInput):
        return await manager().recheck_floorplan(id, body.model_dump())

    @app.post("/tasks/{id}/resume", status_code=202)
    async def resume(id: str, body: ResumeInput):
        return await manager().resume(id, body.model_dump())

    @app.post("/tasks/{id}/cancel")
    async def cancel(id: str):
        mgr = manager()
        if hasattr(mgr, "cancel"):
            return await mgr.cancel(id)
        return mgr.store.cancel(id)

    @app.get("/memory")
    async def get_memory(
        scopeKey: str | None = None,
        x_actiscape_workspace: str | None = Header(default=None, alias="x-actiscape-workspace"),
    ):
        from .memory_profile import get_household_memory

        resolved_scope = (
            scopeKey.strip()
            if isinstance(scopeKey, str) and scopeKey.strip() and scopeKey.strip() != "default"
            else (
                x_actiscape_workspace.strip()
                if x_actiscape_workspace and x_actiscape_workspace.strip()
                else (scopeKey or "default")
            )
        )
        return get_household_memory(resolved_scope)

    @app.post("/memory")
    async def post_memory(
        body: dict,
        x_actiscape_workspace: str | None = Header(default=None, alias="x-actiscape-workspace"),
    ):
        from .memory_profile import upsert_household_memory

        raw_scope = str(body.get("scopeKey") or "").strip()
        scope_key = (
            raw_scope
            if raw_scope and raw_scope != "default"
            else (
                x_actiscape_workspace.strip()
                if x_actiscape_workspace and x_actiscape_workspace.strip()
                else (raw_scope or "default")
            )
        )
        patch = body.get("patch") if isinstance(body.get("patch"), dict) else None
        text_note = str(body.get("note") or "") if body.get("note") else None
        return await upsert_household_memory(scope_key, patch=patch, text_note=text_note)

    @app.post("/memory/delete")
    async def delete_memory(
        body: dict,
        x_actiscape_workspace: str | None = Header(default=None, alias="x-actiscape-workspace"),
    ):
        from .memory_profile import delete_household_memory_key

        raw_scope = str(body.get("scopeKey") or "").strip()
        scope_key = (
            raw_scope
            if raw_scope and raw_scope != "default"
            else (
                x_actiscape_workspace.strip()
                if x_actiscape_workspace and x_actiscape_workspace.strip()
                else (raw_scope or "default")
            )
        )
        key = str(body.get("key") or "")
        return await delete_household_memory_key(scope_key, key)

    @app.get("/memory/persona")
    async def get_persona(
        scopeKey: str | None = None,
        x_actiscape_workspace: str | None = Header(default=None, alias="x-actiscape-workspace"),
    ):
        from .profile_evolution import get_active_persona_state

        resolved_scope = (
            scopeKey.strip()
            if isinstance(scopeKey, str) and scopeKey.strip() and scopeKey.strip() != "default"
            else (
                x_actiscape_workspace.strip()
                if x_actiscape_workspace and x_actiscape_workspace.strip()
                else (scopeKey or "default")
            )
        )
        return get_active_persona_state(resolved_scope)

    @app.post("/memory/persona")
    async def post_persona(
        body: dict,
        x_actiscape_workspace: str | None = Header(default=None, alias="x-actiscape-workspace"),
    ):
        from .profile_evolution import record_persona_habit, set_active_persona

        raw_scope = str(body.get("scopeKey") or "").strip()
        scope_key = (
            raw_scope
            if raw_scope and raw_scope != "default"
            else (
                x_actiscape_workspace.strip()
                if x_actiscape_workspace and x_actiscape_workspace.strip()
                else (raw_scope or "default")
            )
        )
        if body.get("habitTitle"):
            return record_persona_habit(
                scope_key,
                title=str(body.get("habitTitle") or ""),
                summary=str(body.get("habitSummary") or ""),
                persona_id=str(body.get("personaId") or "") or None,
                spatial_prior=body.get("spatialPrior") if isinstance(body.get("spatialPrior"), dict) else None,
            )
        persona_id = str(body.get("personaId") or "family_three_gen").strip()
        try:
            return set_active_persona(scope_key, persona_id)
        except ValueError as err:
            raise TaskError("INVALID_PERSONA", str(err), 400) from None

    @app.post("/procurement-quote")
    async def procurement_quote(body: dict):
        import time as _time
        from .procurement_client import generate_procurement_quote
        from .rag_standards import retrieve_standard_citations

        t0 = _time.perf_counter()
        project_id = str(body.get("projectId") or "unknown")
        plan = body.get("plan") if isinstance(body.get("plan"), dict) else {}
        issue_codes = [
            str(c) for c in (body.get("issueCodes") or []) if isinstance(c, str) and c.strip()
        ]
        try:
            budget = max(500, min(100000, int(body.get("budgetLimitCny") or 5000)))
        except (TypeError, ValueError):
            budget = 5000
        quote, citations = await asyncio.gather(
            generate_procurement_quote(
                project_id,
                plan,
                issue_codes=issue_codes or None,
                budget_limit_cny=budget,
            ),
            retrieve_standard_citations(
                issue_codes
                or [
                    "WHEELCHAIR_TURNING_BLOCKED",
                    "SEISMIC_TOPPLE_BED_HAZARD",
                    "SENSOR_BLIND_SPOT",
                ]
            ),
        )
        return {
            "quote": quote,
            "citations": citations,
            "elapsedMs": round((_time.perf_counter() - t0) * 1000),
        }

    @app.get("/tasks/{id}/events")
    async def events(
        id: str, request: Request, after: int = 0, last_event_id: str | None = Header(default=None)
    ):
        manager().store.task(id)
        try:
            cursor = max(0, after, int(last_event_id or "0"))
        except ValueError:
            raise TaskError("INVALID_CURSOR", "事件游标无效") from None

        async def stream():
            nonlocal cursor
            while not await request.is_disconnected():
                await reconcile(id)
                for event in manager().store.events(id, cursor):
                    cursor = event["seq"]
                    yield f"id: {cursor}\nevent: progress\ndata: {json.dumps(event, ensure_ascii=False)}\n\n"
                task = manager().store.task(id)
                yield f"event: snapshot\ndata: {json.dumps(task, ensure_ascii=False)}\n\n"
                if task["status"] in TERMINAL:
                    break
                await asyncio.sleep(1)

        return StreamingResponse(
            stream(),
            media_type="text/event-stream",
            headers={"cache-control": "no-cache", "x-accel-buffering": "no"},
        )



    @app.get("/harness/ledger")
    async def get_harness_ledger():
        from .experience_harness import summarize_ledger
        return summarize_ledger()


    @app.post("/harness/ab-benchmark")
    async def post_harness_ab_benchmark(payload: dict | None = None):
        from .experience_harness import run_ab_evolution_benchmark
        cid = (payload or {}).get("caseId") or "elderly_wardrobe_door"
        return run_ab_evolution_benchmark(str(cid))

    return app


app = create_app()
