# Milestone 3.2 — Replay & Execution History: Phase 1 Audit

**Mode:** AUDIT ONLY (no source files modified, no dependencies installed, no schema changes)  
**Date:** 2026-12-01  

---

## 1. Existing Functionality

KingsFlow already has a substantial persistence, real-time synchronization, console inspection, and Browserbase HLS replay foundation:

- **Database Persistence (`lib/db/schema.ts`, `features/workflows/execution-data.ts`)**:
  - `workflowExecutions` stores execution-level state (`id`, `workflowId`, `orgId`, `status`, `triggerRunId`, `triggerInfo`, `browserbaseSessionId`, `error`, `totalNodes`, `completedNodes`, `failedNodes`, `startedAt`, `completedAt`, `createdAt`).
  - `executionNodeRuns` stores per-node state (`nodeId`, `nodeType`, `nodeTitle`, `status`, `input`, `output`, `error`, `startedAt`, `completedAt`, `durationMs`).
  - `executionLogs` stores chronological event logs (`nodeId`, `nodeTitle`, `level`, `eventType`, `message`, `metadata`, `createdAt`).
  - `redactSensitiveData` / `redactString` (`features/workflows/lib/redact.ts`) sanitizes inputs, outputs, errors, and logs before persistence.
- **Executions API (`app/api/workflows/[id]/executions/route.ts`)**:
  - Authenticates Clerk `orgId`, verifies workflow ownership via `getWorkflow(orgId, id)`, and returns `listWorkflowExecutionsWithDetails(orgId, id, 15)`.
- **Real-Time + Historical Provider (`features/workflows/components/workflow-runs-provider.tsx`)**:
  - Combines Trigger.dev `useRealtimeRunsWithTag` live metadata with Neon Postgres records fetched from `/api/workflows/[id]/executions`, refreshing on Liveblocks `EXECUTION_UPDATED` events.
- **Console, Status Bar, Logs & Inspector UI**:
  - `ExecutionStatusBar` (`execution-status-bar.tsx`): Shows latest execution status, short ID, timestamps, duration, step counts, and progress bar.
  - `ConsolePanel` (`console-panel.tsx`): Resizable split view (`LogsPanel` + `InspectorPanel`), plus canvas-to-console step sync for `latestExecution`.
  - `LogsPanel` (`logs-panel.tsx`): Lists `RunCard`s with `StepRow`s, collapsible `Event Log`, and Pro-gated `ReplayRow`.
  - `InspectorPanel` (`inspector-panel.tsx`): Renders step timing, `Error`, `Input Data`, `Output Data`, or `SessionReplay`.
- **Browserbase HLS Replay (`app/api/replays/[sessionId]/route.ts`, `features/workflows/components/session-replay.tsx`)**:
  - Uses `hls.js` (`^1.7.4` in `package.json`) and `@browserbasehq/sdk` (`^2.26.0`) to poll (`202 Accepted` while processing) and stream `.m3u8` playlists.

---

## 2. Fully Implemented Features

1. **Core Execution & Node-Level Schema**: `workflowExecutions`, `executionNodeRuns`, and `executionLogs` with cascading deletes and composite indexes on `(workflowId, createdAt)`, `(orgId, workflowId)`, `(triggerRunId)`, `(executionId, nodeId)`, and `(executionId, createdAt)` (`lib/db/schema.ts:54-144`).
2. **Organization-Scoped Execution Listing**: `GET /api/workflows/[id]/executions` enforces `orgId` auth and workflow ownership (`app/api/workflows/[id]/executions/route.ts:11-23`), and `listWorkflowExecutionsWithDetails` filters by both `orgId` and `workflowId` (`execution-data.ts:278-283`).
3. **Live + Persisted Step Merging**: `WorkflowRunsProvider` merges Trigger.dev live step updates onto DB rows while preferring terminal DB status once settled (`workflow-runs-provider.tsx:233-260`).
4. **Latest Execution Status Bar**: Displays live/terminal badges, timestamps, duration, counts, and animated progress (`execution-status-bar.tsx:53-151`).
5. **Step Input/Output/Error Inspection**: `InspectorPanel` renders formatted JSON `Input Data`, `Output Data`, `Error`, and step timestamps/duration (`inspector-panel.tsx:71-139`).
6. **Pro-Plan Gating for Replays**: Enforced both client-side (`useProPlan()` in `logs-panel.tsx:122-144`) and server-side (`has({ plan: "pro" })` in `app/api/replays/[sessionId]/route.ts:36-42`).

---

