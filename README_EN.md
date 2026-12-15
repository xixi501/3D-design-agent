<div align="center">

<img src="docs/assets/readme/hero_banner.png" alt="ActiScape — Open-Source Project by Team BnuAgent, School of Artificial Intelligence, Beijing Normal University" width="100%" />

# ActiScape (演境)

### Multi-Agent 3D Spatial Design Workbench & Continuous Spatiotemporal Digital Twin

**School of Artificial Intelligence, Beijing Normal University | Team BnuAgent**  
*Official Entry for the 11th Huawei ICT Competition China Innovation Track (Huawei Cloud AgentArts)*

[![简体中文](https://img.shields.io/badge/文档-简体中文-0F766E?style=flat-square)](README.md)
[![English](https://img.shields.io/badge/Docs-English-1E3A8A?style=flat-square)](README_EN.md)
[![Institution](https://img.shields.io/badge/Institution-BNU_School_of_AI-122B4E?style=flat-square)](https://ai.bnu.edu.cn/)
[![Team](https://img.shields.io/badge/Team-BnuAgent-B46218?style=flat-square)](#team--attribution)
[![Huawei Cloud AgentArts](https://img.shields.io/badge/Huawei_Cloud-AgentArts_ARM64_v9-BE122C?style=flat-square)](#huawei-cloud-agentarts--harmonyos-ecosystem)
[![MCP & A2A](https://img.shields.io/badge/Protocol-MCP_2025--03--26_%2B_Studio_A2A-0D9488?style=flat-square)](deploy/agentarts-minimal/README.md)
[![Pangu RAG](https://img.shields.io/badge/RAG-Pangu_Vector_KB_(41_Slices)-C2410C?style=flat-square)](deliverables/member3/README.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-2563EB?style=flat-square)](LICENSE)

[Live Demos](#live-demos) | [Key Innovations](#key-innovations) | [System Architecture](#system-architecture) | [3D-to-Photorealistic Showcase](#3d-to-photorealistic-showcase) | [Huawei Cloud AgentArts](#huawei-cloud-agentarts--harmonyos-ecosystem) | [Benchmarks](#benchmarks--ablation) | [Quick Start](#quick-start) | [Team & Citation](#team--attribution)

</div>

---

## Overview

**ActiScape (演境)** is an open-source multi-agent 3D spatial design and continuous spatiotemporal digital-twin platform developed by **Team BnuAgent at the School of Artificial Intelligence, Beijing Normal University**. Built for China's *"Good Housing" (好房子 — Safe, Comfortable, Green, Smart)* initiative and the **Huawei HarmonyOS Smart Home** ecosystem, ActiScape unifies **four-source 3D spatial reconstruction** (natural language, 2D floorplans, HarmonyOS Remy 3DGS point clouds, and multi-view object photos), **zero-drift local editing (`EditScope`)**, **4D continuous spatiotemporal simulation via Executable Activity Units (`XAU`)**, and **lossless engineering delivery**.

Unlike 2D text-to-image generators or single-pass LLM layout scripts that inspect layouts only as static single-frame bounding boxes, ActiScape evaluates spatial validity across **continuous time and human motion**: before renovation begins, a virtual avatar "lives through" a full daily schedule tailored to the occupant persona while verifying door/cabinet swing envelopes, Magnitude-7 seismic tall-cabinet toppling dynamics, and 60GHz millimeter-wave radar occlusion & 2700K circadian nightlight coupling.

---

## Live Demos

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/readme/demo_build_and_edit.gif" alt="Multimodal Build, 2D/3D Sync, and EditScope Zero-Drift Local Editing" width="100%" />
      <br />
      <b>Multimodal 3D Build + 2D/3D Sync + EditScope Local Edit</b>
      <br />
      <sub>One-prompt multi-room 3D generation & frustum-aligned photorealistic rendering; real-time 2D/3D drag sync; natural-language single-item editing with zero drift across 65 surrounding objects.</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/readme/demo_spatiotemporal_twin.gif" alt="XAU Daily Living Walkthrough, Seismic Simulation, and HarmonyOS Radar Digital Twin" width="100%" />
      <br />
      <b>XAU Spatiotemporal Walkthrough + Seismic + 60GHz Radar Twin</b>
      <br />
      <sub>Virtual avatar executes a daily living script via distance-field A*; unanchored toppling vs wall-anchored stability; HarmonyOS S2 60GHz radar & 2700K nightlight digital twin.</sub>
    </td>
  </tr>
</table>

---

## Key Innovations

| Dimension | Traditional 3D CAD Tools | Single-Pass LLM / Static AI | **ActiScape (BNU School of AI / Team BnuAgent)** |
| :--- | :--- | :--- | :--- |
| **3D Input Modalities** | Hours of manual CAD drafting | Text-only or non-editable flat renders | **Text + 2D Floorplans + HarmonyOS Remy 3DGS + Object Photos** compiled into `0.01 mm` parametric 3D scenes |
| **Local Edit Stability** | Manual item-by-item adjustment | No scope isolation; single-item edits scramble entire rooms | **`EditScope` Whitelist + SHA-256 Protected Digest**: `~0.35 s` deterministic fast-path, **94.0% zero drift** |
| **Spatial Verification** | Visual inspection of static 2D gaps | Static single-frame bounding-box overlap check only | **`AU → XAU` 4D Spatiotemporal Verification**: door/drawer sweep + avatar `A*` living script + 7-degree seismic + 60GHz radar occlusion |
| **Cross-Home Evolution** | Purely manual designer memory | Stateless or prompt-stuffed interference | **Dual-Layer Harness**: distills `Persona × Room Archetype` priors, gated by historical geometric regression into Skill patches |
| **Huawei Ecosystem** | Disconnected from cloud agents & sensors | Blind to real sensor FOV and building codes | **Huawei Cloud AgentArts (ARM64 v9) + Pangu Vector RAG + Remy 3DGS + S2 Radar Twin + MatePad** |
| **Engineering Delivery** | Renderings detached from CAD & BOM | Cannot export precision drawings or physics XML | Lossless export to **6-chapter PDF Proposal, AutoCAD `.dxf`, glTF 2.0 `.glb`, and `MuJoCo (.xml)`** |

---

## System Architecture

### 1. Full-Stack Topology & Dual-Layer Evolution Harness

<div align="center">
  <img src="docs/assets/readme/architecture_fullstack.png" alt="ActiScape Full-Stack Architecture and Dual-Layer Harness" width="100%" />
</div>

- **Inner Harness (Single-Session Deterministic Geometric & Spatiotemporal Gate)**: Powered by the authoritative Node/Fastify scene service (`apps/service`) and shared pure-TypeScript kernel (`packages/scene-core`). Every AI mutation is sandboxed by a frozen `EditScope` (target ID whitelist, allowed property mask, room polygon boundary, and optimistic revision + SHA-256 digest), verified against `SAT-OBB` collision, tabletop support DAGs, door/cabinet kinematic envelopes, and `XAU` trajectory checks, with bounded priority-ordered repair (`unblock doors → resolve collisions → clear windows/corridors`, up to 3 rounds).
- **Outer Harness (Cross-Floorplan Spatial Experience Evolution)**: Rather than unstable online weight fine-tuning, the Outer Harness distills recurring spatial preferences (corridor clearance, doorway buffer, tall-cabinet wall anchoring) from user manual 2D/3D adjustments and repair trajectories along **`Occupant Persona × Room Archetype`**. Candidate priors must pass historical floorplan geometric regression with zero new collisions before promotion as structured `Skill` patches — strictly enforcing the safety invariant that **the Outer Harness never relaxes Inner Harness geometric baselines**.

---

### 2. Six-Agent Least-Privilege Pipeline, 42 Domain Skills & `AU → XAU` Simulation

<div align="center">
  <img src="docs/assets/readme/architecture_agents_xau.png" alt="Six-Agent Pipeline, 42 Domain Skills, and AU-to-XAU Spatiotemporal Verification" width="100%" />
</div>

Orchestrated with `LangGraph`, ActiScape decomposes spatial reasoning into a **`~0.35 s` deterministic fast-path** plus **six least-privilege specialized agents** following the verified pipeline: *Room Shell & Facility Checklist → Scale-Aware 3D Asset Retrieval → Frozen `EditScope` Compilation → Millimeter AU Layout & XAU Time-Script Solving → Read-Only Spatiotemporal Audit & Dual-Target Repair Routing*.

---

## 3D-to-Photorealistic Showcase

Using camera-frustum visibility culling and structure-locked rendering, ActiScape produces photorealistic architectural imagery strictly aligned with its `0.01 mm` interactive 3D geometry across diverse residential, wellness, and smart-office spaces:

<div align="center">
  <img src="docs/assets/readme/showcase_6scenes.jpg" alt="Six Representative 3D-to-Photorealistic Aligned Spaces" width="100%" />
</div>

---

## Huawei Cloud AgentArts & HarmonyOS Ecosystem

ActiScape is deployed live on **Huawei Cloud AgentArts (`cn-southwest-2`)** across four production cloud components:

<div align="center">
  <img src="docs/assets/readme/agentarts_cloud_proof.jpg" alt="Huawei Cloud AgentArts Live Production Components (Sanitized)" width="100%" />
</div>

1. **AgentArts ARM64 Runtime (`actiscape-apikey`, `Latest → v9`)**: Dedicated SWR ARM64 container (`v0.10.1-ict`) hosting the 6-Agent LangGraph workflow and 42 domain Skills (**5.91M Tokens** processed over 30 days at **99.07%** success rate).
2. **AgentArts MCP Gateway (`actiscape-tools`, `MCP 2025-03-26`)**: Authenticated via Huawei Cloud **IAM `V11-HMAC-SHA256`** signing and SSE JSON-RPC streaming, exposing 8 deterministic 3D inspection and asset-reconstruction tools.
3. **Pangu National-Standard Vector Knowledge Base (`actiscape-safety-standards`)**: 41 structured regulatory slices (GB 50763 Accessibility, GB 50096 Residential Design, Non-Structural Seismic Anchoring, HarmonyOS Sensor Placement) indexed with `pangu_embedding` + `pangu_rerank` (`0.90–0.99` Top-1 relevance).
4. **Studio Native A2A Sub-Agent (`actiscape-procurement-advisor`)**: Powered by `DeepSeek-V4.1-Flash`, communicating over a strict JSON **Agent-to-Agent (A2A)** contract to generate seismic hardware and HarmonyOS Smart Home BOM quotes.

---

## Benchmarks & Ablation

| Benchmark / Evaluation Suite | Baseline | Baseline Score | **ActiScape (Ours)** | Key Engineering Gain |
| :--- | :--- | :---: | :---: | :--- |
| **SceneEval-25 Collision-Free & Unblocked-Door First-Pass Rate** | Single-pass LLM 3D layout baseline (Holodeck-style without Inner Harness) | 25.0% | **80.0%** | **3.2x** improvement via deterministic geometric & kinematic repair |
| **EditScope Local-Edit Non-Target Zero-Drift Rate (50 edits)** | Full-scene regeneration without `EditScope` | 34.0% | **94.0%** | SHA-256 scope gate locks surrounding items; `~3%` overhead on fast-path |
| **CubiCasa5K Floorplan Scale Calibration Error** | Fixed pixel-ratio heuristic without dimension-chain fitting | `>120 mm` | **`≤1.0 mm`** | Millimeter dimension-chain regression + `≤130 px` wall gap closure |
| **Outer Harness Unseen Floorplan Persona Satisfaction (24 pairs)** | Cold-start generation without Outer Harness Skill patches | 57.9% | **74.0% (+16.1 pp)** | Cross-home habit transfer with zero newly introduced collisions |
| **60GHz Ceiling Radar Effective Coverage** | Initial layout with tall-wardrobe occlusion blind spots | Occluded blind zone | **>2x Effective Coverage** | 3D `Slab` ray-OBB intersection guides wardrobe & dual-radar placement |

---

## Quick Start

```bash
# 1. Clone repository (GitHub or Gitee mirror)
git clone https://github.com/xixi501/3D-design-agent.git
cd 3D-design-agent

# 2. Install Node.js (v24) and Python (3.11+) dependencies
npm ci
npm run agent:setup
cp .env.example .env

# 3. Launch full-stack development workbench (http://127.0.0.1:3131)
npm run dev

# 4. Run automated typecheck and regression test suites
npm run typecheck && npm test && npm run test:agent
```

---

## Team & Attribution

This open-source project is developed by **Team BnuAgent** from the **School of Artificial Intelligence, Beijing Normal University** for the **11th Huawei ICT Competition China Innovation Track**:

- **Institution**: School of Artificial Intelligence, Beijing Normal University (`北京师范大学人工智能学院`)
- **Team**: **BnuAgent**
- **Authors**: Kaixi Zhong (Team Lead, `钟凯熙`), Ruohan Wang (`王若涵`), Hongqing Zhou (`周泓庆`)
- **Faculty Advisor**: Prof. Jianwei Guo (`郭建伟 教授`)
- **Repositories**: [GitHub (`xixi501/3D-design-agent`)](https://github.com/xixi501/3D-design-agent) | [Gitee Mirror (`kxzhong/3D-design-agent`)](https://gitee.com/kxzhong/3D-design-agent)

```bibtex
@software{bnuagent2026actiscape,
  title        = {ActiScape: Multi-Agent 3D Spatial Design Workbench and Continuous Spatiotemporal Digital Twin Powered by Huawei Cloud AgentArts},
  author       = {Zhong, Kaixi and Wang, Ruohan and Zhou, Hongqing and Guo, Jianwei},
  organization = {Team BnuAgent, School of Artificial Intelligence, Beijing Normal University},
  year         = {2026},
  url          = {https://github.com/xixi501/3D-design-agent}
}
```

## License

Original architecture, multi-agent orchestration, continuous spatiotemporal kernel, and engineering delivery modules are released under the [MIT License](LICENSE). Inherited WebGL canvas modules and third-party 3D assets retain their respective open-source licenses as documented in [docs/THIRD_PARTY.md](docs/THIRD_PARTY.md).
