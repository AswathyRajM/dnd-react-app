import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../../App';
import { initialBoards } from '../../util/boardHelpers';

function renderApp(initialEntries = ['/boards']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <App />
    </MemoryRouter>,
  );
}

describe('BoardsPage (/boards)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('seeds localStorage with initialBoards and renders board summaries', async () => {
    renderApp(['/boards']);

    expect(screen.getByRole('heading', { name: 'Boards' })).toBeInTheDocument();
    expect(await screen.findByText('Personal Tasks')).toBeInTheDocument();
    expect(screen.getByText('Work Sprint')).toBeInTheDocument();
    expect(screen.getByText('Fresh Ideas')).toBeInTheDocument();

    const stored = JSON.parse(localStorage.getItem('boards'));
    expect(stored).toHaveLength(initialBoards.length);
  });

  it('creates a new board and ignores empty/whitespace-only names', async () => {
    const user = userEvent.setup();
    renderApp(['/boards']);
    await screen.findByText('Personal Tasks');

    const input = screen.getByPlaceholderText('New board name...');
    const createBtn = screen.getByRole('button', { name: 'Create' });

    await user.type(input, '   ');
    await user.click(createBtn);
    expect(JSON.parse(localStorage.getItem('boards'))).toHaveLength(
      initialBoards.length,
    );

    await user.clear(input);
    await user.type(input, '  Sprint Planning  ');
    await user.click(createBtn);

    expect(screen.getByText('Sprint Planning')).toBeInTheDocument();
    expect(input).toHaveValue('');

    const stored = JSON.parse(localStorage.getItem('boards'));
    expect(stored[0].name).toBe('Sprint Planning');
  });

  it('edits a board name inline, supports cancel, and ignores empty names', async () => {
    const user = userEvent.setup();
    renderApp(['/boards']);

    const card = (await screen.findByText('Fresh Ideas')).closest('.board_card');
    const [editIcon] = card.querySelectorAll('.icon_btn');

    await user.click(editIcon);
    const editInput = within(card).getByDisplayValue('Fresh Ideas');

    // Cancel discards changes
    await user.clear(editInput);
    await user.type(editInput, 'Cancelled Name');
    const [, cancelIcon] = card.querySelectorAll('.icon_btn');
    await user.click(cancelIcon);
    expect(screen.getByText('Fresh Ideas')).toBeInTheDocument();
    expect(screen.queryByText('Cancelled Name')).not.toBeInTheDocument();

    // Empty name does not save
    await user.click(card.querySelectorAll('.icon_btn')[0]);
    const editInput2 = within(card).getByDisplayValue('Fresh Ideas');
    await user.clear(editInput2);
    await user.type(editInput2, '   ');
    await user.click(card.querySelector('.secondary_btn'));
    expect(card.querySelector('input')).toBeInTheDocument();

    // Valid name saves
    await user.clear(editInput2);
    await user.type(editInput2, '  Renamed Ideas  ');
    await user.click(card.querySelector('.secondary_btn'));
    expect(screen.getByText('Renamed Ideas')).toBeInTheDocument();
  });

  it('deletes a board after confirmation and shows empty state when none remain', async () => {
    const user = userEvent.setup();
    renderApp(['/boards']);

    // Cancel delete keeps board
    const freshCard = (await screen.findByText('Fresh Ideas')).closest(
      '.board_card',
    );
    await user.click(freshCard.querySelector('.delete_btn'));
    expect(
      screen.getByText('Are you sure you want to delete this board?'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Fresh Ideas')).toBeInTheDocument();

    // Delete all boards
    for (const board of initialBoards) {
      const card = screen
        .getByText(board.name.trim())
        .closest('.board_card');
      await user.click(card.querySelector('.delete_btn'));
      await user.click(screen.getByRole('button', { name: 'Delete' }));
    }

    expect(screen.getByText('No boards to show')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('boards'))).toEqual([]);
  });

  it('navigates to board details when clicking a board card', async () => {
    const user = userEvent.setup();
    renderApp(['/boards']);

    await user.click(
      (await screen.findByText('Personal Tasks')).closest('.board_card'),
    );

    expect(
      await screen.findByRole('heading', { name: 'Personal Tasks' }),
    ).toBeInTheDocument();
    expect(screen.getByText('To Do')).toBeInTheDocument();
  });

  it('persists created, renamed, and deleted boards across a reload', async () => {
    const user = userEvent.setup();
    const { unmount } = renderApp(['/boards']);
    await screen.findByText('Fresh Ideas');

    // Create
    await user.type(
      screen.getByPlaceholderText('New board name...'),
      'Persisted Board',
    );
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Rename
    const freshCard = screen.getByText('Fresh Ideas').closest('.board_card');
    await user.click(freshCard.querySelectorAll('.icon_btn')[0]);
    const editInput = within(freshCard).getByDisplayValue('Fresh Ideas');
    await user.clear(editInput);
    await user.type(editInput, 'Updated Ideas');
    await user.click(freshCard.querySelector('.secondary_btn'));

    // Delete
    const sprintCard = screen.getByText('Work Sprint').closest('.board_card');
    await user.click(sprintCard.querySelector('.delete_btn'));
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    // Simulate reload
    unmount();
    renderApp(['/boards']);

    expect(await screen.findByText('Persisted Board')).toBeInTheDocument();
    expect(screen.getByText('Updated Ideas')).toBeInTheDocument();
    expect(screen.queryByText('Work Sprint')).not.toBeInTheDocument();
  });
});
