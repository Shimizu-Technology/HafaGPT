import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { BottomNav } from './BottomNav';

import { ImageModal } from './ImageModal';
import { UpgradePrompt } from './UpgradePrompt';
import { TTSDisclaimer } from './TTSDisclaimer';
import { ConversationSidebar } from './ConversationSidebar';

vi.mock('@clerk/clerk-react', () => ({
  useUser: () => ({ user: null }),
  SignedIn: () => null,
  SignedOut: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  SignInButton: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  UserButton: () => null,
}));

vi.mock('../hooks/useMe', () => ({ useMe: () => ({ data: undefined }) }));
vi.mock('../hooks/useSubscription', () => ({
  useSubscription: () => ({ isChristmasTheme: false, isNewYearTheme: false, isPremium: false }),
  usePromoStatus: () => ({ data: undefined }),
}));

function UpgradeHarness() {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setIsOpen(true)}>Open upgrade</button>
      {isOpen && <UpgradePrompt feature="chat" onClose={() => setIsOpen(false)} />}
    </>
  );
}

function ImageHarness() {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setIsOpen(true)}>Open image</button>
      {isOpen && <ImageModal imageUrl="https://example.com/photo.jpg" onClose={() => setIsOpen(false)} />}
    </>
  );
}

function SidebarHarness() {
  const [isOpen, setIsOpen] = useState(true);
  return (
    <ConversationSidebar
      conversations={[{ id: 'one', user_id: 'user-one', title: 'School phrases', created_at: '', updated_at: '', message_count: 2 }]}
      activeConversationId="one"
      onSelectConversation={vi.fn()}
      onNewConversation={vi.fn()}
      onDeleteConversation={vi.fn()}
      onRenameConversation={vi.fn().mockResolvedValue(undefined)}
      isOpen={isOpen}
      onToggle={() => setIsOpen(false)}
    />
  );
}

describe('shared navigation and modal accessibility', () => {
  it('marks the area you are in and keeps four named destinations', () => {
    render(<MemoryRouter initialEntries={['/vocabulary']}><BottomNav /></MemoryRouter>);
    const primary = screen.getByRole('navigation', { name: 'Primary' });
    expect(within(primary).getAllByRole('link')).toHaveLength(4);
    expect(screen.getByRole('link', { name: 'HåfaGPT home' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'My day' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: 'Dictionary' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Tutor' })).toHaveAttribute('href', '/chat');
  });

  it('puts theme and account controls beside the destinations, outside the Primary landmark', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('min-width: 40rem'), addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    render(<MemoryRouter initialEntries={['/']}><BottomNav /></MemoryRouter>);
    const primary = screen.getByRole('navigation', { name: 'Primary' });
    const theme = screen.getByRole('button', { name: 'Toggle theme' });
    expect(primary).not.toContainElement(theme);
    expect(await screen.findByRole('button', { name: 'Sign In' })).toBeInTheDocument();
    expect(within(primary).getAllByRole('link')).toHaveLength(4);
    vi.unstubAllGlobals();
  });

  it('says when the free messages are back, offers a story first and the plans last, and restores focus', async () => {
    render(<MemoryRouter><UpgradeHarness /></MemoryRouter>);
    const trigger = screen.getByRole('button', { name: 'Open upgrade' });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'That’s all for today' });
    expect(dialog).toHaveTextContent('You have used today’s 8 free messages to the tutor. You get 8 more at midnight, Guam time.');
    expect(within(dialog).getAllByRole('link').map(link => link.getAttribute('href'))).toEqual(['/stories', '/pricing']);
    expect(dialog).not.toHaveTextContent('$');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus());

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('labels image previews, traps them as dialogs, and restores the trigger', async () => {
    render(<ImageHarness />);
    const trigger = screen.getByRole('button', { name: 'Open image' });
    trigger.focus();
    fireEvent.click(trigger);

    expect(screen.getByRole('dialog', { name: 'Image preview' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Close image preview' })).toHaveFocus());

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('keeps the audio-quality disclosure available to keyboard learners', () => {
    render(<TTSDisclaimer />);
    const trigger = screen.getByRole('button', { name: 'About the voice' });
    trigger.focus();
    fireEvent.click(trigger);

    expect(screen.getByRole('note')).toHaveTextContent(/No fluent speaker has checked it yet/);
    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('keeps conversation selection and destructive confirmation keyboard accessible', async () => {
    render(<MemoryRouter><SidebarHarness /></MemoryRouter>);

    expect(screen.getByRole('dialog', { name: 'Conversations' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'School phrases' })).toHaveAttribute('aria-current', 'true');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Close sidebar' })).toHaveFocus());

    const actions = screen.getByRole('button', { name: 'Actions for School phrases' });
    fireEvent.click(actions);
    const deleteButton = screen.getByRole('button', { name: 'Delete' });
    deleteButton.focus();
    fireEvent.click(deleteButton);
    expect(screen.getByRole('alertdialog', { name: 'Delete conversation?' })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Conversations' })).toBeInTheDocument();
    expect(actions).toHaveFocus();
  });

  it('closes only the active sidebar layer and restores rename focus', async () => {
    render(<MemoryRouter><SidebarHarness /></MemoryRouter>);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Close sidebar' })).toHaveFocus());
    let actions = screen.getByRole('button', { name: 'Actions for School phrases' });
    fireEvent.click(actions);
    expect(screen.getByRole('group', { name: 'Actions for School phrases' })).toBeInTheDocument();
    fireEvent.keyDown(actions, { key: 'Escape' });
    expect(screen.queryByRole('group', { name: 'Actions for School phrases' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Conversations' })).toBeInTheDocument();
    fireEvent.click(actions);
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
    const input = screen.getByRole('textbox', { name: 'Rename School phrases' });
    fireEvent.keyDown(input, { key: 'Escape' });
    actions = screen.getByRole('button', { name: 'Actions for School phrases' });
    await waitFor(() => expect(actions).toHaveFocus());
    fireEvent.click(actions);
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
    const saveInput = screen.getByRole('textbox', { name: 'Rename School phrases' });
    fireEvent.change(saveInput, { target: { value: 'Updated school phrases' } });
    fireEvent.keyDown(saveInput, { key: 'Enter' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Actions for School phrases' })).toHaveFocus());
  });
});
