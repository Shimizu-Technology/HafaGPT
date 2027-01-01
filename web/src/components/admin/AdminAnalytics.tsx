import { useMemo, useState } from 'react';
import { 
  BarChart3, TrendingUp, Users, Loader2,
  MessageSquare, Gamepad2, GraduationCap, Sigma,
  BookOpen, Clock, Target, ArrowRight
} from 'lucide-react';
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, 
  Tooltip, Legend, ResponsiveContainer
} from 'recharts';
import { useUsageTrends, useUserGrowth, useFeatureUsage, useAdvancedAnalytics } from '../../hooks/useAdminQuery';
import { useTheme } from '../../hooks/useTheme';
import { AdminLayout } from './AdminLayout';
import { getQuizCategory } from '../../data/quizData';
import { savedGame } from '../../lib/gameRecords';
import { BarList } from './BarList';
import { daySpan, fillDailySeries, formatDayKey, periodDays } from '../../lib/adminDailySeries';

type Period = '7d' | '30d' | '90d';
const PERIODS: Record<Period, string> = { '7d': '7 days', '30d': '30 days', '90d': '90 days' };

/** Three lines that stay apart for every kind of colour sight, on the light and the dark card. */
const LINES = { light: ['#C8453C', '#0879A8', '#B07F10'], dark: ['#E0655B', '#2B97B5', '#BD8A1E'] };

/** The quiz or dictionary topic by its name, not its id. */
const quizName = (id: string) => {
  const topic = id.replace(/^dict-/, '').replace(/[-_]/g, ' ').replace(/^./, letter => letter.toUpperCase());
  return getQuizCategory(id)?.title ?? (topic && id.startsWith('dict-') ? `${topic} (dictionary)` : topic);
};

