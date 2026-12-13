import { initialBoards } from "../util/boardHelpers";

const STORAGE_KEY = "boards";

function readBoards() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(initialBoards));
    return initialBoards;
  }

  try {
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initialBoards));
      return initialBoards;
    }
    return parsed;
  } catch {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(initialBoards));
    return initialBoards;
  }
}

function writeBoards(boards) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(boards));
}

export async function getBoards() {
  return readBoards();
}

export async function createBoard(name) {
  const boards = readBoards();
  const newBoard = {
    id: crypto.randomUUID(),
    name,
    lists: {},
  };
  const updated = [newBoard, ...boards];
  writeBoards(updated);
  return updated;
}

export async function updateBoardName(boardId, newName) {
  const boards = readBoards();
  const updated = boards.map((b) =>
    b.id === boardId ? { ...b, name: newName } : b,
  );
  writeBoards(updated);
  return updated;
}

export async function deleteBoard(boardId) {
  const boards = readBoards();
  const updated = boards.filter((b) => b.id !== boardId);
  writeBoards(updated);
  return updated;
}

export async function createColumn(boardId, columnName) {
  const boards = readBoards();
  const updated = boards.map((b) => {
    if (b.id !== boardId) return b;

    const key = columnName.toLowerCase().replace(/\s+/g, "_");
    if (b.lists[key]) return b;

    return {
      ...b,
      lists: {
        ...b.lists,
        [key]: { id: key, name: columnName, tasks: [] },
      },
    };
  });
  writeBoards(updated);
  return updated;
}

export async function createTask({ boardId, addingColumn, taskName }) {
  const boards = readBoards();
  const updated = boards.map((board) => {
    if (board.id !== boardId) return board;
    const list = board.lists[addingColumn];
    if (!list) return board;

    return {
      ...board,
      lists: {
        ...board.lists,
        [addingColumn]: {
          ...list,
          tasks: [...list.tasks, { id: crypto.randomUUID(), text: taskName }],
        },
      },
    };
  });
  writeBoards(updated);
  return updated;
}

export async function updateTasks(boardId, listKey, tasks) {
  const boards = readBoards();
  const updated = boards.map((b) => {
    if (b.id !== boardId) return b;
    return {
      ...b,
      lists: {
        ...b.lists,
        [listKey]: { ...b.lists[listKey], tasks },
      },
    };
  });
  writeBoards(updated);
  return updated;
}
