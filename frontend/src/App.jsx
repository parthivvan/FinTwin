import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate, Link, useLocation } from 'react-router-dom';
import { useFinTwin } from './store/FinTwinContext';
import Navbar from './components/Navbar';
import ErrorBoundary from './components/ErrorBoundary';
import PageFallback from './components/PageFallback';

const LandingPage = lazy(() => import('./pages/LandingPage'));
const DecisionPage = lazy(() => import('./pages/DecisionPage'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const DashboardPage = lazy(() => import('./DashboardPage'));
const ChatPage = lazy(() => import('./ChatPage'));
const ScenariosPage = lazy(() => import('./pages/ScenariosPage'));
const RecordsPage = lazy(() => import('./pages/RecordsPage'));
const AgentsPage = lazy(() => import('./pages/AgentsPage'));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'));
const TermsPage = lazy(() => import('./pages/TermsPage'));

export default function App() {
  const {
    user,
    setUser,
    months,
    setMonths,
    profile,
    chat,
    setChat,
    theme,
    toggleTheme,
    forecast,
    pieData,
    graphMetric,
    setGraphMetric,
    graphSpan,
    setGraphSpan,
    graphType,
    setGraphType,
    summaryCards,
    question,
    setQuestion,
    handleQuestionSend,
    loading,
    backendOnline,
    modelAnswer,
    latestInsight,
    handleQuickDemo,
    demoMonths,
  } = useFinTwin();

  const activeUser = user || { name: 'Guest Explorer', email: 'guest@fintwin.ai' };

  const commonProps = {
    user: activeUser,
    setUser,
    months,
    setMonths,
    profile,
    chat,
    setChat,
    theme,
    toggleTheme,
    forecast,
    pieData,
    graphMetric,
    setGraphMetric,
    graphSpan,
    setGraphSpan,
    graphType,
    setGraphType,
    summaryCards,
    question,
    setQuestion,
    handleQuestionSend,
    loading,
    backendOnline,
    modelAnswer,
    latestInsight,
    demoMonths,
  };

  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const decisionView =
    ['/chat', '/dashboard', '/agents', '/scenarios'].includes(location.pathname) &&
    Boolean(params.get('decision'));
  const horizon = !decisionView && ['/', '/dashboard', '/scenarios'].includes(location.pathname);
  const isChat = location.pathname === '/chat' && !decisionView;

  return (
    <div className={horizon ? 'horizon' : `app-shell main-app-shell ${isChat ? 'chat-page-active' : ''}`}>
      <Navbar
        horizon={horizon}
        user={user}
        setUser={setUser}
        theme={theme}
        toggleTheme={toggleTheme}
        backendOnline={backendOnline}
        monthsCount={months.length}
        onQuickDemo={handleQuickDemo}
        isSeeded={Boolean(user?.isDemo || localStorage.getItem('fintwinai:token') === 'demo-token')}
      />

      <main className={horizon ? 'hz-main' : `main-content-outlet ${isChat ? 'chat-page-active' : ''}`}>
        <ErrorBoundary>
          <Suspense fallback={<PageFallback />}>
            <Routes>
              <Route path="/decision" element={<DecisionPage />} />
              <Route
                path="/"
                element={<LandingPage onQuickDemo={handleQuickDemo} {...commonProps} user={user} />}
              />
              <Route
                path="/dashboard"
                element={decisionView ? <DecisionPage /> : <DashboardPage {...commonProps} user={user} />}
              />
              <Route
                path="/login"
                element={
                  <AuthPage user={user} setUser={setUser} setMonths={setMonths} demoMonths={demoMonths} />
                }
              />
              <Route
                path="/auth"
                element={
                  <AuthPage user={user} setUser={setUser} setMonths={setMonths} demoMonths={demoMonths} />
                }
              />
              <Route path="/chat" element={decisionView ? <DecisionPage /> : <ChatPage {...commonProps} />} />
              <Route
                path="/scenarios"
                element={decisionView ? <DecisionPage /> : <ScenariosPage {...commonProps} user={user} />}
              />
              <Route path="/records" element={<RecordsPage {...commonProps} />} />
              <Route
                path="/agents"
                element={decisionView ? <DecisionPage /> : <AgentsPage {...commonProps} />}
              />
              <Route path="/privacy" element={<PrivacyPage {...commonProps} />} />
              <Route path="/terms" element={<TermsPage {...commonProps} />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
        {!isChat && (
          <footer className="site-links">
            {horizon && <span>FinTwinAI · Illustrative projections</span>}
            <Link to="/privacy">Privacy policy</Link>
            <Link to="/terms">Terms of service</Link>
          </footer>
        )}
      </main>
    </div>
  );
}
