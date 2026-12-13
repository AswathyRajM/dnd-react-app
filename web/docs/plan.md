# Current State & Migration Plan (`docs/plan.md`)

This document captures the current behaviour, architecture, drag-and-drop implementation, `localStorage` usage, known issues, and proposed database schema for the existing React drag-and-drop board app before migrating to TypeScript, tests, and a FastAPI + PostgreSQL backend.

---

## 1. User-Facing Features and Routes

### Routes
Defined in `src/App.jsx` (lines 18–26), wrapped in `BrowserRouter` in `src/main.jsx` (lines 6–9):

| Route | Component | Behaviour |
| --- | --- | --- |
| `/` | `<Navigate to="/boards" />` | Redirects to `/boards` (`src/App.jsx:19`). |
| `/boards` | `Home` (`BoardsPage`) | Lists all boards and allows creating, renaming, deleting, and opening boards (`src/App.jsx:20`, `src/pages/board/Home.jsx`). |
| `/boards/:boardId` | `BoardDetailsPage` | Displays a single board's columns and tasks with drag-and-drop, column creation, and task creation (`src/App.jsx:22-25`, `src/pages/board/BoardDetails.jsx`). |

No catch-all/404 route is defined.

### Features on `/boards` (`src/pages/board/Home.jsx`, `src/hooks/useBoards.js`)
- **Board grid & summary**: Displays each board's name, total task count across all lists, and per-list task counts (`src/pages/board/Home.jsx:83-149`).
- **Empty state**: Shows `EmptyState` ("No boards to show" / "Create your first board to get started.") when `boards.length === 0` (`src/pages/board/Home.jsx:77-82`).
- **Create board**: Form with text input and "Create" button; trims whitespace, ignores empty input, generates a UUID via `crypto.randomUUID()`, and prepends the new board with `lists: {}` (`src/pages/board/Home.jsx:17-22, 64-74`, `src/hooks/useBoards.js:16-23`).
- **Inline rename board**: Clicking the edit icon (`MdModeEditOutline`) switches the card title to an auto-focused input with save (`IoCheckmark`) and cancel (`IoClose`) buttons; trims whitespace and ignores empty input (`src/pages/board/Home.jsx:24-27, 39-51, 97-134`, `src/hooks/useBoards.js:25-30`).
- **Delete board**: Clicking the delete icon (`MdOutlineDelete`) opens a confirmation `Dialog` showing the board name, with "Delete" and "Cancel" buttons (`src/pages/board/Home.jsx:29-32, 53-56, 151-160`, `src/hooks/useBoards.js:32-35`).
- **Open board**: Clicking a board card navigates to `/boards/:boardId` unless that card is currently in edit mode (`src/pages/board/Home.jsx:34-37, 91-95`).

### Features on `/boards/:boardId` (`src/pages/board/BoardDetails.jsx`, `src/hooks/useBoards.js`)
- **Back navigation**: "Back" button navigates to `/boards` (`src/pages/board/BoardDetails.jsx:192-198`).
- **Board not found fallback**: If `boardId` does not match any board in `boards`, renders "Board not found" with a "Back to Boards" button (`src/pages/board/BoardDetails.jsx:45-54`).
- **Empty state**: When `Object.keys(board?.lists).length === 0`, renders `EmptyState` (`src/pages/board/BoardDetails.jsx:216-221`).
- **Create column (list)**: Form with text input and "Create" button; trims whitespace, ignores empty input, derives a key via `columnName.toLowerCase().replace(/\s+/g, "_")`, and skips creation if that key already exists on the board (`src/pages/board/BoardDetails.jsx:35-43, 202-213`, `src/hooks/useBoards.js:37-54`).
- **Create task**: Clicking the `+` (`IoAdd`) icon on a column header opens a `Dialog` with a `<textarea>` and "Create"/"Cancel" buttons; trims whitespace, ignores empty input, and appends `{ id: crypto.randomUUID(), text: taskName }` to that column's `tasks` (`src/pages/board/BoardDetails.jsx:169-183, 236-239, 294-312`, `src/hooks/useBoards.js:56-76`).
- **Drag-and-drop tasks**: Tasks can be dragged to reorder within the same column or moved to another column (`src/pages/board/BoardDetails.jsx:62-167, 223-292`, `src/util/boardHelpers.js:1-19`).

---

## 2. Component Tree and Responsibilities

