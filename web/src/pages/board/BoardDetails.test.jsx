import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App';

function renderApp(initialEntries = ['/boards/b1']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <App />
    </MemoryRouter>,
  );
}

describe('BoardDetailsPage (/boards/:boardId)', () => {
  let originalElementFromPoint;
  let originalSetPointerCapture;

  beforeEach(() => {
    localStorage.clear();
    originalElementFromPoint = document.elementFromPoint;
    originalSetPointerCapture = Element.prototype.setPointerCapture;
    Element.prototype.setPointerCapture = vi.fn();
  });

  afterEach(() => {
    document.elementFromPoint = originalElementFromPoint;
    Element.prototype.setPointerCapture = originalSetPointerCapture;
  });

  it('shows Board not found for an invalid boardId and navigates back to /boards', async () => {
    const user = userEvent.setup();
    renderApp(['/boards/non-existent']);

    expect(screen.getByText('Board not found')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to Boards' }));
    expect(screen.getByRole('heading', { name: 'Boards' })).toBeInTheDocument();
  });

  it('navigates back to /boards via the Back button', async () => {
    const user = userEvent.setup();
    renderApp(['/boards/b1']);

    await user.click(await screen.findByRole('button', { name: 'Back' }));
    expect(screen.getByRole('heading', { name: 'Boards' })).toBeInTheDocument();
  });

  it('creates a new column and ignores empty or duplicate-key columns', async () => {
    const user = userEvent.setup();
    renderApp(['/boards/b1']);

    const input = await screen.findByPlaceholderText('Enter new column name');
    const createBtn = screen.getByRole('button', { name: 'Create' });

    // Empty input ignored
    await user.type(input, '   ');
    await user.click(createBtn);

    // Duplicate normalized key ("todo" already exists) ignored
    await user.clear(input);
    await user.type(input, 'ToDo');
    await user.click(createBtn);
    expect(screen.queryByRole('heading', { name: 'ToDo' })).not.toBeInTheDocument();

    // Valid new column
    await user.clear(input);
    await user.type(input, 'In Review');
    await user.click(createBtn);

    expect(
      screen.getByRole('heading', { name: 'In Review' }),
    ).toBeInTheDocument();
    expect(input).toHaveValue('');
  });

  it('creates a new task in a column via the dialog and ignores empty/cancelled input', async () => {
    const user = userEvent.setup();
    renderApp(['/boards/b1']);
    await screen.findByText('To Do');

    const todoCol = document.querySelector('[data-col="todo"]');
    const addBtn = todoCol.querySelector('.icon_btn');

    // Cancel does not add
    await user.click(addBtn);
    expect(screen.getByText('Create New Item')).toBeInTheDocument();
    const dialogBox = document.querySelector('.dialog_box');
    await user.type(
      screen.getByPlaceholderText('Enter new item name'),
      'Cancelled Task',
    );
    await user.click(within(dialogBox).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText('Cancelled Task')).not.toBeInTheDocument();

    // Empty input does not submit
    await user.click(addBtn);
    await user.type(screen.getByPlaceholderText('Enter new item name'), '   ');
    await user.click(
      within(document.querySelector('.dialog_box')).getByRole('button', {
        name: 'Create',
      }),
    );
    expect(screen.getByText('Create New Item')).toBeInTheDocument();

    // Valid task creates item
    const textarea = screen.getByPlaceholderText('Enter new item name');
    await user.clear(textarea);
    await user.type(textarea, '  Write Vitest tests  ');
    await user.click(
      within(document.querySelector('.dialog_box')).getByRole('button', {
        name: 'Create',
      }),
    );

    expect(
      within(todoCol).getByText('Write Vitest tests'),
    ).toBeInTheDocument();
  });

  it('reorders a task within the same column via pointer drag and drop', async () => {
    renderApp(['/boards/b1']);
    await screen.findByText('To Do');

    const boardLists = document.querySelector('.board_lists');
    const todoCol = document.querySelector('[data-col="todo"]');
    const cardsBefore = within(todoCol).getAllByText(/./, {
      selector: '.card',
    });
    const thirdCardText = cardsBefore[2].textContent;
    const firstCard = cardsBefore[0];
    const thirdCard = cardsBefore[2];

    document.elementFromPoint = vi.fn(() => firstCard);

    fireEvent.pointerDown(thirdCard, {
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
      clientX: 10,
      clientY: 100,
    });
    fireEvent.pointerMove(boardLists, {
      pointerId: 1,
      clientX: 10,
      clientY: 10,
    });
    fireEvent.pointerUp(boardLists, { pointerId: 1 });

    await vi.waitFor(() => {
      const updated = within(todoCol).getAllByText(/./, {
        selector: '.card',
      });
      expect(updated[0].textContent).toBe(thirdCardText);
    });
  });

  it('moves a task to another column via pointer drag and drop', async () => {
    renderApp(['/boards/b1']);
    await screen.findByText('To Do');

    const boardLists = document.querySelector('.board_lists');
    const todoCol = document.querySelector('[data-col="todo"]');
    const doingCol = document.querySelector('[data-col="doing"]');

    const sourceCard = todoCol.querySelector('[data-index="0"]');
    const movedText = sourceCard.textContent;
    const targetCard = doingCol.querySelector('[data-index="0"]');

    document.elementFromPoint = vi.fn(() => targetCard);

    fireEvent.pointerDown(sourceCard, {
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
      clientX: 10,
      clientY: 10,
    });
    fireEvent.pointerMove(boardLists, {
      pointerId: 1,
      clientX: 350,
      clientY: 10,
    });
    fireEvent.pointerUp(boardLists, { pointerId: 1 });

    await vi.waitFor(() => {
      expect(
        within(todoCol).queryByText(movedText.trim()),
      ).not.toBeInTheDocument();
      const doingCards = within(doingCol).getAllByText(/./, {
        selector: '.card',
      });
      expect(doingCards[0].textContent).toBe(movedText);
    });
  });

  it('persists created columns, created tasks, and moved tasks across a reload', async () => {
    const user = userEvent.setup();
    const { unmount } = renderApp(['/boards/b1']);

    // Create column
    await user.type(
      await screen.findByPlaceholderText('Enter new column name'),
      'Blocked',
    );
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Create task in new column
    const blockedCol = document.querySelector('[data-col="blocked"]');
    await user.click(blockedCol.querySelector('.icon_btn'));
    await user.type(
      screen.getByPlaceholderText('Enter new item name'),
      'Waiting on API',
    );
    await user.click(
      within(document.querySelector('.dialog_box')).getByRole('button', {
        name: 'Create',
      }),
    );

    // Move first task from todo to doing
    const boardLists = document.querySelector('.board_lists');
    const todoCol = document.querySelector('[data-col="todo"]');
    const doingCol = document.querySelector('[data-col="doing"]');
    const sourceCard = todoCol.querySelector('[data-index="0"]');
    const movedText = sourceCard.textContent;
    const targetCard = doingCol.querySelector('[data-index="0"]');

    document.elementFromPoint = vi.fn(() => targetCard);
    fireEvent.pointerDown(sourceCard, {
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
      clientX: 10,
      clientY: 10,
    });
    fireEvent.pointerMove(boardLists, {
      pointerId: 1,
      clientX: 350,
      clientY: 10,
    });
    fireEvent.pointerUp(boardLists, { pointerId: 1 });

    // Simulate reload
    unmount();
    renderApp(['/boards/b1']);

    expect(
      await screen.findByRole('heading', { name: 'Blocked' }),
    ).toBeInTheDocument();
    const reloadedBlocked = document.querySelector('[data-col="blocked"]');
    expect(
      within(reloadedBlocked).getByText('Waiting on API'),
    ).toBeInTheDocument();

    const reloadedTodo = document.querySelector('[data-col="todo"]');
    const reloadedDoing = document.querySelector('[data-col="doing"]');
    expect(
      within(reloadedTodo).queryByText(movedText.trim()),
    ).not.toBeInTheDocument();
    expect(
      within(reloadedDoing).getByText(movedText.trim()),
    ).toBeInTheDocument();
  });
});
