# HAISYS (Haimotion-Admin) — Architecture & Developer Handover

## 1. Tech Stack
- **Framework**: Next.js 16 (App Router, Webpack build) + React 19 + TypeScript (`strict: true`)
- **Database**: Prisma ORM (`prisma/schema.prisma` → generated to `prisma/schema.mysql.prisma` via `scripts/prepare-prisma.js`)
- **Server State**: TanStack Query (`@tanstack/react-query`) configured in `components/query-provider.tsx`
- **Realtime**: Pusher (`lib/pusher.ts`, `lib/pusher-client.ts`)
- **Calls & Media**: LiveKit (`livekit-client`, `livekit-server-sdk`)
- **Storage**: Multi-storage adapter (`lib/storage/index.ts`) supporting Google Drive (`lib/storage/gdrive.ts`), local filesystem (`lib/storage/local.ts`), and MinIO (`lib/storage/minio.ts`)

---

## 2. Folder Structure
- `app/actions/` — Next.js Server Actions grouped by domain (`chat.ts`, `crm.ts`, `dashboard.ts`, `finance.ts`, `hr.ts`, `kanban.ts`, `meetings.ts`, `notifications.ts`, `projects.ts`, `tasks.ts`, etc.)
- `app/api/` — Route handlers (`auth`, `chat`, `file-manager`, `finance/import`, `integrations/google-drive`, `meetings`, `storage`, `tasks`, `users`, etc.)
- `components/` — Feature-grouped UI components (`chat/`, `crm/`, `dashboard/`, `file-manager/`, `finance/`, `hr/`, `kanban/`, `meetings/`, `notifications/`, `project/`, `roles/`, `settings/`, `tasks/`, `users/`) + shared primitives in `components/ui/`
- `hooks/` — Custom React Query & UI hooks (`use-users.ts`, `use-file-manager.ts`, `use-activity-log.ts`, `use-meetings.ts`, `use-chat-presence.ts`, etc.)
- `lib/` — Core utilities, auth (`lib/auth/`), storage (`lib/storage/`), accounting engine (`lib/finance-posting-engine.ts`, `lib/finance-importer.ts`), centralized `lib/query-keys.ts`, and `lib/api-client.ts`
- `types/` — Shared TypeScript domain interfaces (`finance.ts`, `tasks.ts`, `kanban.ts`, `file-manager.ts`, `meetings.ts`, `user.ts`, `activity-log.ts`)

---

## 3. Standardized API & TanStack Query Pattern

### Query Key Factory (`lib/query-keys.ts`)
Always reference `queryKeys` instead of inline string arrays so cache invalidation and optimistic updates stay consistent across modules:
```ts
import { queryKeys } from '@/lib/query-keys'

useQuery({
  queryKey: queryKeys.activityLog.all,
  queryFn: () => apiFetch<ActivityLog[]>('/api/activity-log'),
})
```

### Centralized HTTP Client (`lib/api-client.ts`)
Use `apiFetch<T>(url, options)` for API route calls instead of raw `fetch()` boilerplate. It automatically serializes JSON, preserves `FormData`, parses JSON responses, and throws typed `ApiError` instances.

### Dynamic UI Rule (No Full Page Reload)
All mutations (`useMutation`) must update UI state via `queryClient.invalidateQueries({ queryKey: ... })` or `queryClient.setQueryData(...)` — never `window.location.reload()`.

---

## 4. Adding a New Feature
1. **Types**: Define domain interfaces in `types/<feature>.ts`.
2. **Backend**: Add Server Actions in `app/actions/<feature>.ts` or API route in `app/api/<feature>/route.ts` with `requireAuth()` + `requirePermission(...)`.
3. **Query Keys**: Register keys in `lib/query-keys.ts`.
4. **Hooks**: Add `useQuery` / `useMutation` hooks in `hooks/use-<feature>.ts` (or `components/<feature>/queries/`) using `apiFetch` and `queryKeys`.
5. **UI**: Build modular components in `components/<feature>/` consuming the hooks.

---

## 5. Verification Commands
- **TypeScript**: `npx tsc --noEmit`
- **Prisma Client**: `node scripts/prepare-prisma.js generate`
- **Production Build**: `npm run build`