```text
BrowserRouter (src/main.jsx)
└── App (src/App.jsx)
    ├── Route "/" -> Navigate to "/boards"
    ├── Route "/boards" -> Home / BoardsPage (src/pages/board/Home.jsx)
    │   ├── EmptyState (src/components/EmptyState.jsx)   [when boards.length === 0]
    │   └── Dialog (src/components/Dialog.jsx)           [delete board confirmation]
    └── Route "/boards/:boardId" -> BoardDetailsPage (src/pages/board/BoardDetails.jsx)
        ├── EmptyState (src/components/EmptyState.jsx)   [when board has 0 lists]
        └── Dialog (src/components/Dialog.jsx)           [create task modal]
```

| File | Symbol | Responsibility |
| --- | --- | --- |
| `src/main.jsx` | Root mount | Wraps `App` in `BrowserRouter` and mounts to `#root`. |
| `src/App.jsx` | `App` | Defines `<Routes>` for `/`, `/boards`, and `/boards/:boardId`. Also holds unused `boards` state and `handleUpdateLists`. |
| `src/pages/board/Home.jsx` | `BoardsPage` (imported as `Home`) | Renders `/boards` page: board creation form, board summary cards, inline rename state (`boardEditing`), delete confirmation state (`boardDeleteId`), and `useBoards()` calls. |
| `src/pages/board/BoardDetails.jsx` | `BoardDetailsPage` | Renders `/boards/:boardId` page: board header, column creation form, column/card grid, pointer-based drag-and-drop state/handlers, floating drag preview, task creation dialog state, and `useBoards()` calls. |
| `src/components/Dialog.jsx` | `Dialog` | Reusable modal overlay. Locks `document.body.style.overflow = "hidden"` while `open`, closes on overlay click or Cancel button, and triggers `onSubmit` on primary button click. |
| `src/components/EmptyState.jsx` | `EmptyState` | Reusable empty-state box displaying `title`, `message`, and an optional action button (`actionText`, `onAction`). |
| `src/hooks/useBoards.js` | `useBoards` | Custom hook managing `boards` state, `localStorage` initialization/sync, and CRUD helpers (`createBoard`, `updateBoardName`, `deleteBoard`, `createColumn`, `createTask`, `updateTasks`). |
| `src/util/boardHelpers.js` | `reorder`, `moveItem`, `initialBoards` | Pure array helpers for reordering/moving tasks and the default seed data (`b1`, `b2`, `b3`). |

---

## 3. Drag-and-Drop Implementation & Touch Screen Support

### How It Is Implemented
Drag and drop is custom-built using **Pointer Events** in `src/pages/board/BoardDetails.jsx` (lines 62–167, 223–292) and array helpers in `src/util/boardHelpers.js` (lines 1–19):

1. **Drag start (`handlePointerDown` on `.card`, `src/pages/board/BoardDetails.jsx:62-81, 258-260`)**:
   - Calls `e.preventDefault()` and ignores non-primary mouse buttons (`e.pointerType === "mouse" && e.button !== 0`).
   - Measures the card's `getBoundingClientRect()` (`dragSize`) and calculates pointer offset from the card's top-left corner (`dragOffsetRef`).
   - Stores `{ id: itemId, fromColumn, fromIndex }` in both `dragging` state (for rendering) and `draggingRef` (for synchronous access in event handlers).
   - Captures the pointer on the card element via `e.currentTarget.setPointerCapture(e.pointerId)`.
2. **Drag move (`handlePointerMove` on `.board_lists`, `src/pages/board/BoardDetails.jsx:83-109, 225`)**:
   - Updates `dragPos` so the fixed-position `.drag_preview` (`pointer-events: none`, `src/pages/board/BoardDetails.css:97-111`) tracks the pointer.
   - Calls `document.elementFromPoint(e.clientX, e.clientY)` to find the hovered `.column` (`[data-col]`) and `.card` (`[data-index]`).
   - Sets `toIndex` to `Number(indexAttr)` when hovering a card, or `board?.lists[colKey]?.tasks?.length || 0` when hovering elsewhere in a column.
   - Updates `over` state and `overRef`, which renders a `.placeholder` div at the target position while the original card is hidden via `.card_dragging { display: none; }` (`src/pages/board/BoardDetails.css:113-115`).
