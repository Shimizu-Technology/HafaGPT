import { useTheme } from './hooks/useTheme';
import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useState,
  type ErrorInfo,
  type ReactNode,
} from 'react';
import {
  createBrowserRouter,
  Route,
  RouterProvider,
  Routes,
} from 'react-router-dom';
import { LessonRoute, OpenRoute } from './components/OpenRoute';
import { AccountGate } from './components/AccountGate';
import { ProtectedRoute } from './components/ProtectedRoute';
import { BottomNav } from './components/BottomNav';
import { PageLoading, PageNotice } from './components/PageState';
import { useUser } from '@clerk/clerk-react';
import { ScrollToTop } from './components/ScrollToTop';
import { lazyNamed, loadRoute } from './lib/lazyNamed';
import { clearGuestLessons } from './lib/browserStorage';
import { reconcileDraftAccount } from './lib/guestDraft';

// Each page is loaded only when its route is visited. This keeps games,
// administration, charts, and the AI chat out of the initial home-page bundle.
const LibraryPage = lazyNamed(() => import('./components/LibraryPage'), 'LibraryPage');
const HomePage = lazyNamed(() => import('./components/HomePage'), 'HomePage');
const Chat = lazyNamed(() => import('./components/Chat'), 'Chat');
const LearningPathPage = lazyNamed(() => import('./components/LearningPathPage'), 'LearningPathPage');
const TopicWorkspacePage = lazyNamed(() => import('./components/TopicWorkspacePage'), 'TopicWorkspacePage');
const LessonPage = lazyNamed(() => import('./components/LessonPage'), 'LessonPage');
const FlashcardDeckList = lazyNamed(() => import('./components/FlashcardDeckList'), 'FlashcardDeckList');
const FlashcardViewer = lazyNamed(() => import('./components/FlashcardViewer'), 'FlashcardViewer');
const ReviewQueue = lazyNamed(() => import('./components/ReviewQueue'), 'ReviewQueue');
const MyDecks = lazyNamed(() => import('./components/MyDecks'), 'MyDecks');
const SavedDeckViewer = lazyNamed(() => import('./components/SavedDeckViewer'), 'SavedDeckViewer');
const QuizList = lazyNamed(() => import('./components/QuizList'), 'QuizList');
const QuizViewer = lazyNamed(() => import('./components/QuizViewer'), 'QuizViewer');
const QuizReview = lazyNamed(() => import('./components/QuizReview'), 'QuizReview');
const QuizHistory = lazyNamed(() => import('./components/QuizHistory'), 'QuizHistory');
const GameHistory = lazyNamed(() => import('./components/GameHistory'), 'GameHistory');
const GameResultDetail = lazyNamed(() => import('./components/GameResultDetail'), 'GameResultDetail');
const VocabularyList = lazyNamed(() => import('./components/VocabularyList'), 'VocabularyList');
const VocabularyCategory = lazyNamed(() => import('./components/VocabularyCategory'), 'VocabularyCategory');
const VocabularyWordPage = lazyNamed(() => import('./components/VocabularyWordPage'), 'VocabularyWordPage');
const StoryList = lazyNamed(() => import('./components/StoryList'), 'StoryList');
const StoryViewer = lazyNamed(() => import('./components/StoryViewer'), 'StoryViewer');
const LengguahitaStoryViewer = lazyNamed(() => import('./components/LengguahitaStoryViewer'), 'LengguahitaStoryViewer');
const Dashboard = lazyNamed(() => import('./components/Dashboard'), 'Dashboard');
const ConversationList = lazyNamed(() => import('./components/ConversationList'), 'ConversationList');
const ConversationPractice = lazyNamed(() => import('./components/ConversationPractice'), 'ConversationPractice');
const Games = lazyNamed(() => import('./components/Games'), 'Games');
const MemoryMatch = lazyNamed(() => import('./components/MemoryMatch'), 'MemoryMatch');
const SoundMatch = lazyNamed(() => import('./components/SoundMatch'), 'SoundMatch');
const PicturePairs = lazyNamed(() => import('./components/PicturePairs'), 'PicturePairs');
const WordScramble = lazyNamed(() => import('./components/WordScramble'), 'WordScramble');
const FallingWords = lazyNamed(() => import('./components/FallingWords'), 'FallingWords');
const WordCatch = lazyNamed(() => import('./components/WordCatch'), 'WordCatch');
const ChamorroWordle = lazyNamed(() => import('./components/ChamorroWordle'), 'ChamorroWordle');
const Hangman = lazyNamed(() => import('./components/Hangman'), 'Hangman');
const CulturalTrivia = lazyNamed(() => import('./components/CulturalTrivia'), 'CulturalTrivia');
const ColorTouch = lazyNamed(() => import('./components/ColorTouch'), 'ColorTouch');
const NumberTap = lazyNamed(() => import('./components/NumberTap'), 'NumberTap');
const SimonSays = lazyNamed(() => import('./components/SimonSays'), 'SimonSays');
const PricingPage = lazyNamed(() => import('./components/PricingPage'), 'PricingPage');
const AboutPage = lazyNamed(() => import('./components/AboutPage'), 'AboutPage');
const SharedConversation = lazyNamed(() => import('./components/SharedConversation'), 'SharedConversation');
const SettingsPage = lazyNamed(() => import('./components/SettingsPage'), 'SettingsPage');
const AdminRoute = lazy(async () => ({ default: (await loadRoute(() => import('./components/admin/AdminRoute'))).AdminRoute }));
const AdminDashboard = lazyNamed(() => import('./components/admin/AdminDashboard'), 'AdminDashboard');
const AdminUsers = lazyNamed(() => import('./components/admin/AdminUsers'), 'AdminUsers');
const AdminUserDetail = lazyNamed(() => import('./components/admin/AdminUserDetail'), 'AdminUserDetail');
const AdminChanges = lazyNamed(() => import('./components/admin/AdminChanges'), 'AdminChanges');
const AdminAnalytics = lazyNamed(() => import('./components/admin/AdminAnalytics'), 'AdminAnalytics');
const AdminAudioReview = lazyNamed(() => import('./components/admin/AdminAudioReview'), 'AdminAudioReview');
const AdminSettings = lazyNamed(() => import('./components/admin/AdminSettings'), 'AdminSettings');
const PrivacyPolicy = lazy(() => loadRoute(() => import('./components/PrivacyPolicy')));
const SupportPage = lazy(() => loadRoute(() => import('./components/SupportPage')));
const DayPage = lazyNamed(() => import('./components/day/DayPage'), 'DayPage');
const NotFoundPage = lazyNamed(() => import('./components/NotFoundPage'), 'NotFoundPage');

