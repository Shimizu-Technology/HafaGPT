import { useState, useEffect, useRef } from 'react';
import { useParams, Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, BookOpen, HelpCircle, CheckCircle, XCircle, RotateCcw, Info, X, Trophy, ThumbsUp } from 'lucide-react';
import { getStoryById, StoryWord } from '../data/storyData';
import { Button } from './Button';
import { LearnerProgress } from './LearnerProgress';
import { PronunciationButton } from './PronunciationButton';
import { LearnerPageHeader, LearnerPageShell } from './LearnerPage';
import { ContentTrustNote } from './ContentTrustNote';
import { TTSDisclaimer } from './TTSDisclaimer';
import { STORY_CONTENT_TRUST } from '../data/contentTrust';
import { getStoryTopicId } from '../data/topicRelationships';
import { annotateStoryText } from '../lib/storyText';
import { readTopicReturn } from '../lib/topicReturn';

type ViewMode = 'reading' | 'quiz' | 'results';

/** Display a bilingual story with provenance and speech-synthesis notices. */
export function StoryViewer() {
  const { storyId } = useParams<{ storyId: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const story = getStoryById(storyId || '');
  const storyTopicId = getStoryTopicId(storyId || '');
  const topicReturn = storyTopicId
    ? readTopicReturn(searchParams.toString(), storyTopicId)
    : null;

  // Reading state
  const [currentParagraph, setCurrentParagraph] = useState(0);
  const [selectedWord, setSelectedWord] = useState<StoryWord | null>(null);
  const [showCulturalNote, setShowCulturalNote] = useState(false);
  const [showEnglish, setShowEnglish] = useState(false);
  const [reviewIds, setReviewIds] = useState<string[] | null>(null);

  // Quiz state
  const [viewMode, setViewMode] = useState<ViewMode>('reading');
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [showExplanation, setShowExplanation] = useState(false);
  const [answers, setAnswers] = useState<{ questionId: string; correct: boolean }[]>([]);

  const contentRef = useRef<HTMLElement>(null);
  const firstView = useRef(true);
  useEffect(() => {
    if (firstView.current) { firstView.current = false; return; }
    contentRef.current?.querySelector<HTMLElement>('h2, h3')?.focus();
  }, [viewMode, currentQuestion, currentParagraph]);

  if (!story) {
    return (
      <LearnerPageShell className="flex items-center justify-center p-4">
        <div className="rounded-2xl border border-cream-200 bg-white p-6 text-center dark:border-brown-700 dark:bg-brown-900">
          <h1 className="text-xl text-brown-600 dark:text-brown-300 mb-4">Story not found</h1>
          <Link replace to="/stories" className="text-coral-700 hover:underline">
            Back to Stories
          </Link>
        </div>
      </LearnerPageShell>
    );
  }

  const paragraph = story.paragraphs[currentParagraph];
  const progress = ((currentParagraph + 1) / story.paragraphs.length) * 100;
  const questions = reviewIds ? story.questions.filter(question => reviewIds.includes(question.id)) : story.questions;
  const question = questions[currentQuestion];

  // Handle word tap
  const handleWordTap = (word: StoryWord) => {
    setSelectedWord(word);
  };

  // Handle paragraph navigation
  const goToPrevParagraph = () => {
    if (currentParagraph > 0) {
      setCurrentParagraph(currentParagraph - 1);
      setSelectedWord(null);
      setShowEnglish(false);
    }
  };

  const goToNextParagraph = () => {
    if (currentParagraph < story.paragraphs.length - 1) {
      setCurrentParagraph(currentParagraph + 1);
      setSelectedWord(null);
      setShowEnglish(false);
    } else {
      // Finished reading, start quiz
      setViewMode('quiz');
    }
  };

  // Handle quiz answer
  const handleAnswerSelect = (answerIndex: number) => {
    if (selectedAnswer !== null) return; // Already answered
    setSelectedAnswer(answerIndex);
    setShowExplanation(true);
    
    const isCorrect = answerIndex === question.correctAnswer;
    setAnswers([...answers, { questionId: question.id, correct: isCorrect }]);
  };

  // Handle next question
  const handleNextQuestion = () => {
    if (currentQuestion < questions.length - 1) {
      setCurrentQuestion(currentQuestion + 1);
      setSelectedAnswer(null);
      setShowExplanation(false);
    } else {
      // Finished quiz
      setViewMode('results');
    }
  };

  // Restart story
  const restartStory = () => {
    setCurrentParagraph(0);
    setSelectedWord(null);
    setViewMode('reading');
    setCurrentQuestion(0);
    setSelectedAnswer(null);
    setShowExplanation(false);
    setAnswers([]);
    setReviewIds(null);
    setShowEnglish(false);
  };

  // Calculate score
  const correctAnswers = answers.filter(a => a.correct).length;
  const totalQuestions = questions.length;
  const scorePercentage = Math.round((correctAnswers / totalQuestions) * 100);

  // Render reading mode
  const renderReading = () => (
    <>
      {/* Story Header */}
      <div className="mb-6 rounded-2xl border border-cream-200 bg-white p-5 dark:border-brown-700 dark:bg-brown-900">
        <div className="flex items-start gap-4">
          <div className="text-4xl">{story.icon}</div>
          <div className="flex-1">
            <h2 tabIndex={-1} className="font-chamorro text-2xl font-semibold text-brown-800 dark:text-cream-100">
              {story.title}
            </h2>
            <p className="text-sm text-brown-600 dark:text-brown-100 italic">
              {story.titleEnglish}
            </p>
            <div className="flex items-center gap-3 mt-2 text-xs text-brown-500 dark:text-brown-300">
              <span className="px-2 py-0.5 rounded-full font-medium bg-cream-100 text-brown-700 dark:bg-brown-700 dark:text-cream-200">
                {story.difficulty}
              </span>
              <span>{story.readingTime} min read</span>
            </div>
          </div>
        </div>
      </div>

      <ContentTrustNote trust={STORY_CONTENT_TRUST} className="mb-1" />
      <TTSDisclaimer variant="inline" className="mb-1 !text-muted" />

      {/* Cultural note Toggle */}
      {story.culturalNote && (
        <button
          onClick={() => setShowCulturalNote(!showCulturalNote)}
          aria-expanded={showCulturalNote}
          aria-controls="story-cultural-note"
          className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-lg text-teal-800 dark:text-teal-200 hover:underline transition-colors"
        >
          <Info className="w-4 h-4" />
          <span className="text-sm font-medium">Cultural note</span>
          <ChevronRight className={`w-4 h-4 transition-transform ${showCulturalNote ? 'rotate-90' : ''}`} />
        </button>
      )}
      
      {showCulturalNote && story.culturalNote && (
        <div id="story-cultural-note" className="mb-4 border-l border-teal-200 pl-4 py-2 dark:border-teal-800">
          <p className="text-sm text-teal-800 dark:text-teal-200">
            {story.culturalNote}
          </p>
        </div>
      )}

      {/* Reading Area */}
      <div className="mb-4 rounded-2xl border border-cream-200 bg-white p-5 dark:border-brown-700 dark:bg-brown-900 sm:p-6">
        {/* Chamorro Text - Tappable Words */}
        <div className="mb-6">
          <p className="text-sm text-brown-500 dark:text-brown-300 mb-2 font-semibold">
            Tap any word to translate
          </p>
          <p className="font-chamorro text-xl leading-loose">
            {annotateStoryText(paragraph.chamorro, paragraph.words).map((part, idx) => part.word ? (
              <button key={idx} type="button" onClick={() => handleWordTap(part.word!)} aria-label={`Meaning of ${part.text}`} className={`selectable inline rounded -mx-0.5 px-0.5 py-1 underline decoration-amber-300 decoration-dotted underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${selectedWord === part.word ? 'bg-amber-100 text-amber-900 dark:bg-amber-800 dark:text-amber-100' : 'hover:bg-amber-50 dark:hover:bg-amber-900/30'}`}>{part.text}</button>
            ) : <span key={idx}>{part.text}</span>)}
          </p>
        </div>

        {paragraph.needsCheck && (
          <p className="mb-3 text-sm text-amber-950 dark:text-amber-100">
            <span className="font-semibold">Not sure about this wording: </span>
            {paragraph.needsCheck.map((words, index) => (
              <span key={words}>{index > 0 && ', '}<span lang="ch" className="font-chamorro">{words}</span></span>
            ))}. A fluent speaker still needs to check it.
          </p>
        )}

        <div className="border-t border-cream-200 pt-3 dark:border-brown-700">
          <button type="button" onClick={() => setShowEnglish(!showEnglish)} aria-expanded={showEnglish} aria-controls="story-english" className="min-h-11 rounded-lg px-2 text-sm font-semibold text-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:text-ocean-300">{showEnglish ? 'Hide English' : 'Reveal English'}</button>
          {showEnglish && <p id="story-english" className="mt-2 text-brown-700 dark:text-brown-100">{paragraph.english}</p>}
        </div>
      </div>

      {/* Word Translation Popup */}
      {selectedWord && (
        <div className="story-word-popover mb-4 rounded-2xl border border-amber-300 bg-amber-50 p-5 dark:border-amber-700 dark:bg-amber-950/40">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="font-chamorro text-2xl font-semibold text-amber-900 dark:text-amber-100">
                  {selectedWord.chamorro}
                </span>
                <PronunciationButton text={selectedWord.chamorro} className="bg-teal-100 text-teal-800 hover:bg-teal-200 dark:bg-teal-900/30 dark:text-teal-200" />
              </div>
              {selectedWord.pronunciation && (
                <p className="text-sm text-amber-700 dark:text-amber-300 mb-2">
                  /{selectedWord.pronunciation}/
                </p>
              )}
              <p className="text-amber-900 dark:text-amber-100 font-medium">
                {selectedWord.english}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedWord(null)}
              aria-label="Close word translation"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-amber-700 hover:bg-amber-100 dark:text-amber-300 dark:hover:bg-amber-900/40"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Progress Bar */}
      <div className="mb-4">
        <div className="flex items-center justify-between text-xs text-brown-500 dark:text-brown-300 mb-1">
          <span>Progress</span>
          <span>{currentParagraph + 1} / {story.paragraphs.length}</span>
        </div>
        <LearnerProgress label="Story progress" value={progress} />
      </div>

      {/* Navigation Buttons */}
      <div className="flex items-center justify-between gap-4">
        <button
          onClick={goToPrevParagraph}
          aria-label="Previous paragraph"
          disabled={currentParagraph === 0}
          className="flex shrink-0 items-center gap-2 whitespace-nowrap px-4 py-3 rounded-xl bg-white dark:bg-brown-900 border border-cream-200 dark:border-brown-700 text-brown-700 dark:text-brown-100 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-cream-50 dark:hover:bg-brown-700 transition-colors"
        >
          <ChevronLeft className="w-5 h-5" />
          <span className="hidden sm:inline">Previous</span>
        </button>

        <Button size="large"
          onClick={goToNextParagraph}
          className="w-full"
        >
          {currentParagraph < story.paragraphs.length - 1 ? (
            <>
              <span>Continue</span>
              <ChevronRight className="w-5 h-5" />
            </>
          ) : (
            <>
              <HelpCircle className="w-5 h-5" />
              <span>Take Quiz</span>
            </>
          )}
        </Button>
      </div>
    </>
  );

  // Render quiz mode
  const renderQuiz = () => (
    <>
      {/* Quiz Header */}
      <div className="bg-surface-subtle rounded-2xl p-5 border border-cream-200 dark:border-brown-700 mb-6">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-action flex items-center justify-center">
            <HelpCircle className="w-6 h-6 text-white" />
          </div>
          <div>
            <h2 tabIndex={-1} className="text-xl font-bold text-brown-800 dark:text-cream-100">
              Comprehension Check
            </h2>
            <p className="text-sm text-brown-600 dark:text-brown-100">
              Question {currentQuestion + 1} of {questions.length}
            </p>
          </div>
        </div>
      </div>

      {/* Question Card */}
      <div className="bg-white dark:bg-brown-900 rounded-2xl p-6 border border-cream-200 dark:border-brown-700 mb-4">
        <h3 id="story-question" tabIndex={-1} className="text-lg font-semibold text-brown-800 dark:text-cream-100 mb-4">
          {question.question}
        </h3>

        <PronunciationButton key={question.id} text={question.question} label="Hear it" showLabel />
        <p id="story-quiz-instructions" className="my-3 text-base text-muted">Choose one answer to check it immediately. Ask a grown-up to read this with you if audio is unavailable.</p>
        <TTSDisclaimer variant="inline" className="mb-3 !text-amber-800 dark:!text-amber-200" />
        <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">{selectedAnswer === null ? '' : selectedAnswer === question.correctAnswer ? 'Correct.' : `Incorrect. Correct answer: ${question.options[question.correctAnswer]}`}</p>
        {/* Options */}
        <div role="group" aria-labelledby="story-question" aria-describedby="story-quiz-instructions" className="space-y-3">
          {question.options.map((option, idx) => {
            const isSelected = selectedAnswer === idx;
            const isCorrect = idx === question.correctAnswer;
            const showResult = selectedAnswer !== null;

            return (
              <div key={idx} className="flex flex-col gap-1">
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() => handleAnswerSelect(idx)}
                disabled={selectedAnswer !== null}
                className={`w-full p-4 rounded-xl text-left transition-colors ${
                  showResult
                    ? isCorrect
                      ? 'bg-green-100 dark:bg-green-900/30 border-2 border-green-500 dark:border-green-600'
                      : isSelected
                      ? 'bg-red-100 dark:bg-red-900/30 border-2 border-red-500 dark:border-red-600'
                      : 'bg-cream-50 dark:bg-brown-700 border border-cream-200 dark:border-brown-600 '
                    : 'bg-cream-50 dark:bg-brown-700 border border-cream-200 dark:border-brown-600 hover:border-coral-700 hover:bg-cream-100 dark:hover:bg-brown-600'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className={`w-8 h-8 flex-none rounded-full flex items-center justify-center text-sm font-semibold ${
                    showResult
                      ? isCorrect
                        ? 'bg-green-700 text-white'
                        : isSelected
                        ? 'bg-red-700 text-white'
                        : 'bg-cream-200 dark:bg-brown-600 text-brown-600 dark:text-cream-200'
                      : 'bg-cream-200 dark:bg-brown-600 text-brown-600 dark:text-cream-200'
                  }`}>
                    {showResult && isCorrect ? (
                      <CheckCircle className="w-5 h-5" />
                    ) : showResult && isSelected ? (
                      <XCircle className="w-5 h-5" />
                    ) : (
                      String.fromCharCode(65 + idx)
                    )}
                  </span>
                  <span className={`${
                    showResult && isCorrect
                      ? 'text-green-800 dark:text-green-300 font-semibold'
                      : showResult && isSelected
                      ? 'text-red-800 dark:text-red-300'
                      : 'text-brown-700 dark:text-brown-100'
                  }`}>
                    {option}
                  </span>
                </div>
              </button>
              <PronunciationButton key={`${question.id}:${idx}`} text={option} label="Hear it" showLabel />
              </div>
            );
          })}
        </div>

        {/* Explanation */}
        {showExplanation && (
          <div className="mt-4 p-4 bg-teal-50 dark:bg-teal-900/20 rounded-xl border border-teal-200 dark:border-teal-800">
            <p className="text-sm text-teal-800 dark:text-teal-200">
              <span className="font-semibold">Explanation:</span> {question.explanation}
            </p>
            <PronunciationButton text={question.explanation} label="Hear it" showLabel />
          </div>
        )}
      </div>

      {/* Progress Bar */}
      <div className="mb-4">
        <LearnerProgress label="Story progress" value={((currentQuestion + 1) / questions.length) * 100} />
      </div>

      {/* Next Button */}
      {selectedAnswer !== null && (
        <Button size="large"
          onClick={handleNextQuestion}
          className="w-full"
        >
          {currentQuestion < questions.length - 1 ? (
            <>
              <span>Next Question</span>
              <ChevronRight className="w-5 h-5" />
            </>
          ) : (
            <>
              <span>See Results</span>
              <ChevronRight className="w-5 h-5" />
            </>
          )}
        </Button>
      )}
    </>
  );

  // Render results
  const renderResults = () => (
    <>
      {/* Results Card */}
      <div className={`rounded-2xl p-6 mb-6 ${
        scorePercentage >= 80
          ? 'bg-green-50 dark:bg-green-900/20 border border-green-200/50 dark:border-green-700/30'
          : scorePercentage >= 60
          ? 'bg-amber-50 dark:bg-amber-900/20 border border-amber-200/50 dark:border-amber-700/30'
          : 'bg-red-50 dark:bg-red-900/20 border border-red-200/50 dark:border-red-700/30'
      }`}>
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
            {scorePercentage >= 80 ? <Trophy className="h-7 w-7" aria-hidden="true" /> : scorePercentage >= 60 ? <ThumbsUp className="h-7 w-7" aria-hidden="true" /> : <BookOpen className="h-7 w-7" aria-hidden="true" />}
          </div>
          <h2 tabIndex={-1} className="text-2xl font-bold text-brown-800 dark:text-cream-100 mb-2">
            {scorePercentage >= 80 
              ? 'Excellent!' 
              : scorePercentage >= 60 
              ? 'Good Job!' 
              : 'Keep Practicing!'}
          </h2>
          <p className="text-brown-600 dark:text-brown-100 mb-4">
            You got {correctAnswers} out of {totalQuestions} questions correct
          </p>
          
          <p className="text-3xl font-bold text-brown-800 dark:text-cream-100">{scorePercentage}%</p>
        </div>
      </div>

      {answers.some(answer => !answer.correct) && (
        <section aria-labelledby="story-mistakes" className="mb-4 rounded-2xl border border-cream-200 bg-white p-4 dark:border-brown-700 dark:bg-brown-900">
          <h3 tabIndex={-1} id="story-mistakes" className="font-bold">Review missed questions</h3>
          {questions.filter(question => answers.some(answer => answer.questionId === question.id && !answer.correct)).map(question => <div key={question.id} className="mt-3 text-sm"><p className="font-semibold">{question.question}</p><p className="mt-1 text-brown-600 dark:text-brown-100">{question.explanation}</p></div>)}
          <button type="button" onClick={() => { setReviewIds(answers.filter(answer => !answer.correct).map(answer => answer.questionId)); setCurrentQuestion(0); setSelectedAnswer(null); setShowExplanation(false); setAnswers([]); setViewMode('quiz'); }} className="mt-4 min-h-11 rounded-xl bg-teal-700 px-4 font-semibold text-white hover:bg-teal-800">Try missed questions again</button>
        </section>
      )}
      {/* Action Buttons */}
      <div className="space-y-3">
        <Button size="large"
          onClick={restartStory}
          className="w-full"
        >
          <RotateCcw className="w-5 h-5" />
          <span>Read Again</span>
        </Button>

        <button
          onClick={() => navigate('/stories', { replace: true })}
          className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white dark:bg-brown-900 border border-cream-200 dark:border-brown-700 text-brown-700 dark:text-brown-100 hover:bg-cream-50 dark:hover:bg-brown-700 transition-colors"
        >
          <BookOpen className="w-5 h-5" />
          <span>More Stories</span>
        </button>
      </div>
    </>
  );

  return (
    <LearnerPageShell>
      <LearnerPageHeader
        title={viewMode === 'reading' ? 'Read story' : viewMode === 'quiz' ? 'Story quiz' : 'Your results'}
        subtitle={viewMode === 'reading' ? undefined : story.title}
        icon={BookOpen}
        backTo={topicReturn?.to ?? '/stories'}
        backLabel={topicReturn?.label ?? 'Back to stories'}
        maxWidthClassName="max-w-2xl"
        iconClassName="bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300"
        trailing={viewMode === 'reading' ? (
          <PronunciationButton text={paragraph.chamorro} label="Hear it" showLabel className="bg-teal-100 text-teal-700 hover:bg-teal-200 dark:bg-teal-900/30 dark:text-teal-300" />
        ) : undefined}
      />

      <main ref={contentRef} className="learner-reading mx-auto max-w-2xl px-4 py-5 sm:py-8">
        {viewMode === 'reading' && renderReading()}
        {viewMode === 'quiz' && renderQuiz()}
        {viewMode === 'results' && renderResults()}
      </main>
    </LearnerPageShell>
  );
}
