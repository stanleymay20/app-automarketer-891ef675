import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import Landing from "./pages/Landing";
import Dashboard from "./pages/Dashboard";
import Reality from "./pages/Reality";

import CreatePost from "./pages/CreatePost";
import Onboarding from "./pages/Onboarding";
import Apps from "./pages/Apps";
import Content from "./pages/Content";
import Calendar from "./pages/Calendar";
import Analytics from "./pages/Analytics";
import WeeklyReports from "./pages/WeeklyReports";
import Settings from "./pages/Settings";
import ChatGPTConnect from "./pages/ChatGPTConnect";
import AutopilotSettings from "./pages/AutopilotSettings";
import DawnAutopilotSettings from "./pages/DawnAutopilotSettings";
import Auth from "./pages/Auth";
import ResetPassword from "./pages/ResetPassword";
import OAuthCallback from "./pages/OAuthCallback";
import Revenue from "./pages/Revenue";
import Funding from "./pages/Funding";
import Investors from "./pages/Investors";
import FirstClient from "./pages/FirstClient";
import Audience from "./pages/Audience";
import LandingPage from "./pages/LandingPage";
import AppLanding from "./pages/AppLanding";
import Intelligence from "./pages/Intelligence";
import MarketIntelligence from "./pages/MarketIntelligence";
import Prospects from "./pages/Prospects";
import Distribution from "./pages/Distribution";
import Orchestrator from "./pages/Orchestrator";
import QuantivisLoiCampaign from "./pages/QuantivisLoiCampaign";
import ContentIntelligence from "./pages/ContentIntelligence";
import Today from "./pages/Today";
import Inbox from "./pages/Inbox";
import Review from "./pages/Review";
import Meetings from "./pages/Meetings";
import Proposals from "./pages/Proposals";
import CustomerSuccess from "./pages/CustomerSuccess";
import RevenueCommand from "./pages/RevenueCommand";
import Nurture from "./pages/Nurture";
import BookMarketing from "./pages/BookMarketing";
import Unsubscribe from "./pages/Unsubscribe";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }
  
  if (!user) {
    return <Navigate to="/auth" replace />;
  }
  
  return <>{children}</>;
}

function AppRoutes() {
  const { user } = useAuth();

  return (
    <Routes>
      <Route path="/" element={user ? <ProtectedRoute><Reality /></ProtectedRoute> : <Landing />} />
      <Route path="/index" element={<Navigate to="/" replace />} />
      <Route path="/auth" element={user ? <Navigate to="/" replace /> : <Auth />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      <Route path="/oauth/callback" element={<OAuthCallback />} />
      <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
      <Route path="/today" element={<ProtectedRoute><Today /></ProtectedRoute>} />
      <Route path="/first-client" element={<ProtectedRoute><FirstClient /></ProtectedRoute>} />
      <Route path="/create" element={<ProtectedRoute><CreatePost /></ProtectedRoute>} />
      <Route path="/onboarding" element={<ProtectedRoute><Onboarding /></ProtectedRoute>} />
      <Route path="/apps" element={<ProtectedRoute><Apps /></ProtectedRoute>} />
      <Route path="/apps/:id/landing" element={<ProtectedRoute><AppLanding /></ProtectedRoute>} />
      <Route path="/content" element={<ProtectedRoute><Content /></ProtectedRoute>} />
      <Route path="/calendar" element={<ProtectedRoute><Calendar /></ProtectedRoute>} />
      <Route path="/analytics" element={<ProtectedRoute><Analytics /></ProtectedRoute>} />
      <Route path="/weekly-reports" element={<ProtectedRoute><WeeklyReports /></ProtectedRoute>} />
      <Route path="/intelligence" element={<ProtectedRoute><Intelligence /></ProtectedRoute>} />
      <Route path="/revenue" element={<ProtectedRoute><Revenue /></ProtectedRoute>} />
      <Route path="/audience" element={<ProtectedRoute><Audience /></ProtectedRoute>} />
      <Route path="/market-intelligence" element={<ProtectedRoute><MarketIntelligence /></ProtectedRoute>} />
      <Route path="/prospects" element={<ProtectedRoute><Prospects /></ProtectedRoute>} />
      <Route path="/inbox" element={<ProtectedRoute><Inbox /></ProtectedRoute>} />
      <Route path="/review" element={<ProtectedRoute><Review /></ProtectedRoute>} />
      <Route path="/meetings" element={<ProtectedRoute><Meetings /></ProtectedRoute>} />
      <Route path="/proposals" element={<ProtectedRoute><Proposals /></ProtectedRoute>} />
      <Route path="/customer-success" element={<ProtectedRoute><CustomerSuccess /></ProtectedRoute>} />
      <Route path="/revenue-command" element={<ProtectedRoute><RevenueCommand /></ProtectedRoute>} />
      <Route path="/distribution" element={<ProtectedRoute><Distribution /></ProtectedRoute>} />
      <Route path="/book-marketing" element={<ProtectedRoute><BookMarketing /></ProtectedRoute>} />
      <Route path="/orchestrator" element={<ProtectedRoute><Orchestrator /></ProtectedRoute>} />
      <Route path="/campaigns/quantivis-loi" element={<ProtectedRoute><QuantivisLoiCampaign /></ProtectedRoute>} />
      <Route path="/content-intelligence" element={<ProtectedRoute><ContentIntelligence /></ProtectedRoute>} />
      <Route path="/funding" element={<ProtectedRoute><Funding /></ProtectedRoute>} />
      <Route path="/funding/investors" element={<ProtectedRoute><Investors /></ProtectedRoute>} />
      <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
      <Route path="/chatgpt-connect" element={<ChatGPTConnect />} />
      <Route path="/settings/autopilot" element={<ProtectedRoute><AutopilotSettings /></ProtectedRoute>} />
      <Route path="/settings/dawn-autopilot" element={<ProtectedRoute><DawnAutopilotSettings /></ProtectedRoute>} />
      <Route path="/nurture" element={<ProtectedRoute><Nurture /></ProtectedRoute>} />
      <Route path="/unsubscribe" element={<Unsubscribe />} />
      <Route path="/lp/:slug" element={<LandingPage />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
