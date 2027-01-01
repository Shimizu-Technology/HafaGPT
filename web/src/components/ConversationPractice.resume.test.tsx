import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConversationPractice } from './ConversationPractice';

vi.mock('@clerk/clerk-react', () => ({ useAuth: () => ({ getToken: async () => 'practice-token' }), useUser: () => ({ isSignedIn: true, user: { id: 'practice-learner' } }) }));
vi.mock('./PronunciationButton', () => ({ PronunciationButton: () => null }));
vi.mock('./ContentTrustNote', () => ({ ContentTrustNote: () => <p>AI practice is not a proficiency grade.</p> }));
vi.mock('./TTSDisclaimer', () => ({ TTSDisclaimer: () => null }));

const KEY = 'hafagpt:practice:practice-learner:meeting-someone';
const DAY = 86_400_000;

function practice() {
  return render(<MemoryRouter initialEntries={['/practice/meeting-someone']}><Routes><Route path="/practice/:scenarioId" element={<ConversationPractice />} /></Routes></MemoryRouter>);
}

const reply = (over: object = {}) => new Response(JSON.stringify({ chamorro_response: 'Håfa Adai!', english_translation: 'Hello!',
  objective_evidence: [{ objective: 'Greet Maria properly', quote: 'Håfa Adai!', assisted: false }],
  objectives_completed: ['Greet Maria properly'], is_complete: false, final_score: null, ...over }));

/** What the page kept on the device before its look changed, with the line it wrote when an answer didn't arrive. */
const keep = (savedAt: number, draft: object = {}) => localStorage.setItem(KEY, JSON.stringify({ version: 1, savedAt, draft: {
  messages: [
    { id: '1', role: 'character', chamorro: 'Håfa Adai!', english: 'Hello!' },
    { id: '2', role: 'user', chamorro: 'Si Yu’us ma’åse’', hintUsed: true },
    { id: '3', role: 'character', chamorro: 'Buenas', english: 'Greetings', groundingStatus: 'ai_only', feedback: { suggestions: ['A suggestion'] } },
    { id: '4', role: 'system', chamorro: 'Your response was not sent. Try again.' },
  ],
  turnCount: 3, objectivesCompleted: ['Greet Maria properly'], isComplete: false,
  objectiveEvidence: [{ objective: 'Greet Maria properly', quote: 'Si Yu’us ma’åse’', assisted: true }], ...draft,
} }));

const field = () => screen.getByRole('textbox', { name: 'Conversation response' });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const start = async () => fireEvent.click(await screen.findByRole('button', { name: 'Start conversation' }));
const say = (text: string) => { fireEvent.change(field(), { target: { value: text } }); press('Send response'); };
const talk = () => within(screen.getByRole('log', { name: 'Conversation with Maria' }));

