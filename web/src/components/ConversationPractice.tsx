import { useState, useRef, useEffect, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth, useUser } from '@clerk/clerk-react';
import { getScenarioById, type ConversationScenario } from '../data/conversationScenarios';
import { Languages } from 'lucide-react';
import { LearnerPageHeader, LearnerPageShell, WIDE } from './LearnerPage';
import { PageLoading } from './PageState';
import { SceneIntro } from './practice/SceneIntro';
import { SceneRecap } from './practice/SceneRecap';
import { SceneTalk } from './practice/SceneTalk';
import { useChatViewport } from '../hooks/useChatViewport';
import { getScenarioTopicId } from '../data/topicRelationships';
import { browserStorage } from '../lib/browserStorage';
import { emptyPracticeDraft, parsePracticeDraft, type PracticeMessage as Message, type PracticeDraft as ConversationState, serializeConversationHistory } from '../lib/conversationPractice';
import { readTopicReturn } from '../lib/topicReturn';

/** Run a guided scenario while distinguishing authored content from AI feedback. */
export function ConversationPractice() {
  const { scenarioId } = useParams<{ scenarioId: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useUser();
  const { getToken } = useAuth();
  const [scenario, setScenario] = useState<ConversationScenario | null>(null);
  const [showIntro, setShowIntro] = useState(true);
  const [conversation, setConversation] = useState<ConversationState>(emptyPracticeDraft);
  const draftKey = user?.id && scenarioId ? `hafagpt:practice:${user.id}:${scenarioId}` : null;
  const [readyDraftKey, setReadyDraftKey] = useState<string | null>(null);
  const [savedDraft, setSavedDraft] = useState<ConversationState | null>(null);
  const [storageAvailable, setStorageAvailable] = useState(true);
  const [earlierKept, setEarlierKept] = useState(false);
  const [hintUsed, setHintUsed] = useState(false);
  const [reviewTranscript, setReviewTranscript] = useState(false);
  const requestController = useRef<AbortController | null>(null);
  /** Two taps in the same moment both come before the next render, so the state alone lets both through. */
  const sending = useRef(false);
  const [userInput, setUserInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [showTranslations, setShowTranslations] = useState(true);
  const scenarioTopicId = getScenarioTopicId(scenarioId || '');
  const topicReturn = scenarioTopicId
    ? readTopicReturn(searchParams.toString(), scenarioTopicId)
    : null;
  const conversationReturnTo = topicReturn?.to ?? '/practice';
  const conversationReturnLabel = topicReturn?.label ?? 'Back to conversation scenarios';
  const viewport = useChatViewport(!showIntro);
  const cameBack = useRef(false);

  useEffect(() => {
    requestController.current?.abort();
    sending.current = false;
    setConversation(emptyPracticeDraft());
    setShowIntro(true);
    setReviewTranscript(false);
    setIsLoading(false);
    setUserInput('');
    setFailed(false);
    setSavedDraft(draftKey ? parsePracticeDraft(browserStorage.get(draftKey)) : null);
    setReadyDraftKey(draftKey);
    return () => requestController.current?.abort();
  }, [draftKey]);

  useEffect(() => {
    if (!draftKey || readyDraftKey !== draftKey || showIntro || !conversation.messages.length || isLoading) return;
    // A new talk takes the place of the saved one with its first answer, not with a tap on Start new.
    const keepsEarlier = !conversation.messages.some(message => message.role === 'user') && Boolean(parsePracticeDraft(browserStorage.get(draftKey)));
    setEarlierKept(keepsEarlier);
    if (keepsEarlier) return;
    setStorageAvailable(browserStorage.set(draftKey, JSON.stringify({ version: 1, savedAt: Date.now(), draft: conversation })));
  }, [conversation, draftKey, readyDraftKey, showIntro, isLoading]);

  // Load scenario
  useEffect(() => {
    if (scenarioId) {
      const s = getScenarioById(scenarioId);
      if (s) {
        setScenario(s);
      } else {
        navigate('/practice');
      }
    }
  }, [scenarioId, navigate]);

  // Start conversation
  const startConversation = useCallback((focusObjective?: string) => {
    if (!scenario) return;
    
    setShowIntro(false);
    setReviewTranscript(false);
    setHintUsed(false);
    setUserInput('');
    setFailed(false);
    setConversation({
      messages: [{
        id: '1',
        role: 'character',
        chamorro: scenario.openingLine.chamorro,
        english: scenario.openingLine.english
      }],
      turnCount: 1,
      objectivesCompleted: [],
      objectiveEvidence: [],
      focusObjective,
      isComplete: false
    });
  }, [scenario]);

  // Send message to AI
  const sendMessage = async () => {
    if (!userInput.trim() || !scenario || isLoading || sending.current) return;
    sending.current = true;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      chamorro: userInput.trim(),
      hintUsed
    };

    setConversation(prev => ({
      ...prev,
      messages: [...prev.messages, userMessage],
      turnCount: prev.turnCount
    }));
    setUserInput('');
    setFailed(false);
    setIsLoading(true);
    const controller = new AbortController();
    requestController.current = controller;
    setHintUsed(false);

    try {
      const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';
      
      const token = await getToken();
      const response = await fetch(`${API_URL}/api/conversation-practice`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          scenario_id: scenario.id,
          scenario_context: {
            setting: scenario.setting,
            character_name: scenario.characterName,
            character_role: scenario.characterRole,
            objectives: conversation.focusObjective ? [conversation.focusObjective] : scenario.objectives,
            useful_phrases: scenario.usefulPhrases.map(p => p.chamorro)
          },
          conversation_history: serializeConversationHistory(conversation.messages).slice(-30),
          user_message: userInput.trim(),
          turn_count: conversation.turnCount,
          user_id: user?.id,
          hint_used: hintUsed
        })
      });

      if (!response.ok) {
        throw new Error('Failed to get response');
      }

      const data = await response.json();
      if (controller.signal.aborted) return;
      
      const characterMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'character',
        chamorro: data.chamorro_response,
        english: data.english_translation,
        feedback: data.feedback,
        groundingStatus: data.grounding_status === 'canonical_support'
          ? 'canonical_support'
          : data.grounding_status === 'source_support'
            ? 'source_support'
            : 'ai_only',
      };

      setConversation(prev => {
        const objectiveEvidence = [...prev.objectiveEvidence];
        for (const evidence of data.objective_evidence || []) {
          const index = objectiveEvidence.findIndex(item => item.objective === evidence.objective);
          if (index < 0) objectiveEvidence.push(evidence);
          else objectiveEvidence[index] = evidence;
        }
        return {
          ...prev,
          messages: [...prev.messages, characterMessage],
          turnCount: prev.turnCount + 2,
          objectivesCompleted: objectiveEvidence.map(item => item.objective),
          isComplete: data.is_complete || prev.turnCount >= 47,
          objectiveEvidence,
        };
      });

    } catch (error) {
      if (controller.signal.aborted) return;
      console.error('Error sending message:', error);
      setUserInput(userMessage.chamorro);
      setHintUsed(Boolean(userMessage.hintUsed));
      setConversation(prev => ({ ...prev, messages: prev.messages.filter(message => message.id !== userMessage.id) }));
      setFailed(true);
    } finally {
      if (!controller.signal.aborted) {
        sending.current = false;
        setIsLoading(false);
      }
    }
  };

  /** Older saved conversations can hold "not sent" lines from back then. The field says that now. */
  const resume = (draft: ConversationState) => {
    setConversation({ ...draft, messages: draft.messages.filter(message => message.role !== 'system') });
    setShowIntro(false);
  };

  // Back at the start of the scene, the page and the focus are at its name.
  useEffect(() => {
    if (!showIntro || !cameBack.current) return;
    cameBack.current = false;
    document.getElementById('root')?.scrollTo?.(0, 0);
    const name = document.querySelector<HTMLElement>('h1');
    name?.setAttribute('tabindex', '-1');
    name?.focus({ preventScroll: true });
  }, [showIntro]);

  // Restart conversation
  const restartConversation = () => {
    cameBack.current = true;
    setShowIntro(true);
    setConversation(emptyPracticeDraft());
    setSavedDraft(null);
    setReviewTranscript(false);
    if (draftKey) browserStorage.remove(draftKey);
  };

  if (!scenario) return <PageLoading label="Loading practice…" className="min-h-screen" />;

  if (showIntro) {
    return (
      <LearnerPageShell className="flex flex-col !pb-0">
        <LearnerPageHeader title={scenario.title} subtitle={scenario.titleChamorro} backTo={conversationReturnTo} backLabel={conversationReturnLabel} maxWidthClassName={WIDE} />
        <SceneIntro scene={scenario} saved={savedDraft} onStart={() => startConversation()} onResume={() => { if (savedDraft) resume(savedDraft); }} />
      </LearnerPageShell>
    );
  }

  if (conversation.isComplete && !reviewTranscript) {
    return (
      <LearnerPageShell>
        <LearnerPageHeader title={scenario.title} subtitle="After the conversation" backTo={conversationReturnTo} backLabel={conversationReturnLabel} maxWidthClassName={WIDE} />
        <SceneRecap scene={scenario} talk={conversation} onGoal={startConversation} onReview={() => setReviewTranscript(true)} onAgain={restartConversation} />
      </LearnerPageShell>
    );
  }

  const nextGoal = (conversation.focusObjective ? [conversation.focusObjective] : scenario.objectives).find(goal => !conversation.objectivesCompleted.includes(goal));
  const answered = conversation.messages.some(message => message.role === 'user');
  const small = viewport.isMobile || viewport.keyboardOpen || viewport.height < 500;
  return (
    // As tall as what is visible, with the keyboard open too, so the field is always on the screen.
    <div className={`flex flex-col bg-surface text-ink ${small ? 'fixed inset-x-0 z-40' : 'h-[calc(100dvh-var(--top-menu))]'}`} style={small ? { top: viewport.top, height: viewport.height } : undefined}>
      {/* A keyboard on a low screen, or with large text, leaves room for the talk and the field only. */}
      <div className={!viewport.keyboardOpen ? 'contents' : viewport.height < 260 ? 'hidden' : 'contents bigtext:hidden'}>
      <LearnerPageHeader
        title={scenario.characterName}
        backTo={conversationReturnTo}
        backLabel={topicReturn ? `Leave conversation and ${conversationReturnLabel.toLowerCase()}` : 'Leave conversation'}
        maxWidthClassName="max-w-3xl"
        showThemeToggle={false}
        trailing={(
          <>
            <button type="button" onClick={() => setShowTranslations(!showTranslations)} aria-label="English translations" aria-pressed={showTranslations} className={`flex h-11 w-11 bigtext:h-[52px] bigtext:w-[52px] items-center justify-center rounded-full ${showTranslations ? 'bg-surface text-coral-700' : 'text-ink'}`}><Languages className="h-5 w-5" aria-hidden="true" /></button>
            {!conversation.isComplete && <button type="button" disabled={!answered || isLoading} onClick={() => { setConversation(prev => ({ ...prev, isComplete: true })); setReviewTranscript(false); }} className="min-h-11 rounded-full bg-surface px-4 text-base font-semibold disabled:opacity-60">Finish</button>}
          </>
        )}
        below={!conversation.isComplete && <p className="break-words text-base leading-snug">{nextGoal ? <>Next goal: <span className="font-semibold">{nextGoal}</span></> : `${conversation.focusObjective ? 'Goal' : 'All goals'} noticed. Finish when you like.`}</p>}
      />
      </div>
      <SceneTalk scene={scenario} talk={conversation} waiting={isLoading} failed={failed} english={showTranslations} saved={storageAvailable} earlierKept={earlierKept} keyboard={viewport.keyboardOpen}
        text={userInput} onText={setUserInput} onPhrase={phrase => { setUserInput(prev => prev + (prev ? ' ' : '') + phrase); setHintUsed(true); }}
        onSend={() => void sendMessage()} onRecap={() => setReviewTranscript(false)} />
    </div>
  );
}