/** Each row with its part of all of them, the largest first. */
const shares = (counts: Record<string, number> | undefined, nameOf: (id: string) => string) => {
  const rows = Object.entries(counts ?? {}).map(([id, value]) => ({ id, name: nameOf(id), value })).sort((a, b) => b.value - a.value);
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  return { of: total, rows: rows.map(row => ({ ...row, note: `${total ? Math.round((row.value / total) * 100) : 0}%` })) };
};

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function AdminAnalytics() {
  const [period, setPeriod] = useState<Period>('30d');
  const chartInk = 'rgb(var(--muted))';
  const { theme } = useTheme();
  
  const { data: usageData, isLoading: usageLoading, isError: usageError } = useUsageTrends(period);
  const { data: growthData, isLoading: growthLoading, isError: growthError } = useUserGrowth(period);
  const { data: featureData, isLoading: featureLoading, isError: featureError } = useFeatureUsage();
  const { data: advancedData, isLoading: advancedLoading, isError: advancedError } = useAdvancedAnalytics(period);
  // Lay activity onto every day of the period so idle days read as zero.
  // The API reports the last Guam day it counted (window_end); the chart ends
  // there. An older API without window_end gets no invented days: usage plots
  // only its measured span and growth ends on its last row.
  const usageSeries = useMemo(() => {
    if (!usageData) return [];
    const rows = usageData.data ?? [];
    const zero = (date: string) => ({ date, chat_count: 0, game_count: 0, quiz_count: 0, active_users: 0 });
    if (usageData.window_end) return fillDailySeries(rows, periodDays(period), zero, usageData.window_end);
    if (!rows.length) return [];
    const first = rows[0].date;
    const last = rows[rows.length - 1].date;
    return fillDailySeries(rows, daySpan(first, last), zero, last);
  }, [usageData, period]);
  const growthSeries = useMemo(() => {
    const rows = growthData?.data ?? [];
    if (!rows.length) return [];
    const end = growthData?.window_end ?? rows[rows.length - 1].date;
    return fillDailySeries(rows, periodDays(period), (date, previous) => ({ date, new_users: 0, total_users: previous?.total_users ?? 0, premium_users: previous?.premium_users ?? 0 }), end);
  }, [growthData, period]);
  // React Query keeps the last good response when a refresh fails; say so.
  const showingStaleData = [
    [usageError, usageData], [growthError, growthData], [featureError, featureData], [advancedError, advancedData],
  ].some(([failed, retained]) => Boolean(failed && retained));
  // A successful response with no activity is an idle period, not missing data.
  const usageIdle = Boolean(usageData) && usageSeries.every(day => !day.chat_count && !day.game_count && !day.quiz_count);
  
  const isLoading = usageLoading || growthLoading || featureLoading || advancedLoading;
  
  // Prepare funnel data
  const funnelData = advancedData?.user_funnel ? [
    { name: 'Any activity', value: advancedData.user_funnel.total_users },
    { name: 'Chatted', value: advancedData.user_funnel.chatted },
    { name: 'Played a game', value: advancedData.user_funnel.played_game },
    { name: 'Took a quiz', value: advancedData.user_funnel.took_quiz },
    { name: '2+ recorded days', value: advancedData.user_funnel.returned },
  ] : [];
  
  // Get heatmap color based on intensity
  const getHeatmapColor = (value: number, max: number) => {
    if (max === 0) return 'bg-cream-100 dark:bg-brown-700';
    const intensity = value / max;
    if (intensity === 0) return 'bg-cream-100 dark:bg-brown-700';
    if (intensity < 0.25) return 'bg-teal-100 dark:bg-teal-900/30';
    if (intensity < 0.5) return 'bg-teal-300 dark:bg-teal-700/50';
    if (intensity < 0.75) return 'bg-teal-500 dark:bg-teal-600';
    return 'bg-teal-700 dark:bg-teal-500';
  };
  
  const gameShares = shares(featureData?.game_breakdown, type => savedGame(type).title);
  const quizShares = shares(featureData?.quiz_breakdown, quizName);
  const lines = LINES[theme];
  
  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-brown-800 dark:text-cream-100 flex items-center gap-3">
              <BarChart3 className="w-8 h-8 text-coral-500" />
              Analytics
            </h1>
            <p className="text-brown-600 dark:text-brown-300">
              Platform usage and growth metrics
            </p>
          </div>
          
          {/* Period Selector */}
          <div className="flex gap-2">
            {(['7d', '30d', '90d'] as Period[]).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                aria-pressed={period === p}
                className={`min-h-11 px-4 py-2 rounded-lg font-medium transition-colors ${
                  period === p
                    ? 'bg-action text-white'
                    : 'bg-white dark:bg-brown-900 text-brown-600 dark:text-brown-300 [@media(hover:hover)]:hover:bg-cream-100 dark:[@media(hover:hover)]:hover:bg-brown-700 border border-cream-200 dark:border-brown-700'
                }`}
              >
                {PERIODS[p]}
              </button>
            ))}
          </div>
        </div>

        {showingStaleData && (
          <p role="status" className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
            Couldn't refresh analytics. Showing the last data that loaded.
          </p>
        )}
        
        {isLoading ? (
          <div className="flex items-center justify-center min-h-[400px]">
            <Loader2 className="w-8 h-8 animate-spin text-coral-500" />
          </div>
        ) : (
          <>
            {/* Summary Cards */}
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-3 sm:gap-4">
              <div className="bg-white dark:bg-brown-900 rounded-xl p-4 border border-cream-200 dark:border-brown-700">
                <div className="flex items-center gap-3 mb-2">
                  <MessageSquare className="w-5 h-5 text-coral-500" />
                  <span className="text-sm text-brown-600 dark:text-brown-100">Chat messages</span>
                </div>
                <p className="text-2xl font-bold text-brown-800 dark:text-cream-100">
                  {usageData?.totals?.chat?.toLocaleString() ?? "—"}
                </p>
                <p className="text-xs text-brown-600 dark:text-brown-100">Last {PERIODS[period]}</p>
              </div>
              
              <div className="bg-white dark:bg-brown-900 rounded-xl p-4 border border-cream-200 dark:border-brown-700">
                <div className="flex items-center gap-3 mb-2">
                  <Gamepad2 className="w-5 h-5 text-teal-500" />
                  <span className="text-sm text-brown-600 dark:text-brown-100">Games played</span>
                </div>
                <p className="text-2xl font-bold text-brown-800 dark:text-cream-100">
                  {usageData?.totals?.games?.toLocaleString() ?? "—"}
                </p>
                <p className="text-xs text-brown-600 dark:text-brown-100">Last {PERIODS[period]}</p>
              </div>
              
              <div className="bg-white dark:bg-brown-900 rounded-xl p-4 border border-cream-200 dark:border-brown-700">
                <div className="flex items-center gap-3 mb-2">
                  <GraduationCap className="w-5 h-5 text-teal-500" />
                  <span className="text-sm text-brown-600 dark:text-brown-100">Completed quizzes</span>
                </div>
                <p className="text-2xl font-bold text-brown-800 dark:text-cream-100">
                  {usageData?.totals?.quizzes?.toLocaleString() ?? "—"}
                </p>
                <p className="text-xs text-brown-600 dark:text-brown-100">Last {PERIODS[period]}</p>
              </div>
              
              <div className="bg-white dark:bg-brown-900 rounded-xl p-4 border border-cream-200 dark:border-brown-700">
                <div className="flex items-center gap-3 mb-2">
                  <Users className="w-5 h-5 text-teal-500" />
                  <span className="text-sm text-brown-600 dark:text-brown-100">Total users</span>
                </div>
                <p className="text-2xl font-bold text-brown-800 dark:text-cream-100">
                  {growthData?.data?.[growthData.data.length - 1]?.total_users?.toLocaleString() ?? "—"}
                </p>
                <p className="text-xs text-brown-600 dark:text-brown-100">Current</p>
              </div>
            </div>
            
            {/* Usage Trends Chart */}
            <div className="bg-white dark:bg-brown-900 rounded-xl p-4 sm:p-6 border border-cream-200 text-brown-600 dark:border-brown-700 dark:text-brown-100">
              <h2 className="text-lg font-semibold text-brown-800 dark:text-cream-100 mb-4 flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-coral-500" />
                Daily usage
              </h2>
              {usageIdle && (
                <p className="mb-3 text-sm text-brown-600 dark:text-brown-100">No chats, games, or quizzes in this period.</p>
              )}
              {usageSeries.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={usageSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--muted) / 0.2)" />
                    <XAxis 
                      dataKey="date" 
                      tick={{ fontSize: 12, fill: 'currentColor' }}
                      tickFormatter={(value) => formatDayKey(String(value))}
                    />
                    <YAxis allowDecimals={false} domain={[0, 'auto']} tick={{ fontSize: 12, fill: 'currentColor' }} />
                    <Tooltip 
                      labelFormatter={(value) => formatDayKey(String(value), { month: 'long', day: 'numeric', year: 'numeric' })}
                      contentStyle={{ backgroundColor: '#2A1F1A', border: 'none', borderRadius: '8px' }}
                      labelStyle={{ color: '#fff' }}
                      itemStyle={{ color: '#f8fafc' }}
                    />
                    <Legend formatter={(value) => <span style={{ color: chartInk }}>{value}</span>} />
                    <Line type="monotone" dataKey="chat_count" name="Chat" stroke={lines[0]} strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="game_count" name="Games" stroke={lines[1]} strokeDasharray="6 3" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="quiz_count" name="Quizzes" stroke={lines[2]} strokeDasharray="2 3" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              ) : usageData ? null : (
                <div className="h-[300px] flex items-center justify-center text-brown-600 dark:text-brown-100">
                  Usage data couldn't be loaded. Try another period or refresh.
                </div>
              )}
            </div>
            
            {/* User Growth Chart */}
            <div className="bg-white dark:bg-brown-900 rounded-xl p-4 sm:p-6 border border-cream-200 text-brown-600 dark:border-brown-700 dark:text-brown-100">
              <h2 className="text-lg font-semibold text-brown-800 dark:text-cream-100 mb-4 flex items-center gap-2">
                <Users className="w-5 h-5 text-teal-500" />
                User growth
              </h2>
              {growthData?.data && growthData.data.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={growthSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--muted) / 0.2)" />
                    <XAxis 
                      dataKey="date" 
                      tick={{ fontSize: 12, fill: 'currentColor' }}
                      tickFormatter={(value) => formatDayKey(String(value))}
                    />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: 'currentColor' }} />
                    <Tooltip 
                      labelFormatter={(value) => formatDayKey(String(value), { month: 'long', day: 'numeric', year: 'numeric' })}
                      contentStyle={{ backgroundColor: '#2A1F1A', border: 'none', borderRadius: '8px' }}
                      labelStyle={{ color: '#fff' }}
                      itemStyle={{ color: '#f8fafc' }}
                    />
                    <Legend formatter={(value) => <span style={{ color: chartInk }}>{value}</span>} />
                    <Bar dataKey="new_users" name="New users" fill="rgb(var(--focus-role))" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-[300px] flex items-center justify-center text-brown-600 dark:text-brown-100">
                  No growth data available
                </div>
              )}
            </div>
            
            {/* Feature Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-brown-900 rounded-xl p-4 sm:p-6 border border-cream-200 dark:border-brown-700">
                <h2 className="text-lg font-semibold text-brown-800 dark:text-cream-100 mb-4 flex items-center gap-2">
                  <Gamepad2 className="w-5 h-5 text-teal-500" />
                  Games, all time
                </h2>
                {gameShares.rows.length > 0 ? <BarList {...gameShares} /> : (
                  <p className="text-base text-brown-600 dark:text-brown-100">No game data yet</p>
                )}
              </div>
              
              <div className="bg-white dark:bg-brown-900 rounded-xl p-4 sm:p-6 border border-cream-200 dark:border-brown-700">
                <h2 className="text-lg font-semibold text-brown-800 dark:text-cream-100 mb-4 flex items-center gap-2">
                  <GraduationCap className="w-5 h-5 text-teal-500" />
                  Quizzes, all time
                </h2>
                {quizShares.rows.length > 0 ? <BarList {...quizShares} /> : (
                  <p className="text-base text-brown-600 dark:text-brown-100">No quiz data yet</p>
                )}
              </div>
            </div>
            
            {/* All-Time Totals */}
            <div className="bg-cream-50 dark:bg-brown-900 rounded-xl p-4 sm:p-6 border border-cream-200 dark:border-brown-700">
              <h2 className="text-lg font-semibold text-brown-800 dark:text-cream-100 mb-4 flex items-center gap-2">
                <Sigma className="w-5 h-5 text-coral-500" />
                All-time platform totals
              </h2>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-4">
                <div className="text-center">
                  <p className="text-2xl font-bold tabular-nums text-brown-800 dark:text-cream-100 sm:text-3xl">
                    {featureData?.chat_total?.toLocaleString() ?? "—"}
                  </p>
                  <p className="text-sm text-brown-600 dark:text-brown-300">Chat messages</p>
                </div>
                <div className="text-center">
                  <p className="text-2xl font-bold tabular-nums text-brown-800 dark:text-cream-100 sm:text-3xl">
                    {featureData?.games_total?.toLocaleString() ?? "—"}
                  </p>
                  <p className="text-sm text-brown-600 dark:text-brown-300">Games played</p>
                </div>
                <div className="text-center">
                  <p className="text-2xl font-bold tabular-nums text-brown-800 dark:text-cream-100 sm:text-3xl">
                    {featureData?.quizzes_total?.toLocaleString() ?? "—"}
                  </p>
                  <p className="text-sm text-brown-600 dark:text-brown-300">Completed quizzes</p>
                </div>
                <div className="text-center">
                  <p className="text-2xl font-bold tabular-nums text-brown-800 dark:text-cream-100 sm:text-3xl">
                    {featureData?.conversations_total?.toLocaleString() ?? "—"}
                  </p>
                  <p className="text-sm text-brown-600 dark:text-brown-300">Conversations</p>
                </div>
              </div>
            </div>
            
            {/* Quiz Pass Rates */}
            <div className="bg-white dark:bg-brown-900 rounded-xl p-4 sm:p-6 border border-cream-200 dark:border-brown-700">
              <h2 className="text-lg font-semibold text-brown-800 dark:text-cream-100 mb-4 flex items-center gap-2">
                <Target className="w-5 h-5 text-teal-500" />
                Quiz pass rates
              </h2>
              <p className="mb-4 text-sm text-brown-600 dark:text-brown-100">Each bar shows the average score.</p>
              {advancedData?.quiz_pass_rates && advancedData.quiz_pass_rates.length > 0 ? (
                <div className="space-y-3">
                  {advancedData.quiz_pass_rates.map((quiz) => (
                    <div key={quiz.category} className="flex items-center gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-4">
                          <span className="min-w-0 text-sm font-medium text-brown-700 dark:text-brown-100 break-words">
                            {/* The server sends its title here, not its id. */}
                            {quiz.category || 'Unknown'}
                          </span>
                          <span className="text-sm text-brown-600 dark:text-brown-100">
                            Average score <strong className="text-brown-800 dark:text-cream-100">{quiz.avg_score}%</strong>
                          </span>
                        </div>
                        <div className="h-2 bg-cream-200 dark:bg-brown-700 rounded-full overflow-hidden">
                          <div 
                            className={`h-full rounded-full transition-[width,background-color] duration-300 ${
                              quiz.avg_score >= 70 ? 'bg-emerald-500' : 
                              quiz.avg_score >= 50 ? 'bg-amber-500' : 'bg-red-500'
                            }`}
                            style={{ width: `${quiz.avg_score}%` }}
                          />
                        </div>
                        <p className="text-xs text-brown-600 dark:text-brown-100 mt-0.5">
                          {quiz.attempts.toLocaleString()} attempts · {quiz.pass_rate}% passed
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="h-[200px] flex items-center justify-center text-brown-600 dark:text-brown-100">
                  No quiz data yet
                </div>
              )}
            </div>
            
            {/* Learning Path Progress */}
            <div className="bg-white dark:bg-brown-900 rounded-xl p-4 sm:p-6 border border-cream-200 dark:border-brown-700">
              <h2 className="text-lg font-semibold text-brown-800 dark:text-cream-100 mb-4 flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-emerald-500" />
                Learning path progress
              </h2>
              {advancedData?.learning_path_progress && advancedData.learning_path_progress.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {advancedData.learning_path_progress.map((topic) => (
                    <div 
                      key={topic.topic_id} 
                      className="bg-cream-50 dark:bg-brown-700/50 rounded-lg p-3"
                    >
                      <p className="text-sm font-medium text-brown-700 dark:text-brown-100 break-words mb-2">
                        {topic.topic_name}
                      </p>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 bg-cream-200 dark:bg-brown-600 rounded-full overflow-hidden">
                          <div 
                            className="h-full bg-teal-600 rounded-full"
                            style={{ width: `${topic.completion_rate}%` }}
                          />
                        </div>
                        <span className="text-xs font-bold text-brown-800 dark:text-cream-100">
                          {topic.completion_rate}%
                        </span>
                      </div>
                      <p className="text-xs text-brown-600 dark:text-brown-100 mt-1">
                        {topic.completed}/{topic.started} completed
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="h-[200px] flex items-center justify-center text-brown-600 dark:text-brown-100">
                  No learning path data yet
                </div>
              )}
            </div>
            
            {/* Peak Hours Heatmap */}
            <div className="bg-white dark:bg-brown-900 rounded-xl p-4 sm:p-6 border border-cream-200 dark:border-brown-700">
              <h2 className="text-lg font-semibold text-brown-800 dark:text-cream-100 mb-4 flex items-center gap-2">
                <Clock className="w-5 h-5 text-amber-500" />
                Peak activity hours
                <span className="text-xs font-normal text-brown-600 dark:text-brown-100 ml-2">
                  Last {PERIODS[period]}
                </span>
              </h2>
              {advancedData?.peak_hours ? (
                <div tabIndex={0} role="group" aria-label="Peak activity hours" className="overflow-x-auto rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role">
                  {/* All 24 hours fit on a phone. Only at a large text size is there something to scroll to. */}
                  <div className="min-w-[15.5rem]">
                    {/* Hour labels */}
                    <div className="flex mb-1 ml-12">
                      {[0, 3, 6, 9, 12, 15, 18, 21].map((hour) => (
                        <div key={hour} className="flex-1 whitespace-nowrap text-xs max-sm:even:invisible text-brown-600 dark:text-brown-100">
                          {hour === 0 ? '12am' : hour === 12 ? '12pm' : hour > 12 ? `${hour-12}pm` : `${hour}am`}
                        </div>
                      ))}
                    </div>
                    {/* Heatmap grid */}
                    {advancedData.peak_hours.map((dayData, dayIndex) => (
                      <div key={dayIndex} className="flex items-center gap-1 mb-1">
                        <span className="w-10 text-xs text-brown-600 dark:text-brown-100 text-right pr-2">
                          {DAYS[dayIndex]}
                        </span>
                        <div className="flex flex-1 gap-px sm:gap-0.5">
                          {dayData.map((count, hourIndex) => (
                            <div
                              key={hourIndex}
                              className={`flex-1 h-5 rounded-sm ${getHeatmapColor(count, advancedData.peak_hours_max)} transition-colors`}
                              title={`${DAYS[dayIndex]} ${hourIndex}:00 - ${count} activities`}
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                    {/* Legend */}
                    <div className="flex items-center justify-end gap-2 mt-3">
                      <span className="text-xs text-brown-600 dark:text-brown-100">Less</span>
                      <div className="w-4 h-4 rounded bg-cream-100 dark:bg-brown-700" />
                      <div className="w-4 h-4 rounded bg-teal-100 dark:bg-teal-900/30" />
                      <div className="w-4 h-4 rounded bg-teal-300 dark:bg-teal-700/50" />
                      <div className="w-4 h-4 rounded bg-teal-500 dark:bg-teal-600" />
                      <div className="w-4 h-4 rounded bg-teal-700 dark:bg-teal-500" />
                      <span className="text-xs text-brown-600 dark:text-brown-100">More</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="h-[200px] flex items-center justify-center text-brown-600 dark:text-brown-100">
                  No activity data yet
                </div>
              )}
            </div>
            
            {/* User Funnel */}
            <div className="bg-white dark:bg-brown-900 rounded-xl p-4 sm:p-6 border border-cream-200 dark:border-brown-700">
              <h2 className="text-lg font-semibold text-brown-800 dark:text-cream-100 mb-4 flex items-center gap-2">
                <ArrowRight className="w-5 h-5 text-teal-500" />
                Learning activity reach
              </h2>
              <p className="mb-4 text-sm text-brown-600 dark:text-brown-100">Independent activity counts in this period. Learners can use tools in any order; these percentages describe reach, not conversion between steps.</p>
              <p className="mb-4 text-xs text-brown-600 dark:text-brown-100">Recorded days use Guam time and saved chat, game, and quiz events. Lessons retain their start, completion, and latest activity dates; earlier repeat visits may be missing.</p>
              {funnelData.length > 0 && funnelData[0].value > 0 ? (
                <BarList of={funnelData[0].value} rows={funnelData.map(stage => ({ ...stage, id: stage.name, note: `${Math.round((stage.value / funnelData[0].value) * 100)}%` }))} />
              ) : (
                <div className="h-[200px] flex items-center justify-center text-brown-600 dark:text-brown-100">
                  No learning activity yet
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </AdminLayout>
  );
}

export default AdminAnalytics;
