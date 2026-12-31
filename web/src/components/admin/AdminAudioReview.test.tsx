import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminAudioReview } from "./AdminAudioReview";
const clerk = vi.hoisted(() => ({ getToken: async (): Promise<string> => "test-token" }));
vi.mock("@clerk/clerk-react", () => ({ useAuth: () => ({ getToken: () => clerk.getToken() }) }));
vi.mock("./AdminLayout", () => ({
  AdminLayout: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));
let candidates: Record<string, unknown>[];
const calls: { path: string; body: Record<string, unknown> }[] = [];
const word = {
  chamorro: "Håfa",
  english: "What",
  tier: "1",
  status: "needs_review",
  url: "https://example.com/audio.mp3",
};
beforeEach(() => {
  candidates = [];
  calls.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(init.body as string) : {};
      calls.push({ path: url, body });
      if (url.endsWith("/regenerate")) {
        candidates = [
          {
            id: "candidate-1",
            word: word.chamorro,
            provider: "elevenlabs",
            model: "eleven_v4",
            input_mode: body.input_mode,
            input_text: body.pronunciation || word.chamorro,
            created_at: "2026-10-08T00:00:00Z",
            status: "pending",
            published: false,
          },
        ];
        return Response.json({ candidate: candidates[0] });
      }
      if (url.endsWith("/review")) {
        candidates[0] = { ...candidates[0], ...body, status: "approved" };
        return Response.json({ candidate: candidates[0] });
      }
      if (url.endsWith("/publish")) {
        candidates[0].published = true;
        return Response.json({ success: true });
      }
      if (url.endsWith("/candidates")) return Response.json({ candidates });
      return Response.json({
        words: [word],
        stats: { total: 1, approved: 0 },
        config: {
          default_model: "eleven_v4",
          voice_id: "voice",
          can_record: true,
          models: [
            { id: "eleven_v4", label: "Eleven v4", provider: "elevenlabs" },
            { id: "eleven_multilingual_v2", label: "Eleven Multilingual v2", provider: "elevenlabs" },
          ],
        },
      });
    })
  );
});
function mount() {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}
    >
      <AdminAudioReview />
    </QueryClientProvider>
  );
}
it("creates a private IPA candidate, requires named review, then explicitly publishes", async () => {
  mount();
  fireEvent.click(await screen.findByRole("button", { name: /Håfa What/ }));
  fireEvent.change(screen.getByLabelText("Pronunciation input"), { target: { value: "ipa" } });
  fireEvent.change(screen.getByLabelText("IPA transcription"), { target: { value: "verified IPA test fixture" } });
  fireEvent.click(screen.getByRole("button", { name: "Generate candidate" }));
  await screen.findByRole("button", { name: "Review this candidate" });
  expect(calls.find((call) => call.path.endsWith("/regenerate"))?.body).toMatchObject({
    model: "eleven_v4",
    input_mode: "ipa",
    pronunciation: "verified IPA test fixture",
  });
  expect(screen.queryByRole("button", { name: "Publish for learners" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Review this candidate" }));
  expect(screen.getByRole("button", { name: "Approve review" })).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Chamorro reviewer name"), { target: { value: "QA fixture reviewer" } });
  fireEvent.change(screen.getByLabelText("Island / regional pronunciation"), {
    target: { value: "QA fixture region" },
  });
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Approve review" }));
  const publish = await screen.findByRole("button", { name: "Publish for learners" });
  expect(calls.some((call) => call.path.endsWith("/publish"))).toBe(false);
  fireEvent.click(publish);
  await waitFor(() => expect(calls.some((call) => call.path.endsWith("/publish"))).toBe(true));
});
it("removes IPA when switching to a model that does not support it", async () => {
  mount();
  fireEvent.click(await screen.findByRole("button", { name: /Håfa What/ }));
  fireEvent.change(screen.getByLabelText("Pronunciation input"), { target: { value: "ipa" } });
  fireEvent.change(screen.getByLabelText("Speech model"), { target: { value: "eleven_multilingual_v2" } });
  expect(screen.getByLabelText("Pronunciation input")).toHaveValue("original");
  expect(screen.queryByLabelText("IPA transcription")).not.toBeInTheDocument();
});
it("shows provider failure and keeps publish unavailable", async () => {
  mount();
  fireEvent.click(await screen.findByRole("button", { name: /Håfa What/ }));
  const original = global.fetch;
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) =>
      url.endsWith("/regenerate")
        ? Promise.resolve(Response.json({ error: "Model unavailable", detail: null }, { status: 503 }))
        : original(url, init)
    )
  );
  fireEvent.click(screen.getByRole("button", { name: "Generate candidate" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Model unavailable");
  expect(screen.queryByRole("button", { name: "Publish for learners" })).not.toBeInTheDocument();
});

it("guards microphone startup and releases a stream that resolves after leaving the page", async () => {
  let resolveStream!: (value: MediaStream) => void;
  const stop = vi.fn();
  const getUserMedia = vi.fn(
    () =>
      new Promise<MediaStream>((resolve) => {
        resolveStream = resolve;
      })
  );
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
  vi.stubGlobal(
    "MediaRecorder",
    class {
      static isTypeSupported() {
        return true;
      }
    }
  );
  const view = mount();
  fireEvent.click(await screen.findByRole("button", { name: /Håfa What/ }));
  fireEvent.click(screen.getByRole("button", { name: "Add a native recording" }));
  fireEvent.click(screen.getByRole("button", { name: "Record audio" }));
  expect(screen.getByRole("button", { name: "Opening microphone…" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Opening microphone…" }));
  expect(getUserMedia).toHaveBeenCalledTimes(1);
  view.unmount();
  resolveStream({ getTracks: () => [{ stop }] } as unknown as MediaStream);
  await waitFor(() => expect(stop).toHaveBeenCalledTimes(1));
});

it("ignores queued playback events from a previous candidate", async () => {
  const audios: {
    onended: (() => void) | null;
    onerror: (() => void) | null;
    pause: ReturnType<typeof vi.fn>;
    play: () => Promise<void>;
  }[] = [];
  vi.stubGlobal(
    "Audio",
    class {
      onended = null;
      onerror = null;
      pause = vi.fn();
      play = async () => {};
      constructor() {
        audios.push(this);
      }
    }
  );
  URL.createObjectURL = vi.fn(() => "blob:qa-fixture");
  URL.revokeObjectURL = vi.fn();
  candidates = ["first", "second"].map((id) => ({
    id,
    word: word.chamorro,
    provider: "elevenlabs",
    model: "eleven_v4",
    input_mode: "original",
    input_text: word.chamorro,
    created_at: "2026-10-08T00:00:00Z",
    status: "pending",
    published: false,
  }));
  mount();
  fireEvent.click(await screen.findByRole("button", { name: /Håfa What/ }));
  const buttons = await screen.findAllByRole("button", { name: "Play candidate" });
  fireEvent.click(buttons[0]);
  await waitFor(() => expect(audios).toHaveLength(1));
  const oldError = audios[0].onerror;
  fireEvent.click(screen.getByRole("button", { name: "Play candidate" }));
  await waitFor(() => expect(audios).toHaveLength(2));
  expect(audios[0].onerror).toBeNull();
  oldError?.();
  expect(audios[1].pause).not.toHaveBeenCalled();
  expect(screen.queryByText("This recording could not be played. Please try again.")).not.toBeInTheDocument();
});

it("shows a retryable update state when the API has not deployed the studio yet", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ words: [word], stats: { total: 1, approved: 0 } }))
  );
  mount();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "The pronunciation studio is updating. Try again in a moment."
  );
  expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Generate candidate" })).not.toBeInTheDocument();
});

