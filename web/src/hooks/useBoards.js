import { useState, useEffect } from "react";
import * as storage from "../data/storage";

export function useBoards() {
  const [boards, setBoards] = useState([]);

  useEffect(() => {
    let cancelled = false;
    storage.getBoards().then((loaded) => {
      if (!cancelled) {
        setBoards(loaded);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const createBoard = async (name) => {
    const updated = await storage.createBoard(name);
    setBoards(updated);
  };

  const updateBoardName = async (boardId, newName) => {
    const updated = await storage.updateBoardName(boardId, newName);
    setBoards(updated);
  };

  const deleteBoard = async (boardId) => {
    const updated = await storage.deleteBoard(boardId);
    setBoards(updated);
  };

  const createColumn = async (boardId, columnName) => {
    const updated = await storage.createColumn(boardId, columnName);
    setBoards(updated);
  };

  const createTask = async ({ boardId, addingColumn, taskName }) => {
    const updated = await storage.createTask({
      boardId,
      addingColumn,
      taskName,
    });
    setBoards(updated);
  };

  const updateTasks = async (boardId, listKey, tasks) => {
    const updated = await storage.updateTasks(boardId, listKey, tasks);
    setBoards(updated);
  };

  return {
    boards,
    setBoards,
    createBoard,
    createColumn,
    createTask,
    updateBoardName,
    updateTasks,
    deleteBoard,
  };
}
