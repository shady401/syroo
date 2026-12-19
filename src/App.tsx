import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { CallProvider } from "@/contexts/CallContext";
import { CallOverlay } from "@/components/calls/CallOverlay";
import { GroupCallProvider } from "@/contexts/GroupCallContext";
import { GroupCallOverlay } from "@/components/calls/GroupCallOverlay";
import { GamesProvider } from "@/contexts/GamesContext";
import { GameRoomOverlay } from "@/components/games/GameRoomOverlay";
import { GameInviteToast } from "@/components/games/GameInviteToast";
import { PWAProvider } from "@/contexts/PWAContext";
import { OfflineIndicator } from "@/components/pwa/PWAInstallCard";
import { AuthSkeleton, ChatSkeleton, SettingsSkeleton, AdminSkeleton } from "@/components/ChatSkeleton";

const Index = lazy(() => import("./pages/Index"));
const Auth = lazy(() => import("./pages/Auth"));
const Settings = lazy(() => import("./pages/Settings"));
const Admin = lazy(() => import("./pages/Admin"));
const Games = lazy(() => import("./pages/Games"));
const Download = lazy(() => import("./pages/Download"));
const NotFound = lazy(() => import("./pages/NotFound"));

const queryClient = new QueryClient();

const RouteSuspenseFallback = () => {
  const { pathname } = useLocation();
  if (pathname === "/auth" || pathname === "/download") return <AuthSkeleton />;
  if (pathname === "/settings") return <SettingsSkeleton />;
  if (pathname === "/admin") return <AdminSkeleton />;
  return <ChatSkeleton />;
};

const AppRoutes = () => (
  <Suspense fallback={<RouteSuspenseFallback />}>
    <Routes>
      <Route path="/" element={<Index />} />
      <Route path="/auth" element={<Auth />} />
      <Route path="/download" element={<Download />} />
      <Route path="/settings" element={<Settings />} />
      <Route path="/games" element={<Games />} />
      <Route path="/admin" element={<Admin />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  </Suspense>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <PWAProvider>
        <AuthProvider>
          <CallProvider>
            <GroupCallProvider>
              <GamesProvider>
                <BrowserRouter basename={import.meta.env.BASE_URL}>
                  <AppRoutes />
                  <OfflineIndicator />
                  <CallOverlay />
                  <GroupCallOverlay />
                  <GameRoomOverlay />
                  <GameInviteToast />
                </BrowserRouter>
              </GamesProvider>
            </GroupCallProvider>
          </CallProvider>
        </AuthProvider>
      </PWAProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