describe("one answer to one press", () => {
  const candidate = (id: string, status: string) => ({
    id, word: word.chamorro, provider: "elevenlabs", model: "eleven_v4", input_mode: "original",
    input_text: word.chamorro, created_at: "2026-10-08T00:00:00Z", status, published: false,
  });
  const sent = (end: string) => calls.filter((call) => call.path.endsWith(end)).length;
  /** Two presses before the page has been drawn again. */
  const twice = (button: HTMLElement) => act(() => { button.click(); button.click(); });
  const open = async () => {
    mount();
    fireEvent.click(await screen.findByRole("button", { name: /Håfa What/ }));
    await screen.findAllByText(/No candidates yet|Synthesis text/);
  };

  it("a double press generates once, and a later one generates again", async () => {
    await open();
    twice(screen.getByRole("button", { name: "Generate candidate" }));
    await screen.findByText(/Candidate ready/);
    expect(sent("/regenerate")).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "Generate candidate" }));
    await waitFor(() => expect(sent("/regenerate")).toBe(2));
  });

  it("a double press publishes once and rejects once", async () => {
    candidates = [candidate("ready", "approved"), candidate("new", "pending")];
    await open();
    twice(screen.getByRole("button", { name: "Publish for learners" }));
    await screen.findByText(/Published\. Learners/);
    expect(sent("/publish")).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "Review this candidate" }));
    for (const field of ["Chamorro reviewer name", "Island / regional pronunciation", /notes/i])
      fireEvent.change(screen.getByLabelText(field), { target: { value: "QA fixture" } });
    twice(screen.getByRole("button", { name: "Reject with notes" }));
    await screen.findByText(/Review saved/);
    expect(sent("/review")).toBe(1);
  });

  it("an earlier success goes away when the next change starts, and a failure can be tried again", async () => {
    candidates = [candidate("ready", "approved")];
    const original = global.fetch;
    let refused = 0;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/regenerate")) return Response.json({});
      return url.endsWith("/publish")
        ? Response.json({ error: `Refused ${++refused}`, detail: null }, { status: 503 }) : original(url, init);
    }));
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Generate candidate" }));
    await screen.findByText(/Candidate ready/);
    fireEvent.click(await screen.findByRole("button", { name: "Publish for learners" }));
    expect(await screen.findByText("Refused 1")).toBeInTheDocument();
    expect(screen.queryByText(/Candidate ready/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Publish for learners" }));
    expect(await screen.findByText("Refused 2")).toBeInTheDocument();
  });

  it.each([
    ["breaks off", () => new ReadableStream({ start: (body) => body.error(new TypeError("Load failed")) })],
    ["is cut short", () => '{"candid'],
  ])("says it could not confirm when the reply %s", async (_, body) => {
    await open();
    const original = global.fetch;
    vi.stubGlobal("fetch", vi.fn((url: string, init?: RequestInit) =>
      url.endsWith("/regenerate") ? Promise.resolve(new Response(body())) : original(url, init)));
    fireEvent.click(screen.getByRole("button", { name: "Generate candidate" }));
    expect(await screen.findByText("We couldn’t confirm whether this went through. Reload this page to check.")).toBeInTheDocument();
  });
});