function RouteLoadingFallback() {
  // Home keeps the layout of the first paint, so its chunk arriving doesn't jump.
  if (window.location.pathname === '/') {
    return (
      <main data-area="lessons" className="pt-[calc(151px+max(50px,44px+env(safe-area-inset-top)))] sm:pt-36">
        <span role="status" className="sr-only">Loading your home page</span>
        <div className="page-sky h-[26rem]" />
      </main>
    );
  }
  return <main><PageLoading label="Loading page…" /></main>;
}

function BootSuccessMarker() {
  useEffect(() => {
    window.__hafagptMarkBootSuccessful?.();
  }, []);

  return null;
}

interface RouteErrorBoundaryState {
  hasError: boolean;
}

class RouteErrorBoundary extends Component<{ children: ReactNode }, RouteErrorBoundaryState> {
  state: RouteErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): RouteErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Unable to load route', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main>
          <PageNotice
            title="This page needs a refresh"
            headingLevel={1}
            alert
            className="pt-20"
            action={<button type="button" className="action-button action-primary min-h-11" onClick={() => window.location.reload()}>Refresh page</button>}
          >
            <p>A newer version may be available. Refresh to load the latest page.</p>
          </PageNotice>
        </main>
      );
    }

    return this.props.children;
  }
}

