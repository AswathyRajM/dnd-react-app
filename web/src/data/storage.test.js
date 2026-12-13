import { beforeEach, describe, expect, it } from 'vitest';
import {
  createBoard,
  createColumn,
  createTask,
  deleteBoard,
  getBoards,
  updateBoardName,
  updateTasks,
} from './storage';
import { initialBoards } from '../util/boardHelpers';

describe('storage data module', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('seeds localStorage with initialBoards when storage is empty', async () => {
    const boards = await getBoards();

    expect(boards).toEqual(initialBoards);
    expect(JSON.parse(localStorage.getItem('boards'))).toEqual(initialBoards);
  });

  it('returns existing boards from localStorage without overwriting', async () => {
    const custom = [{ id: 'custom-1', name: 'Custom', lists: {} }];
    localStorage.setItem('boards', JSON.stringify(custom));

    const boards = await getBoards();

    expect(boards).toEqual(custom);
  });

  it('falls back to initialBoards when localStorage contains corrupted JSON', async () => {
    localStorage.setItem('boards', '{invalid-json');

    const boards = await getBoards();

    expect(boards).toEqual(initialBoards);
    expect(JSON.parse(localStorage.getItem('boards'))).toEqual(initialBoards);
  });

  it('falls back to initialBoards when localStorage contains non-array JSON', async () => {
    localStorage.setItem('boards', JSON.stringify({ not: 'an-array' }));

    const boards = await getBoards();

    expect(boards).toEqual(initialBoards);
    expect(JSON.parse(localStorage.getItem('boards'))).toEqual(initialBoards);
  });

  it('creates, renames, and deletes a board in localStorage', async () => {
    await getBoards();

    const afterCreate = await createBoard('New Board');
    expect(afterCreate[0].name).toBe('New Board');
    expect(afterCreate[0].lists).toEqual({});
    const createdId = afterCreate[0].id;

    const afterRename = await updateBoardName(createdId, 'Renamed Board');
    expect(afterRename.find((b) => b.id === createdId).name).toBe(
      'Renamed Board',
    );

    const afterDelete = await deleteBoard(createdId);
    expect(afterDelete.find((b) => b.id === createdId)).toBeUndefined();
    expect(JSON.parse(localStorage.getItem('boards'))).toEqual(afterDelete);
  });

  it('creates columns, skips duplicate normalized keys, creates tasks, and updates tasks', async () => {
    await getBoards();

    const afterCol = await createColumn('b3', 'In Progress');
    expect(afterCol.find((b) => b.id === 'b3').lists.in_progress).toEqual({
      id: 'in_progress',
      name: 'In Progress',
      tasks: [],
    });

    const afterDupCol = await createColumn('b3', 'in progress');
    expect(
      Object.keys(afterDupCol.find((b) => b.id === 'b3').lists),
    ).toEqual(['in_progress']);

    const afterTask = await createTask({
      boardId: 'b3',
      addingColumn: 'in_progress',
      taskName: 'First Task',
    });
    const tasks = afterTask.find((b) => b.id === 'b3').lists.in_progress.tasks;
    expect(tasks).toHaveLength(1);
    expect(tasks[0].text).toBe('First Task');

    const reordered = [{ id: 't-new', text: 'Replaced Task' }];
    const afterUpdate = await updateTasks('b3', 'in_progress', reordered);
    expect(
      afterUpdate.find((b) => b.id === 'b3').lists.in_progress.tasks,
    ).toEqual(reordered);
    expect(
      JSON.parse(localStorage.getItem('boards')).find((b) => b.id === 'b3')
        .lists.in_progress.tasks,
    ).toEqual(reordered);
  });
});