3. **Drop (`onPointerUp` / `onPointerCancel` -> `finishDrop`, `src/pages/board/BoardDetails.jsx:111-167, 226-227`)**:
   - If `fromColumn === toColumn`, calls `reorder(tasks, fromIndex, toIndex)` (`src/util/boardHelpers.js:1-6`) and `updateTasks(board.id, fromColumn, updatedTasks)`.
   - If `fromColumn !== toColumn`, calls `moveItem(sourceTasks, destTasks, fromIndex, toIndex)` (`src/util/boardHelpers.js:8-19`) and calls `updateTasks` for both columns.
   - Clears `dragging`, `over`, `draggingRef`, and `overRef`.

### Does It Work on Touch Screens?
- **Designed to work on touch screens, with caveats** (not tested on a physical touch device during this review):
  - **Why it works**: Pointer Events (`onPointerDown`, `onPointerMove`, `onPointerUp`, `onPointerCancel`) handle touch input natively alongside mouse input. `.card` sets `touch-action: none;` (`src/pages/board/BoardDetails.css:62`) and `user-select: none;` / `-webkit-user-select: none;` (`lines 58, 63-64`) so the browser does not hijack the touch gesture for scrolling or text selection, and `setPointerCapture` keeps pointer events routed during movement.
  - **Caveats**:
    - Because `touch-action: none` is applied to the entire `.card` and there is no drag handle or long-press delay, touching any card on a touch screen immediately starts a drag instead of scrolling the page.
    - There is no auto-scroll when dragging near the top/bottom/side edges of the viewport on smaller screens.

---

## 4. `localStorage` Reads and Writes

All `localStorage` access is currently inside `src/hooks/useBoards.js`:

| Operation | Location | Key | Trigger |
| --- | --- | --- | --- |
| Read | `src/hooks/useBoards.js:6-7` | `"boards"` | Lazy `useState` initializer on hook mount (`JSON.parse(localStorage.getItem("boards"))`). |
| Write (seed) | `src/hooks/useBoards.js:8` | `"boards"` | Lazy `useState` initializer when `localStorage.getItem("boards")` is falsy; writes `initialBoards`. |
| Write (sync) | `src/hooks/useBoards.js:12-14` | `"boards"` | `useEffect` whenever `boards` state changes. |

### Data Shape
Top-level value is a JSON-serialized array of `Board` objects (`Board[]`):

- **Board**: `{ id: string, name: string, lists: Record<string, List> }`
- **List (column)**: `{ id: string, name: string, tasks: Task[] }`
- **Task**: `{ id: string, text: string }`

### Example Value (from `initialBoards` in `src/util/boardHelpers.js:21-135`)
```json
[
  {
    "id": "b1",
    "name": "Personal Tasks ",
    "lists": {
      "todo": {
        "id": "todo",
        "name": "To Do",
        "tasks": [
          { "id": "t1", "text": "Go to the market and buy fruits and veggies " },
          { "id": "t2", "text": "Book a haircut appointment for the weekend " }
        ]
      },
      "doing": {
        "id": "doing",
        "name": "Doing",
        "tasks": [
          { "id": "t5", "text": "Fix sleep schedule by sleeping 30 mins earlier " }
        ]
      }
    }
  },
  {
    "id": "b3",
    "name": "Fresh Ideas ",
    "lists": {}
  }
]
```

---

## 5. Bugs, Risks, and Unused Code

### Bugs
1. **Same-column downward drag placement mismatch** (`src/pages/board/BoardDetails.jsx:98-100, 138-142`, `src/util/boardHelpers.js:1-6`): When dragging a card downward onto another card at `toIndex`, the placeholder renders *before* `toIndex` (`BoardDetails.jsx:246-253`), but `reorder` removes `fromIndex` first and then inserts at `toIndex`, placing the card *after* the card that was originally at `toIndex`.
2. **Placeholder/column padding hover jumps `toIndex` to end of list** (`src/pages/board/BoardDetails.jsx:88-102`): When `document.elementFromPoint` lands on `.placeholder` or `.column` padding (neither has `data-index`), `indexAttr` is `undefined`, so `toIndex` becomes `tasks.length`. This can cause the placeholder to jump to the bottom of the column mid-drag.
3. **Stale `boards` closures in `useBoards`** (`src/hooks/useBoards.js:25-35, 56-76`): `updateBoardName`, `deleteBoard`, and `createTask` read `boards` from the render closure instead of using the functional updater `setBoards((prev) => ...)`.
4. **Misleading empty-state copy on `BoardDetailsPage`** (`src/pages/board/BoardDetails.jsx:216-221`): When a board has 0 columns, it displays `"No items to show"` / `"Add a new item to this column."` even though no columns exist yet.
5. **Silent failure on duplicate column key** (`src/hooks/useBoards.js:42-43`): Column names that normalize to the same key (e.g., `"To Do"` and `"to_do"`) are silently ignored without feedback.
6. **Non-boolean `open` prop passed to `Dialog`** (`src/pages/board/Home.jsx:152`): `open={boardDeleteId?.boardId}` passes a string or `undefined` instead of a boolean.
7. **Invalid `type="text"` attribute on `<textarea>`** (`src/pages/board/BoardDetails.jsx:304`).