// Drafts follow the account that wrote them, even if the tutor is never opened again.
function DraftAccountGuard() {
  const { isLoaded, user } = useUser();
  const userId = user?.id ?? null;
  useEffect(() => { if (isLoaded) reconcileDraftAccount(userId); }, [isLoaded, userId]);
  useEffect(() => { if (userId) clearGuestLessons(); }, [userId]);
  return null;
}

function AppRoutes() {
  return (
    <>
      <DraftAccountGuard />
      <ScrollToTop />
      <AccountGate>
      <BottomNav />
      <RouteErrorBoundary>
        <Suspense fallback={<RouteLoadingFallback />}>
          <Routes>
        {/* Homepage - Learning dashboard */}
        <Route path="/" element={<HomePage />} />
        <Route path="/library" element={<LibraryPage />} />

        {/* The parts of the day on Home: breakfast, the school note, dinner, bedtime. Free, nothing saved. */}
        <Route path="/day/:momentId?/:step?" element={<DayPage />} />
        
        {/* Chat route - AI tutor */}
        <Route path="/chat" element={<Chat />} />
        <Route path="/chat/:conversationId" element={<Chat />} />
        
        {/* Learning Path - Full map view */}
        <Route path="/learning" element={<OpenRoute><LearningPathPage /></OpenRoute>} />

        {/* Stable topic workspace */}
        <Route path="/learning/:topicId" element={<LessonRoute><TopicWorkspacePage /></LessonRoute>} />
        
        {/* Learning Path - Mini-Lessons */}
        <Route path="/learn/:topicId" element={<LessonRoute><LessonPage /></LessonRoute>} />
        
        {/* Protected routes - require authentication */}
        <Route path="/flashcards" element={<ProtectedRoute><FlashcardDeckList /></ProtectedRoute>} />
        <Route path="/flashcards/:topic" element={<ProtectedRoute><FlashcardViewer /></ProtectedRoute>} />
        <Route path="/flashcards/review" element={<ProtectedRoute><ReviewQueue /></ProtectedRoute>} />
        <Route path="/flashcards/my-decks" element={<ProtectedRoute><MyDecks /></ProtectedRoute>} />
        <Route path="/flashcards/my-deck/:deckId" element={<ProtectedRoute><SavedDeckViewer /></ProtectedRoute>} />
        
        {/* Quiz routes */}
        <Route path="/quiz" element={<ProtectedRoute><QuizList /></ProtectedRoute>} />
        <Route path="/quiz/:categoryId" element={<ProtectedRoute><QuizViewer /></ProtectedRoute>} />
        <Route path="/quiz/review/:resultId" element={<ProtectedRoute><QuizReview /></ProtectedRoute>} />
        
        {/* Vocabulary routes - public (no auth required) */}
        <Route path="/vocabulary" element={<VocabularyList />} />
        <Route path="/vocabulary/:categoryId" element={<VocabularyCategory />} />
        <Route path="/words/:wordId" element={<VocabularyWordPage />} />
        
        {/* Story routes - public (no auth required) */}
        <Route path="/stories" element={<StoryList />} />
        <Route path="/stories/:storyId" element={<StoryViewer />} />
        <Route path="/stories/lengguahita/:storyId" element={<LengguahitaStoryViewer />} />
        
        {/* Dashboard routes - detailed progress */}
        <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="/dashboard/quiz-history" element={<ProtectedRoute><QuizHistory /></ProtectedRoute>} />
        <Route path="/dashboard/game-history" element={<ProtectedRoute><GameHistory /></ProtectedRoute>} />
        <Route path="/games/results/:resultId" element={<ProtectedRoute><GameResultDetail /></ProtectedRoute>} />
        
        {/* Conversation Practice routes */}
        <Route path="/practice" element={<ProtectedRoute><ConversationList /></ProtectedRoute>} />
        <Route path="/practice/:scenarioId" element={<ProtectedRoute><ConversationPractice /></ProtectedRoute>} />
        
        {/* Games routes - require authentication */}
        <Route path="/games" element={<ProtectedRoute><Games /></ProtectedRoute>} />
        <Route path="/games/memory" element={<ProtectedRoute><MemoryMatch /></ProtectedRoute>} />
        <Route path="/games/sound-match" element={<ProtectedRoute><SoundMatch /></ProtectedRoute>} />
        <Route path="/games/picture-pairs" element={<ProtectedRoute><PicturePairs /></ProtectedRoute>} />
        <Route path="/games/scramble" element={<ProtectedRoute><WordScramble /></ProtectedRoute>} />
        <Route path="/games/falling" element={<ProtectedRoute><FallingWords /></ProtectedRoute>} />
        <Route path="/games/catch" element={<ProtectedRoute><WordCatch /></ProtectedRoute>} />
        <Route path="/games/wordle" element={<ProtectedRoute><ChamorroWordle /></ProtectedRoute>} />
        <Route path="/games/hangman" element={<ProtectedRoute><Hangman /></ProtectedRoute>} />
        <Route path="/games/trivia" element={<ProtectedRoute><CulturalTrivia /></ProtectedRoute>} />
        <Route path="/games/color-touch" element={<ProtectedRoute><ColorTouch /></ProtectedRoute>} />
        <Route path="/games/number-tap" element={<ProtectedRoute><NumberTap /></ProtectedRoute>} />
        <Route path="/games/simon-says" element={<ProtectedRoute><SimonSays /></ProtectedRoute>} />
        
        {/* Pricing page - public */}
        <Route path="/pricing" element={<PricingPage />} />
        
        {/* About page - public */}
        <Route path="/about" element={<AboutPage />} />
        
        {/* Privacy Policy - public */}
        <Route path="/privacy" element={<PrivacyPolicy />} />
        
        {/* Support page - public */}
        <Route path="/support" element={<SupportPage />} />
        
        {/* Shared conversation - public, no auth required */}
        <Route path="/share/:shareId" element={<SharedConversation />} />
        
        {/* Settings page - requires authentication */}
        <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
        
        {/* Admin routes - require admin role */}
        <Route path="/admin" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
        <Route path="/admin/users" element={<AdminRoute><AdminUsers /></AdminRoute>} />
        <Route path="/admin/users/:userId" element={<AdminRoute><AdminUserDetail /></AdminRoute>} />
        <Route path="/admin/changes" element={<AdminRoute><AdminChanges /></AdminRoute>} />
        <Route path="/admin/analytics" element={<AdminRoute><AdminAnalytics /></AdminRoute>} />
        <Route path="/admin/audio" element={<AdminRoute><AdminAudioReview /></AdminRoute>} />
        <Route path="/admin/settings" element={<AdminRoute><AdminSettings /></AdminRoute>} />

        {/* Anything else: say so plainly and offer a way back. */}
        <Route path="*" element={<NotFoundPage />} />
          </Routes>
          {/* This commits only after the initial lazy route has loaded. */}
          <BootSuccessMarker />
        </Suspense>
      </RouteErrorBoundary>
      </AccountGate>
    </>
  );
}

function App() {
  useTheme();
  const [router, setRouter] = useState<ReturnType<typeof createBrowserRouter> | null>(null);

  useEffect(() => {
    const nextRouter = createBrowserRouter([
      { path: '*', element: <AppRoutes /> },
    ]);
    setRouter(nextRouter);
    return () => nextRouter.dispose();
  }, []);

  return router ? <RouterProvider router={router} /> : <RouteLoadingFallback />;
}

export default App;
