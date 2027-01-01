import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Message } from './Message';

const originalExecCommand = Object.getOwnPropertyDescriptor(document, 'execCommand');
afterEach(() => {
  if (originalExecCommand) Object.defineProperty(document, 'execCommand', originalExecCommand);
  else Reflect.deleteProperty(document, 'execCommand');
});

vi.mock('@clerk/clerk-react', () => ({
  useAuth: () => ({ getToken: vi.fn() }),
}));

vi.mock('../hooks/useSpeech', () => ({
  useSpeech: () => ({
    speak: vi.fn(),
    stop: vi.fn(),
    extractChamorroText: (content: string) => content,
    isSpeaking: false,
    isSupported: false,
  }),
}));

describe('Message evidence disclosure', () => {
  it('makes reference context readable without a hover tooltip', () => {
    render(<Message role="assistant" content="Referenced answer" sources={[
      { name: 'Linked reference', page: null, url: 'https://example.com/reference', locator: 'Section 2', content_role: 'lexical evidence', region: 'Guam', temporal_scope: 'Current' },
      { name: 'Local reference', page: null, locator: 'Entry 4', region: 'Guam' },
    ]} />);
    fireEvent.click(document.querySelector('button[aria-expanded]')!);
    expect(screen.getByText('Section 2 • lexical evidence • Guam • Current')).toBeVisible();
    expect(screen.getByText('Entry 4 • Guam')).toBeVisible();
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('states that references are attached without validating every claim', () => {
    render(
      <Message
        role="assistant"
        content="Tronkon håyu means tree."
        sources={[{ name: 'Chamoru.info dictionary', page: null }]}
      />,
    );

    fireEvent.click(document.querySelector('button[aria-expanded]')!);
    expect(
      screen.getByRole('note', { name: 'Answer evidence: References attached' }),
    ).toHaveTextContent('They may support only parts of this answer.');
  });

  it('says plainly when web results, not the dictionary, informed an answer', () => {
    render(<Message role="assistant" content="Current answer" used_web_search />);

    expect(
      screen.getByRole('note', { name: 'Answer evidence: No dictionary reference for this answer' }),
    ).toHaveTextContent('Current web results were used.');
  });

  it('shows a visible, neutral line for an answer with no references, without a disclosure', () => {
    const { container } = render(<Message role="assistant" content="Possible answer" />);

    expect(
      screen.getByRole('note', { name: 'Answer evidence: No dictionary reference for this answer' }),
    ).toHaveTextContent('No dictionary reference for this answer. Check important claims against the original material.');
    expect(container.querySelector('button[aria-expanded]')).toBeNull();
    expect(container.querySelector('.lucide-sparkles')).toBeNull();
    expect(container.querySelector('.lucide-info')).not.toBeNull();
  });

  it('names dictionary references in the evidence line and lists each work once', () => {
    render(<Message role="assistant" content="Answer" sources={[
      { name: 'Revised dictionary', source_id: 'local_revised_dictionary_snapshot', page: 12, content_role: 'reviewed_lexicon' },
      { name: 'Revised dictionary', source_id: 'local_revised_dictionary_snapshot', page: 40, content_role: 'reviewed_lexicon' },
      { name: 'Chamoru.info', source_id: 'chamoru_info_dictionary', page: null, content_role: 'lexical_reference' },
    ]} />);
    const line = screen.getByRole('button', { name: 'From the dictionary: Revised Chamorro dictionary and Chamoru.info dictionary' });
    expect(line).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(line);
    expect(screen.getAllByText(/^Revised Chamorro dictionary/)).toHaveLength(1);
    expect(screen.getByText('Revised Chamorro dictionary (pp. 12, 40)')).toBeVisible();
    expect(screen.getByText('Dictionary')).toBeVisible();
    expect(screen.queryByText(/lexical/i)).not.toBeInTheDocument();
  });

  it('collapses repeated passages of one book into a single source entry', () => {
    const chung = { name: 'Chamorro Grammar by Sandra Chung', page: null };
    render(<Message role="assistant" content="Answer" sources={[chung, chung, chung, chung]} />);
    const line = screen.getByRole('button', { name: 'From references: Chamorro Grammar by Sandra Chung' });
    fireEvent.click(line);
    expect(screen.getAllByText('Chamorro Grammar by Sandra Chung')).toHaveLength(1);
  });
});

describe('streaming Markdown identity', () => {
  it('preserves existing paragraph and table nodes through chunks and completion', () => {
    const content = 'Read this paragraph while the answer continues.\n\n| Item | Translation |\n| --- | --- |\n| 1 | First item |\n';
    const { rerender } = render(<Message role="assistant" content={content} isStreaming />);
    const paragraph = screen.getByText('Read this paragraph while the answer continues.');
    const table = screen.getByRole('table');
    const firstCell = screen.getByRole('cell', { name: 'First item' });
    rerender(<Message role="assistant" content={`${content}| 2 | Second item |\n\nMore explanation.`} isStreaming />);
    expect(screen.getByText('Read this paragraph while the answer continues.')).toBe(paragraph);
    expect(screen.getByRole('table')).toBe(table);
    expect(screen.getByRole('cell', { name: 'First item' })).toBe(firstCell);
    rerender(<Message role="assistant" content={`${content}| 2 | Second item |\n\nMore explanation.`} isStreaming={false} response_time={4} />);
    expect(screen.getByRole('table')).toBe(table);
    expect(paragraph.isConnected).toBe(true);
  });
});


describe('message actions', () => {
  it('has one Copy action and one disclosure without internal badges or latency', () => {
    const { container } = render(<Message role="assistant" content="Answer" used_rag used_web_search response_time={2.5}
      sources={[{ name: 'Dictionary', page: 3, url: 'https://example.com/reference' }]} />);
    expect(screen.getAllByRole('button', { name: 'Copy message' })).toHaveLength(1);
    const disclosure = container.querySelectorAll('button[aria-expanded]');
    expect(disclosure).toHaveLength(1);
    expect(disclosure[0]).toHaveTextContent('From references: Dictionary');
    expect(disclosure[0]).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('KB')).not.toBeInTheDocument();
    expect(screen.queryByText('Web Search')).not.toBeInTheDocument();
    expect(screen.queryByText('2.50s')).not.toBeInTheDocument();
    fireEvent.click(disclosure[0]);
    expect(disclosure[0]).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'Dictionary (p. 3)' })).toHaveAttribute('href', 'https://example.com/reference');
  });

  it('reports failed copying instead of claiming success and restores focus', async () => {
    Object.defineProperty(document, 'execCommand', { configurable: true, value: vi.fn(() => false) });
    render(<Message role="assistant" content="Answer" />);
    const copy = screen.getByRole('button', { name: 'Copy message' });
    copy.focus();
    fireEvent.click(copy);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not copy this message.');
    expect(screen.queryByRole('button', { name: 'Message copied' })).not.toBeInTheDocument();
    expect(copy).toHaveFocus();
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('confirms success only when the browser reports successful copying', async () => {
    Object.defineProperty(document, 'execCommand', { configurable: true, value: vi.fn(() => true) });
    render(<Message role="user" content="Question" />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy message' }));
    expect(await screen.findByRole('button', { name: 'Message copied' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});


describe('edit acceptance', () => {
  it('retains the edit on rejection and closes only after an accepted update', async () => {
    const onEdit = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    render(<Message role="user" content="Original question" canEdit onEdit={onEdit} messageIndex={2} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit message' }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Keep this edited question' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Save & regenerate' })));
    expect(screen.getByRole('textbox')).toHaveValue('Keep this edited question');
    expect(screen.getByRole('alert')).toHaveTextContent('Your edit is still here.');
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Save & regenerate' })));
    expect(onEdit.mock.calls).toEqual([['Keep this edited question', 2], ['Keep this edited question', 2]]);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
  it('blocks repeated submission while awaiting the mutation and keeps a thrown failure editable', async () => {
    let reject!: (reason: Error) => void;
    const onEdit = vi.fn(() => new Promise<boolean>((_resolve, failure) => { reject = failure; }));
    render(<Message role="user" content="Original question" canEdit onEdit={onEdit} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit message' }));
    const textbox = screen.getByRole('textbox');
    fireEvent.change(textbox, { target: { value: 'Edited question' } });
    fireEvent.keyDown(textbox, { key: 'Enter' });
    fireEvent.keyDown(textbox, { key: 'Enter' });
    expect(onEdit).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Updating…' })).toBeDisabled();
    expect(textbox).toHaveAttribute('readonly');
    await act(async () => reject(new Error('offline')));
    expect(textbox).toHaveValue('Edited question');
    expect(textbox).not.toHaveAttribute('readonly');
    expect(screen.getByRole('alert')).toHaveTextContent('Could not update this message.');
  });
});


it('identifies unavailable files and asks before regenerating without them', async () => {
  const onEdit = vi.fn().mockResolvedValue(true);
  render(<Message role="user" content="Original" canEdit onEdit={onEdit} messageIndex={1} unavailableAttachments={['old-note.txt']} />);
  fireEvent.click(screen.getByRole('button', { name: 'Edit message' }));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Updated' } });
  expect(screen.getByRole('alert')).toHaveTextContent('old-note.txt');
  expect(onEdit).not.toHaveBeenCalled();
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Regenerate without these attachments' })));
  expect(onEdit).toHaveBeenCalledWith('Updated', 1, true);
});

it('keeps a later edit failure visible alongside an unavailable-file warning', async () => {
  const onEdit = vi.fn().mockResolvedValue(false);
  render(<Message role="user" content="Original" canEdit onEdit={onEdit} unavailableAttachments={['old-note.txt']} />);
  fireEvent.click(screen.getByRole('button', { name: 'Edit message' }));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Keep my edit' } });
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Regenerate without these attachments' })));
  expect(screen.getByRole('textbox')).toHaveValue('Keep my edit');
  const alerts = screen.getAllByRole('alert').map(element => element.textContent);
  expect(alerts.some(text => text?.includes('Your edit is still here.'))).toBe(true);
  expect(alerts.some(text => text?.includes('old-note.txt'))).toBe(true);
});


describe('attached image preview controls', () => {
  it.each(['files', 'legacy'] as const)('opens the correct %s image through a named control', kind => {
    const url = 'https://example.com/qa-image.png';
    const onImageClick = vi.fn();
    render(<Message role="user" content="Attached QA image" onImageClick={onImageClick}
      {...(kind === 'files' ? { file_urls: [{ url, filename: 'qa-image.png', type: 'image' as const }] } : { imageUrl: url })} />);
    fireEvent.click(screen.getByRole('button', { name: kind === 'files' ? 'Open image: qa-image.png' : 'Open uploaded image' }));
    expect(onImageClick).toHaveBeenCalledWith(url);
  });

  it('does not expose an enabled preview action when the viewer is read-only', () => {
    render(<Message role="user" content="Read-only image" imageUrl="https://example.com/qa-image.png" />);
    expect(screen.getByRole('button', { name: 'Open uploaded image' })).toBeDisabled();
    expect(screen.getByRole('img', { name: 'Uploaded content' })).toBeInTheDocument();
  });
});


describe('edit failure while a dialog is open', () => {
  it.each(['declined', 'rejected'] as const)('keeps dialog focus when an edit is %s', async outcome => {
    let resolve!: (value: boolean) => void;
    let reject!: (error: Error) => void;
    const pending = new Promise<boolean>((accepted, failed) => { resolve = accepted; reject = failed; });
    function Harness() {
      const [open, setOpen] = useState(false);
      return <>
        <Message role="user" content="Original question" canEdit onEdit={() => { setOpen(true); return pending; }} />
        {open && <div role="dialog" aria-modal="true"><button autoFocus>Close preview</button></div>}
      </>;
    }
    const frame = vi.spyOn(globalThis, 'requestAnimationFrame').mockReturnValue(1);
    try {
      render(<Harness />);
      fireEvent.click(screen.getByRole('button', { name: 'Edit message' }));
      fireEvent.change(screen.getByRole('textbox', { name: 'Edit message text' }), { target: { value: 'Retain this edited question' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save & regenerate' }));
      const close = screen.getByRole('button', { name: 'Close preview' });
      expect(close).toHaveFocus();
      await act(async () => {
        if (outcome === 'declined') resolve(false);
        else reject(new Error('Controlled failure'));
      });
      const recover = frame.mock.calls[frame.mock.calls.length - 1]?.[0];
      expect(recover).toBeDefined();
      act(() => recover!(0));
      expect(close).toHaveFocus();
      expect(screen.getByRole('textbox', { name: 'Edit message text' })).toHaveValue('Retain this edited question');
      expect(screen.getByText('Could not update this message. Your edit is still here.')).toBeInTheDocument();
    } finally { frame.mockRestore(); }
  });
});


describe('reply motion', () => {
  it('fades in only messages that arrive during this visit', () => {
    const { container, rerender } = render(<Message role="assistant" content="Loaded from history" />);
    expect(container.firstElementChild).not.toHaveClass('animate-fade-in');
    rerender(<Message role="assistant" content="Loaded from history" animateIn />);
    expect(container.firstElementChild).not.toHaveClass('animate-fade-in');
    const fresh = render(<Message role="user" content="Just sent" animateIn />);
    expect(fresh.container.firstElementChild).toHaveClass('animate-fade-in');
  });

  it('waits with a steady status and no bounce or pulsing text', () => {
    const { container } = render(<Message role="assistant" content="" isStreaming statusText="Checking the dictionary…" />);
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Checking the dictionary…');
    expect(status.className).not.toMatch(/pulse|bounce/);
    expect(container.innerHTML).not.toMatch(/bounce/);
    expect(container.querySelectorAll('.thinking-dot')).toHaveLength(3);
  });

  it('shows no streaming cursor once words are arriving', () => {
    const { container } = render(<Message role="assistant" content="Partial answer" isStreaming />);
    expect(container.innerHTML).not.toMatch(/animate-pulse/);
  });
});