### Risks
- **Uncaught `JSON.parse` error** (`src/hooks/useBoards.js:7`): Corrupted data under `"boards"` in `localStorage` will crash the app on mount.
- **No `localStorage` write error handling**: `localStorage.setItem` (`src/hooks/useBoards.js:8, 13`) is not wrapped in `try/catch` (e.g., quota exceeded or disabled storage).
- **Separate state per `useBoards()` call** (`src/hooks/useBoards.js:4-15`): Each caller gets its own `useState`. This works today because `Home` and `BoardDetailsPage` are on separate routes, but any two mounted components using `useBoards()` at the same time would drift out of sync.
- **`crypto.randomUUID()` context requirement** (`src/hooks/useBoards.js:18, 68`): Requires a secure context (HTTPS or `localhost`); fails on plain HTTP over a LAN IP.
- **Debug `console.log` left in production code** (`src/hooks/useBoards.js:73`).
- **No wildcard/404 route** (`src/App.jsx:18-26`).

### Unused Code
- `src/App.jsx:9-15, 24`: `const [boards, setBoards] = useState(initialBoards);`, `handleUpdateLists`, and the `boards={boards}` prop passed to `<BoardDetailsPage boards={boards} />` are all unused (`BoardDetailsPage` accepts no props and reads from `useBoards()`).
- `src/pages/board/BoardDetails.jsx:23`: `const [lists, setCloumns] = useState(board?.lists || {});` is unused (and `setCloumns` is misspelled).
- `src/pages/board/BoardDetails.css:26-31`: `.column_header` is defined in CSS but never referenced in JSX.
- `src/App.css:98-101`: `.column_title` is defined in CSS but never referenced in JSX.
- `src/components/EmptyState.jsx:6-7, 15-19`: `actionText` and `onAction` props are supported in `EmptyState` (and styled in `src/components/EmptyState.css`), though no caller currently passes them.

---

## 6. Proposed PostgreSQL Database Schema

This schema models the existing `boards` → `lists` → `tasks` hierarchy in PostgreSQL (for SQLAlchemy 2.0 + Alembic) while explicitly storing order at each level.

> **Note on IDs & migration**: Existing `localStorage` seed data uses short string IDs (`"b1"`, `"todo"`, `"t1"`), while user-created boards/tasks use UUID strings (`crypto.randomUUID()`). Using `UUID` primary keys with an optional `legacy_id` (or mapping old IDs during the one-time import in migration step 6) keeps the schema clean while supporting import of existing `localStorage` boards.

### Tables

```sql
CREATE TABLE boards (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(255) NOT NULL,
    position    INTEGER NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE lists (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    board_id    UUID NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    key         VARCHAR(100) NOT NULL,
    name        VARCHAR(255) NOT NULL,
    position    INTEGER NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (board_id, key)
);

CREATE INDEX ix_lists_board_position ON lists (board_id, position);

CREATE TABLE tasks (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    list_id     UUID NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
    text        TEXT NOT NULL,
    position    INTEGER NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX ix_tasks_list_position ON tasks (list_id, position);
```

### Design Notes
- **Item order (`position`)**:
  - `tasks.position` (`0, 1, 2, ...` per `list_id`) preserves task order within each column (`tasks` array in `src/hooks/useBoards.js` / `src/util/boardHelpers.js`). Reordering within a column or moving between columns updates `list_id` and `position` in a single transaction.
  - `lists.position` preserves column display order (`Object.keys(board.lists)` in `src/pages/board/BoardDetails.jsx:229`).
  - `boards.position` preserves board order on `/boards` (`createBoard` currently prepends new boards in `src/hooks/useBoards.js:22`).
- **Column key uniqueness**: `UNIQUE (board_id, key)` on `lists` mirrors the current duplicate-key check in `src/hooks/useBoards.js:42-43`.
- **Future steps (`AGENTS.md`)**: Adding `user_id` to `boards` (Step 7 auth) and adding `notes` / `note_task_links` tables (Step 8) will plug into this schema without restructuring `lists` or `tasks`.