describe("without a connection", () => {
  let changes: string[];
  let offline: boolean;
  const lost = "We couldn’t confirm whether this went through. Reload this page to check.";
  const connection = (on: boolean) => {
    offline = !on;
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(on);
    onlineManager.setOnline(on);
    window.dispatchEvent(new Event(on ? "online" : "offline"));
  };
  const comeBack = () =>
    act(async () => {
      connection(true);
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
  beforeEach(() => {
    changes = [];
    offline = false;
    const original = global.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string, init?: RequestInit) => {
        if (offline) return Promise.reject(new TypeError("Load failed"));
        if (init?.method) changes.push(url);
        return original(url, init);
      })
    );
  });
  afterEach(() => {
    clerk.getToken = async () => "test-token";
    vi.restoreAllMocks();
    onlineManager.setOnline(true);
  });

  it("never generates, reviews or publishes later by itself", async () => {
    candidates = ["pending", "approved"].map((status, index) => ({
      id: `candidate-${index}`, word: word.chamorro, provider: "elevenlabs", model: "eleven_v4", input_mode: "original",
      input_text: word.chamorro, created_at: "2026-10-08T00:00:00Z", status, published: false,
    }));
    mount();
    fireEvent.click(await screen.findByRole("button", { name: /Håfa What/ }));
    const publish = await screen.findByRole("button", { name: "Publish for learners" });
    fireEvent.click(screen.getAllByRole("button", { name: "Review this candidate" })[0]);
    for (const field of ["Chamorro reviewer name", "Island / regional pronunciation", /notes/i])
      fireEvent.change(screen.getByLabelText(field), { target: { value: "QA fixture" } });
    act(() => connection(false));
    fireEvent.click(screen.getByRole("button", { name: "Generate candidate" }));
    fireEvent.click(publish);
    fireEvent.click(screen.getByRole("button", { name: "Reject with notes" }));
    await waitFor(() => expect(screen.getAllByText(lost)).toHaveLength(3));
    await comeBack();
    expect(changes).toEqual([]);
  });

  it("never adds a phrase later by itself", async () => {
    mount();
    await screen.findByRole("button", { name: /Håfa What/ });
    fireEvent.click(screen.getByRole("button", { name: "Add a pilot phrase" }));
    fireEvent.change(screen.getByLabelText("Chamorro text"), { target: { value: "Håfa" } });
    fireEvent.change(screen.getByLabelText("English meaning"), { target: { value: "What" } });
    act(() => connection(false));
    fireEvent.click(screen.getByRole("button", { name: "Add phrase" }));
    expect(await screen.findByText(lost)).toBeInTheDocument();
    await comeBack();
    expect(changes).toEqual([]);
  });

  it("says it could not confirm when the connection goes while the reply is read", async () => {
    mount();
    fireEvent.click(await screen.findByRole("button", { name: /Håfa What/ }));
    await screen.findByText(/No candidates yet/);
    const original = global.fetch;
    vi.stubGlobal("fetch", vi.fn((url: string, init?: RequestInit) =>
      url.endsWith("/regenerate") ? Promise.resolve(new Response(new ReadableStream())) : original(url, init)));
    fireEvent.click(screen.getByRole("button", { name: "Generate candidate" }));
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    act(() => connection(false));
    expect(await screen.findByText(lost)).toBeInTheDocument();
  });

  it("sends nothing when the connection goes while it is being prepared", async () => {
    mount();
    fireEvent.click(await screen.findByRole("button", { name: /Håfa What/ }));
    await screen.findByText(/No candidates yet|Compare pronunciation first/);
    let ready: (token: string) => void = () => {};
    clerk.getToken = () => new Promise((resolve) => { ready = resolve; });
    fireEvent.click(screen.getByRole("button", { name: "Generate candidate" }));
    act(() => connection(false));
    expect(await screen.findByText(lost)).toBeInTheDocument();
    ready("test-token");
    await comeBack();
    expect(changes).toEqual([]);
  });
});