describe('a practice conversation', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  });

  it('keeps an answer that was not sent, says what AI noticed, and brings the recap back later', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(reply({ is_complete: true }));
    const first = practice();
    await start();
    say('Håfa Adai!');
    expect(await screen.findByRole('alert')).toHaveTextContent('Not sent. Try again.');
    expect(field()).toHaveValue('Håfa Adai!');
    expect(localStorage.getItem(KEY)).not.toContain('ot sent');
    press('Send response');
    expect(await screen.findByRole('heading', { name: '1 of 4 goals noticed' })).toHaveFocus();
    expect(screen.getByText('AI looks for the goals in what you wrote. It can miss one, or be wrong.')).toBeInTheDocument();
    expect(screen.getByText(/You wrote/)).toHaveTextContent('You wrote “Håfa Adai!”');
    expect(screen.getAllByRole('button', { name: /Practice this goal/ })).toHaveLength(3);
    const again = JSON.parse(fetchMock.mock.calls[1][1]!.body as string);
    expect(fetchMock.mock.calls[1][1]!.headers).toMatchObject({ Authorization: 'Bearer practice-token' });
    expect(again.conversation_history.filter((message: { role: string }) => message.role === 'user')).toHaveLength(0);
    await waitFor(() => expect(localStorage.getItem(KEY)).toContain('"isComplete":true'));
    first.unmount();

    practice();
    fireEvent.click(await screen.findByRole('button', { name: 'See it again' }));
    expect(screen.getByRole('heading', { name: '1 of 4 goals noticed' })).toHaveFocus();
    press('Review conversation and suggestions');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(document.activeElement).toHaveTextContent('Maria');
    press('Back to recap');
    press('Practice this goal: Introduce yourself (name)');
    expect(screen.getByText('Introduce yourself (name)').parentElement).toHaveTextContent('Next goal: Introduce yourself (name)');
    expect(field()).toBeEnabled();
  });

  it('counts only the goal that was practiced on its own', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(reply({ objective_evidence: [] }));
    keep(Date.now() - DAY, { isComplete: true });
    practice();
    fireEvent.click(await screen.findByRole('button', { name: 'See it again' }));
    press('Practice this goal: Introduce yourself (name)');
    say('Håfa');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Finish' })).toBeEnabled());
    expect(JSON.parse(fetchMock.mock.calls[0][1]!.body as string).scenario_context.objectives).toEqual(['Introduce yourself (name)']);
    press('Finish');
    expect(screen.getByRole('heading', { name: '0 of 1 goal noticed' })).toBeInTheDocument();
  });

  it.each([['a phone', false], ['a computer', true]])('starts at the message on a phone and in the field on a computer: %s', async (_, computer) => {
    vi.stubGlobal('matchMedia', vi.fn((query: string) => ({ matches: computer && query.includes('fine') && query.includes('hover'), addEventListener: vi.fn(), removeEventListener: vi.fn() })));
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(reply({ chamorro_response: 'Buenas', english_translation: 'Greetings' }));
    /** On a computer the newest message describes the field, so a screen reader says it with the field. */
    const startsAt = (text: string) => {
      const message = talk().getByText(text).closest('[data-from]');
      expect(computer ? field() : message).toHaveFocus();
      expect(field()).toHaveAccessibleDescription(expect.stringContaining(text));
    };
    const first = practice();
    await start();
    startsAt('Hello! Beautiful day today, right? Who are you?');
    say('Håfa Adai!');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Finish' })).toBeEnabled());
    expect(document.activeElement === field()).toBe(computer);
    expect(field()).toHaveAccessibleDescription(expect.stringContaining('Greetings'));
    first.unmount();

    practice();
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    startsAt('Greetings');
    press('Finish');
    press('Practice this goal: Introduce yourself (name)');
    startsAt('Hello! Beautiful day today, right? Who are you?');
  });

  it('puts a phrase in the field, and says so with the answer', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(reply());
    practice();
    await start();
    const [phrase] = within(screen.getByRole('list', { name: 'Phrases that help' })).getAllByRole('button');
    fireEvent.click(phrase);
    expect(field()).not.toHaveValue('');
    press('Send response');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse(fetchMock.mock.calls[0][1]!.body as string).hint_used).toBe(true);
  });

  it('waits with Finish until the answer on its way is there', async () => {
    let arrive!: (response: Response) => void;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise(resolve => { arrive = resolve; }));
    practice();
    await start();
    expect(screen.getByRole('button', { name: 'Finish' })).toBeDisabled();
    say('Håfa Adai!');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: 'Finish' })).toBeDisabled();
    press('Finish');
    expect(screen.getByText('Maria is typing…')).toBeInTheDocument();
    fireEvent.submit(field().closest('form')!);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // Half a turn isn't kept: opening it again would show an answer that nobody replied to.
    expect(localStorage.getItem(KEY)).not.toContain('"user"');
    await act(async () => arrive(reply()));
    press('Finish');
    expect(screen.getByRole('heading', { name: '1 of 4 goals noticed' })).toBeInTheDocument();
    await waitFor(() => expect(localStorage.getItem(KEY)).toContain('"isComplete":true'));
  });

  it('opens and finishes a conversation that was saved before the look changed', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(reply({ objective_evidence: [{ objective: 'Introduce yourself (name)', quote: 'Si Maria yu’', assisted: false }] }));
    keep(Date.now() - 6 * DAY);
    practice();
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(screen.getByText('Greetings').closest('[data-from]')).toHaveFocus();
    expect(talk().getByText('A suggestion')).toBeInTheDocument();
    expect(screen.queryByText(/not sent/i)).not.toBeInTheDocument();
    say('Si Maria yu’');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const sent = JSON.parse(fetchMock.mock.calls[0][1]!.body as string);
    expect(sent.turn_count).toBe(3);
    expect(sent.conversation_history.map((message: { role: string }) => message.role)).toEqual(['character', 'user', 'character']);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Finish' })).toBeEnabled());
    press('Finish');
    expect(screen.getByRole('heading', { name: '2 of 4 goals noticed' })).toBeInTheDocument();
    expect(screen.getByText(/with a phrase from the list/)).toHaveTextContent('Si Yu’us ma’åse’');
  });

  it('does not offer a conversation that is older than 7 days', async () => {
    keep(Date.now() - 7 * DAY - 60_000);
    practice();
    expect(await screen.findByRole('button', { name: 'Start conversation' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument();
    expect(screen.queryByText(/saved on this device/)).not.toBeInTheDocument();
  });

  it('goes back to the scene for another try, at its name', async () => {
    keep(Date.now(), { isComplete: true });
    practice();
    fireEvent.click(await screen.findByRole('button', { name: 'See it again' }));
    press('Try again');
    expect(screen.getByRole('heading', { level: 1, name: 'Meeting Someone New' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Start conversation' })).toBeInTheDocument();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('keeps the earlier conversation until the new one has an answer', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('offline')).mockResolvedValue(reply());
    keep(Date.now());
    const first = practice();
    fireEvent.click(await screen.findByRole('button', { name: 'Start new' }));
    expect(screen.getByText('Your earlier conversation stays saved until you answer here.')).toBeInTheDocument();
    say('Håfa Adai!');
    await screen.findByRole('alert'); // An answer that didn't arrive replaces nothing either
    expect(localStorage.getItem(KEY)).toContain('A suggestion');
    first.unmount();

    practice();
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(talk().getByText('A suggestion')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    press('Practice this goal: Introduce yourself (name)');
    expect(localStorage.getItem(KEY)).toContain('A suggestion');
    say('Håfa Adai!');
    await waitFor(() => expect(localStorage.getItem(KEY)).not.toContain('A suggestion'));
    expect(screen.getByText('Saved on this device for 7 days.')).toBeInTheDocument();
  });

  it('sends once for two submits in the same moment', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => reply());
    practice();
    await start();
    fireEvent.change(field(), { target: { value: 'Håfa Adai!' } });
    const form = field().closest('form')!;
    await act(async () => { for (let i = 0; i < 2; i++) form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Finish' })).toBeEnabled());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    say('Buenas'); // And the next answer goes out as always
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it('says when the one goal that is practiced was noticed', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(reply({ objective_evidence: [{ objective: 'Introduce yourself (name)', quote: 'Si Maria yu’', assisted: false }] }));
    keep(Date.now(), { isComplete: true });
    practice();
    fireEvent.click(await screen.findByRole('button', { name: 'See it again' }));
    press('Practice this goal: Introduce yourself (name)');
    say('Si Maria yu’');
    expect(await screen.findByText('Goal noticed. Finish when you like.')).toBeInTheDocument();
    expect(screen.queryByText(/Next goal/)).not.toBeInTheDocument();
  });

  it('says when this device cannot keep the conversation', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
    practice();
    await start();
    expect(await screen.findByText(/can’t save the conversation/)).toBeInTheDocument();
  });
});
