import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Crown, Loader2, AlertCircle, MessageSquare, Gamepad2, GraduationCap, Calendar, Clock, Sliders, Activity } from 'lucide-react';
import { useAdminUser, useResetOnboarding, useUpdateUserPreferences } from '../../hooks/useAdminQuery';
import { AdminLayout } from './AdminLayout';
import { ConfirmSheet, MemberAccess, ResultNote, type Note } from './MemberAccess';
import { StatusBadges } from './StatusBadges';
import { dayAndTime, fullName, paidPlan, type MemberAction } from '../../lib/memberWords';
import { appRoutes, safeInternalReturnPath } from '../../lib/routes';

/** Each person gets a page of their own, so an open question or an edit can never pass to the next one. */
export function AdminUserDetail() {
  const { userId } = useParams<{ userId: string }>();
  return <PersonPage key={userId} userId={userId} />;
}

function PersonPage({ userId }: { userId: string | undefined }) {
  const [searchParams] = useSearchParams();
  const backTo = safeInternalReturnPath(searchParams.get('return_to'), appRoutes.adminUsers);
  const { data: user, isLoading, error } = useAdminUser(userId || '');
  const resetOnboarding = useResetOnboarding();
  const updatePreferences = useUpdateUserPreferences();
  const [note, setNote] = useState<Note | null>(null);
  const [resetting, setResetting] = useState<MemberAction | null>(null);
  const [editingPreferences, setEditingPreferences] = useState(false);
  const [selectedSkillLevel, setSelectedSkillLevel] = useState<string>('');
  const [selectedLearningGoal, setSelectedLearningGoal] = useState<string>('');
  
  const resetSteps = async () => {
    if (!userId || !resetting) return;
    setNote(null);
    try {
      await resetOnboarding.mutateAsync(userId);
      setNote({ text: resetting.done });
    } catch (error) {
      setNote({ text: (error as Error).message, problem: true });
    } finally {
      setResetting(null);
    }
  };
  
  const handleSavePreferences = async () => {
    if (!userId) return;
    try {
      await updatePreferences.mutateAsync({
        userId,
        data: {
          skill_level: selectedSkillLevel,
          learning_goal: selectedLearningGoal,
          onboarding_completed: true,
        }
      });
      setEditingPreferences(false);
      setNote({ text: 'Learning preferences saved.' });
    } catch (error) {
      setNote({ text: (error as Error).message, problem: true });
    }
  };
  
  const startEditingPreferences = () => {
    setSelectedSkillLevel(user?.skill_level || 'beginner');
    setSelectedLearningGoal(user?.learning_goal || 'all');
    setEditingPreferences(true);
  };
  
  if (isLoading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center min-h-[400px]">
          <Loader2 className="w-8 h-8 animate-spin text-coral-500" />
        </div>
      </AdminLayout>
    );
  }
  
  if (!user) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-center">
            <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
            <h2 className="text-xl font-bold text-brown-800 dark:text-cream-100 mb-2">{user === null ? 'This account no longer exists' : 'We couldn’t load this person'}</h2>
            <p className="text-brown-600 dark:text-brown-300 mb-4">{user === null ? 'It was deleted, so there is nothing to change here.' : error?.message || 'Please try again.'}</p>
            <Link to={backTo} className="text-coral-500 [@media(hover:hover)]:hover:underline">
              ← Back to Users
            </Link>
          </div>
        </div>
      </AdminLayout>
    );
  }
  
  const getRelativeTime = (timestamp: string | null) => {
    if (!timestamp) return null;
    try {
      const date = new Date(timestamp);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffMins = Math.floor(diffMs / 60000);
      const diffHours = Math.floor(diffMs / 3600000);
      const diffDays = Math.floor(diffMs / 86400000);
      
      if (diffMins < 1) return 'Just now';
      if (diffMins < 60) return `${diffMins}m ago`;
      if (diffHours < 24) return `${diffHours}h ago`;
      if (diffDays < 7) return `${diffDays}d ago`;
      return null; // Fall back to full date
    } catch {
      return null;
    }
  };
  
  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Back button */}
        <Link to={backTo} className="pressable flex min-h-11 items-center gap-2 text-brown-600 dark:text-brown-300 [@media(hover:hover)]:hover:text-coral-500 transition-colors">
          <ArrowLeft className="w-4 h-4" />
          Back to Users
        </Link>
        
        {/* User Header */}
        <div className="bg-white dark:bg-brown-900 rounded-xl p-6 border border-cream-200 dark:border-brown-700">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
            {user.image_url ? (
              <img src={user.image_url} alt={user.first_name || 'User'} className="w-20 h-20 flex-none rounded-full" />
            ) : (
              <div className="w-20 h-20 flex-none rounded-full bg-coral-100 flex items-center justify-center">
                <span className="text-3xl font-bold text-coral-600">
                  {(user.first_name || user.email || 'U')[0].toUpperCase()}
                </span>
              </div>
            )}
            <div className="min-w-0 w-full flex-1 break-words">
              <h1 className="text-2xl font-bold text-brown-800 dark:text-cream-100">
                {fullName(user)}
              </h1>
              <p className="text-brown-600 dark:text-brown-300">{user.email || 'No email'}</p>
              <p className="text-sm text-brown-600 dark:text-brown-100 font-mono [overflow-wrap:anywhere]">{user.user_id}</p>
              
              {/* Status Badges */}
              <div className="flex flex-wrap gap-2 mt-3">
                <StatusBadges user={user} />
              </div>
            </div>
          </div>
        </div>
        
        <MemberAccess user={user} onNote={setNote} />
        
        {/* Stats Grid */}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10.25rem),1fr))] gap-4">
          <div className="bg-white dark:bg-brown-900 rounded-xl p-4 border border-cream-200 dark:border-brown-700">
            <div className="flex items-center gap-3 mb-2">
              <MessageSquare className="w-5 h-5 flex-none text-coral-500" />
              <span className="text-sm text-brown-600 dark:text-brown-100">Messages</span>
            </div>
            <p className="text-2xl font-bold text-brown-800 dark:text-cream-100">{user.total_messages}</p>
            <p className="text-xs text-brown-600 dark:text-brown-100">Today: {user.today_chat ?? "—"}</p>
          </div>
          
          <div className="bg-white dark:bg-brown-900 rounded-xl p-4 border border-cream-200 dark:border-brown-700">
            <div className="flex items-center gap-3 mb-2">
              <Gamepad2 className="w-5 h-5 flex-none text-teal-500" />
              <span className="text-sm text-brown-600 dark:text-brown-100">Games</span>
            </div>
            <p className="text-2xl font-bold text-brown-800 dark:text-cream-100">{user.total_games}</p>
            <p className="text-xs text-brown-600 dark:text-brown-100">Today: {user.today_games ?? "—"}</p>
          </div>
          
          <div className="bg-white dark:bg-brown-900 rounded-xl p-4 border border-cream-200 dark:border-brown-700">
            <div className="flex items-center gap-3 mb-2">
              <GraduationCap className="w-5 h-5 flex-none text-teal-500" />
              <span className="text-sm text-brown-600 dark:text-brown-100">Quizzes</span>
            </div>
            <p className="text-2xl font-bold text-brown-800 dark:text-cream-100">{user.total_quizzes}</p>
            <p className="text-xs text-brown-600 dark:text-brown-100">Today: {user.today_quizzes ?? "—"}</p>
          </div>
          
          <div className="bg-white dark:bg-brown-900 rounded-xl p-4 border border-cream-200 dark:border-brown-700">
            <div className="flex items-center gap-3 mb-2">
              <MessageSquare className="w-5 h-5 flex-none text-teal-500" />
              <span className="text-sm text-brown-600 dark:text-brown-100">Conversations</span>
            </div>
            <p className="text-2xl font-bold text-brown-800 dark:text-cream-100">{user.total_conversations}</p>
          </div>
        </div>
        
        {/* Account Details */}
        <div className="bg-white dark:bg-brown-900 rounded-xl p-6 border border-cream-200 dark:border-brown-700">
          <h2 className="text-lg font-semibold text-brown-800 dark:text-cream-100 mb-4">Account details</h2>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,20rem),1fr))] gap-4">
            <div className="flex items-center gap-3">
              <Calendar className="w-5 h-5 flex-none text-brown-600 dark:text-brown-100" />
              <div>
                <p className="text-sm text-brown-600 dark:text-brown-100">Joined</p>
                <p className="font-medium text-brown-800 dark:text-cream-100">{dayAndTime(user.created_at)}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Clock className="w-5 h-5 flex-none text-brown-600 dark:text-brown-100" />
              <div>
                <p className="text-sm text-brown-600 dark:text-brown-100">Last sign-in</p>
                <p className="font-medium text-brown-800 dark:text-cream-100">{dayAndTime(user.last_sign_in)}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Activity className="w-5 h-5 flex-none text-green-500" />
              <div>
                <p className="text-sm text-brown-600 dark:text-brown-100">Last activity</p>
                <p className="font-medium text-brown-800 dark:text-cream-100">
                  {user.last_activity ? (
                    <>
                      {getRelativeTime(user.last_activity) || dayAndTime(user.last_activity)}
                      {getRelativeTime(user.last_activity) && (
                        <span className="text-xs text-brown-600 dark:text-brown-100 ml-1">
                          ({dayAndTime(user.last_activity)})
                        </span>
                      )}
                    </>
                  ) : (
                    '—'
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Crown className="w-5 h-5 flex-none text-brown-600 dark:text-brown-100" />
              <div>
                <p className="text-sm text-brown-600 dark:text-brown-100">Plan they pay for</p>
                <p className="font-medium text-brown-800 dark:text-cream-100">{paidPlan(user).text}</p>
              </div>
            </div>
          </div>
        </div>
        
        {/* Learning Preferences */}
        <div className="bg-white dark:bg-brown-900 rounded-xl p-6 border border-cream-200 dark:border-brown-700">
          <div className="flex items-center justify-between bigtext:flex-wrap mb-4">
            <h2 className="text-lg font-semibold text-brown-800 dark:text-cream-100 flex items-center gap-2">
              <Sliders className="w-5 h-5 flex-none text-coral-500" />
              Learning preferences
            </h2>
            {!editingPreferences && (
              <button
                onClick={startEditingPreferences}
                className="min-h-11 px-2 text-sm text-coral-700 [@media(hover:hover)]:hover:underline"
              >
                Edit
              </button>
            )}
          </div>
          
          {editingPreferences ? (
            <div className="space-y-4">
              <div>
                <label htmlFor="admin-skill-level" className="block text-sm font-medium text-brown-700 dark:text-brown-100 mb-2">
                  Skill level
                </label>
                <select
                  id="admin-skill-level"
                  value={selectedSkillLevel}
                  onChange={(e) => setSelectedSkillLevel(e.target.value)}
                  className="min-h-11 w-full p-2 rounded-lg border border-cream-200 dark:border-brown-600 bg-white dark:bg-brown-700 text-brown-800 dark:text-cream-100"
                >
                  <option value="beginner">🌱 Beginner</option>
                  <option value="intermediate">🌿 Intermediate</option>
                  <option value="advanced">🌳 Advanced</option>
                </select>
              </div>
              <div>
                <label htmlFor="admin-learning-goal" className="block text-sm font-medium text-brown-700 dark:text-brown-100 mb-2">
                  Learning goal
                </label>
                <select
                  id="admin-learning-goal"
                  value={selectedLearningGoal}
                  onChange={(e) => setSelectedLearningGoal(e.target.value)}
                  className="min-h-11 w-full p-2 rounded-lg border border-cream-200 dark:border-brown-600 bg-white dark:bg-brown-700 text-brown-800 dark:text-cream-100"
                >
                  <option value="conversation">💬 Daily Conversation</option>
                  <option value="culture">🌴 Culture & Heritage</option>
                  <option value="family">👨‍👩‍👧‍👦 Teach My Family</option>
                  <option value="travel">✈️ Travel to Guam</option>
                  <option value="all">✨ Everything!</option>
                </select>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => setEditingPreferences(false)}
                  className="min-h-11 flex-1 px-4 py-2 bg-cream-100 dark:bg-brown-700 text-brown-700 dark:text-brown-100 rounded-lg [@media(hover:hover)]:hover:bg-cream-200 dark:[@media(hover:hover)]:hover:bg-brown-600 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSavePreferences}
                  disabled={updatePreferences.isPending}
                  className="min-h-11 flex-1 px-4 py-2 bg-action text-white rounded-lg [@media(hover:hover)]:hover:opacity-90 transition-colors flex items-center justify-center gap-2"
                >
                  {updatePreferences.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  Save
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-4">
              <div className="p-3 bg-cream-50 dark:bg-brown-700/50 rounded-lg">
                <p className="text-xs text-brown-600 dark:text-brown-100 mb-1">Skill level</p>
                <p className="font-medium text-brown-800 dark:text-cream-100">
                  {user?.skill_level === 'beginner' && '🌱 Beginner'}
                  {user?.skill_level === 'intermediate' && '🌿 Intermediate'}
                  {user?.skill_level === 'advanced' && '🌳 Advanced'}
                  {!user?.skill_level && '—'}
                </p>
              </div>
              <div className="p-3 bg-cream-50 dark:bg-brown-700/50 rounded-lg">
                <p className="text-xs text-brown-600 dark:text-brown-100 mb-1">Learning goal</p>
                <p className="font-medium text-brown-800 dark:text-cream-100">
                  {user?.learning_goal === 'conversation' && '💬 Conversation'}
                  {user?.learning_goal === 'culture' && '🌴 Culture'}
                  {user?.learning_goal === 'family' && '👨‍👩‍👧‍👦 Family'}
                  {user?.learning_goal === 'travel' && '✈️ Travel'}
                  {user?.learning_goal === 'all' && '✨ Everything'}
                  {!user?.learning_goal && '—'}
                </p>
              </div>
              <div className="p-3 bg-cream-50 dark:bg-brown-700/50 rounded-lg">
                <p className="text-xs text-brown-600 dark:text-brown-100 mb-1">Welcome steps</p>
                <p className="font-medium text-brown-800 dark:text-cream-100">
                  {user?.onboarding_completed ? (
                    <span className="text-emerald-700 dark:text-emerald-300">✓ Completed</span>
                  ) : (
                    <span className="text-amber-800 dark:text-amber-300">Not completed</span>
                  )}
                </p>
              </div>
            </div>
          )}
        </div>
        
        <section aria-labelledby="welcome-steps" className="flex flex-col gap-3 rounded-xl border border-cream-200 bg-white p-4 dark:border-brown-700 dark:bg-brown-900 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <h2 id="welcome-steps" className="text-lg font-semibold text-brown-800 dark:text-cream-100">Welcome steps</h2>
            <p className="text-base text-muted">Ask this person the welcome questions again.</p>
          </div>
          <button type="button" onClick={() => setResetting({
            title: `Show ${fullName(user)} the welcome steps again?`, button: 'Show again', done: 'The welcome steps will show again.', changes: {},
            says: ['They will be asked for their level and goal the next time they open HåfaGPT. Their progress stays.'],
          })} className="action-button action-secondary min-h-11 w-full flex-none sm:w-40">Show again</button>
        </section>
        <ConfirmSheet action={resetting} pending={resetOnboarding.isPending} onCancel={() => setResetting(null)} onConfirm={() => void resetSteps()} />
        <ResultNote note={note} onDismiss={() => setNote(null)} />
      </div>
    </AdminLayout>
  );
}

export default AdminUserDetail;