## 3. Partially Implemented Features

1. **Execution History List (`app/api/workflows/[id]/executions/route.ts`, `logs-panel.tsx`)**:
   - Hardcoded `limit = 15` (`executions/route.ts:22`) with no pagination (`limit`/`cursor` or "Load more") and no status filter (`ALL` / `COMPLETED` / `FAILED` / `CANCELLED`).
2. **Browserbase Session Replay (`app/api/replays/[sessionId]/route.ts`, `session-replay.tsx`)**:
   - Only retrieves `replay.pages[0]` (`route.ts:49`); multi-page sessions cannot switch pages.
   - Polls indefinitely on `202` with no timeout/max-attempt cap (`session-replay.tsx:39-57`).
   - Does not attach `hls.on(Hls.Events.ERROR, ...)` to detect broken/expired playlists or segments.
3. **Console & Inspector UX (`console-panel.tsx`, `logs-panel.tsx`, `inspector-panel.tsx`)**:
   - Canvas selection only syncs to `latestExecution` (`console-panel.tsx:42-53`); selecting a historical run does not highlight or navigate to nodes on canvas, and clicking a `StepRow` in `LogsPanel` does not focus/select the node on canvas.
   - `browserbaseSessionId` is not surfaced in `ExecutionStatusBar` or `RunCard`/`InspectorPanel` for debugging.
   - No copy-to-clipboard actions for JSON `Input Data`, `Output Data`, `Error`, or IDs.

---

## 4. Missing Features

1. **Replay Ownership Authorization**: `GET /api/replays/[sessionId]` does not verify that `sessionId` belongs to a `workflow_executions` record owned by the active `orgId`.
2. **Pagination & Filtering**: No cursor/offset pagination or status filtering in `GET /api/workflows/[id]/executions` and `LogsPanel`.
3. **Loading & Error States in `LogsPanel`**: `LogsPanel` does not read `isLoading` or `error` from `WorkflowRunsProvider`, causing an empty-state flash (`"No execution history"`) while initial data is loading and silent failure on fetch errors.
4. **Expired/Unavailable Replay Recovery**: `SessionReplay` lacks a polling timeout, `hls.js` error listener, and manual Retry button.
5. **Deterministic Step Ordering in Historical Runs**: `executionNodeRuns` query has no `.orderBy(...)`.
6. **Multi-Page Replay Support & Session Metadata**: No page switcher when `replay.pages.length > 1` and no visible session ID badge/copy button.

---

## 5. Bugs and Architectural Weaknesses

1. **Cross-Organization Replay Access Vulnerability (`app/api/replays/[sessionId]/route.ts:15-48`)**:
   - *Issue*: Route checks `userId`, `orgId`, and `has({ plan: "pro" })`, then immediately calls `browserbase.sessions.replays.retrieve(sessionId)` without checking whether `sessionId` belongs to `orgId` in `workflow_executions`.
   - *Risk*: An authenticated Pro user in Org A who obtains a `browserbaseSessionId` from Org B could view Org B's Browserbase recording.
2. **Unordered Historical `executionNodeRuns` (`features/workflows/execution-data.ts:292-295`)**:
   - *Issue*: `db.select().from(executionNodeRuns).where(inArray(...))` has no `.orderBy(...)`. When Postgres updates rows (e.g. as steps complete), physical tuple order can change, scrambling step order in `RunCard` on page refresh.
3. **Infinite `202` Polling & Unhandled `hls.js` Errors (`features/workflows/components/session-replay.tsx:39-76`)**:
   - *Issue*: If Browserbase never produces a replay (e.g. expired session or failed session before recording started), `NotFoundError` maps to `202` and `waitForPlaylist` polls every `2000ms` forever. Similarly, `hls.js` fatal network/media errors are not caught to show the error state.
4. **Initial Loading Flash in `LogsPanel` (`features/workflows/components/logs-panel.tsx:289-308`)**:
   - *Issue*: `const runs = useConsoleRuns()` ignores `isLoading` and `error`, so users briefly see `"No execution history"` on every page load even when runs exist.
5. **Missing Index for Replay Ownership Lookup (`lib/db/schema.ts:65`)**:
   - *Note*: `workflowExecutions.browserbaseSessionId` is not indexed; if queried on `/api/replays/[sessionId]`, an index on `(orgId, browserbaseSessionId)` (or `browserbaseSessionId`) will keep lookups fast. (Schema changes require explicit approval.)

---

## 6. Files That Need Modification

1. `app/api/replays/[sessionId]/route.ts` — Enforce `orgId` ownership check against `workflowExecutions`; optionally return page list/metadata or support `?pageIndex=` for multi-page replays.
2. `features/workflows/execution-data.ts` — Add deterministic ordering for `executionNodeRuns`, add helper to verify `browserbaseSessionId` ownership by `orgId`, and support cursor/limit + status filtering in `listWorkflowExecutionsWithDetails`.
3. `app/api/workflows/[id]/executions/route.ts` — Accept `limit`, `cursor`, and `status` query parameters with safe bounds.
4. `features/workflows/components/workflow-runs-provider.tsx` — Support loading more executions / status filtering and expose `hasMore`, `loadMore`, `statusFilter`, `setStatusFilter`.
5. `features/workflows/components/session-replay.tsx` — Add max-poll timeout, `Hls.Events.ERROR` handling, and a clean Retry action for unavailable/expired recordings.
6. `features/workflows/components/logs-panel.tsx` — Render proper `isLoading` skeleton and `error` state, status filter pills, `"Load more"` pagination, and clear run metadata.
7. `features/workflows/components/inspector-panel.tsx` — Add copy buttons for `Input Data`, `Output Data`, `Error`, and `browserbaseSessionId` display.
8. `features/workflows/components/execution-status-bar.tsx` — Polish layout/animations and optional `browserbaseSessionId` indicator.
9. *(Optional, if schema index is approved)* `lib/db/schema.ts` — Add index on `workflowExecutions.browserbaseSessionId`.

---

## 7. Proposed Implementation Sequence

1. **Step 1 — Security & Data Layer**:
   - Add `getExecutionByBrowserbaseSession(orgId, sessionId)` in `execution-data.ts` and enforce it in `GET /api/replays/[sessionId]`.
   - Fix `executionNodeRuns` deterministic ordering in `listWorkflowExecutionsWithDetails`.
   - Add `status` filter and `cursor`/`limit` pagination to `listWorkflowExecutionsWithDetails` and `GET /api/workflows/[id]/executions`.
2. **Step 2 — Replay Reliability**:
   - Harden `SessionReplay` (`session-replay.tsx`) with max poll timeout, `Hls.Events.ERROR` handling, clean expired/unavailable messaging, and a Retry button.
3. **Step 3 — Execution History & Inspector Polish**:
   - Add `isLoading` skeleton, error banner, status filter chips, and `"Load more"` control to `WorkflowRunsProvider` + `LogsPanel`.
   - Add copy-to-clipboard actions and `browserbaseSessionId` display in `InspectorPanel`.
   - Ensure smooth transitions and responsive layout across `ConsolePanel`, `LogsPanel`, and `InspectorPanel`.
4. **Step 4 — Verification**:
   - Test cross-org replay isolation (`403`/`404` when another org requests `sessionId`).
   - Test pagination, status filtering, loading/empty/error states, historical step inspection, and replay handling (including Pro-plan gating and unavailable/expired session fallback).
   - Run `npx tsc --noEmit` and `npm run lint`.

---

## 8. Acceptance Criteria and Testing Strategy

### Acceptance Criteria
- `GET /api/replays/[sessionId]` rejects unauthenticated (`401`), non-Pro (`403`), and cross-org (`404`) requests.
- `GET /api/workflows/[id]/executions` supports `limit`, `cursor`, and `status` filtering while remaining strictly scoped to `orgId` and `workflowId`.
- `LogsPanel` displays a loading state while fetching, an error state on failure, an empty state when no runs match, status filters, and `"Load more"` when >15 executions exist.
- `executionNodeRuns` render in consistent, deterministic order across reloads.
- `SessionReplay` stops polling after a bounded timeout, catches `hls.js` fatal errors, and offers a Retry button rather than spinning forever.
- `InspectorPanel` lets users inspect historical step inputs, outputs, errors, timings, and copy JSON/IDs cleanly.
- `npx tsc --noEmit` and `npm run lint` exit `0`.

### Testing Strategy
- **API & Isolation Tests**: Verify `/api/workflows/[id]/executions` pagination/filtering and `/api/replays/[sessionId]` org-isolation & Pro-plan checks.
- **Browser E2E Tests (Puppeteer)**: Seed >15 executions (mixed `COMPLETED` / `FAILED` / `CANCELLED`), verify loading state -> history list -> status filter -> `"Load more"` -> clicking historical steps in `InspectorPanel` -> copy buttons -> `SessionReplay` unavailable/Pro-locked states.
- **Static Checks**: `npx tsc --noEmit` and `npm run lint`.
