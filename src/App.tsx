import { lazy, Suspense, useEffect } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { CallProvider } from "@/contexts/CallContext";
import { CallOverlay } from "@/components/calls/CallOverlay";
import { GroupCallProvider } from "@/contexts/GroupCallContext";
import { GroupCallOverlay } from "@/components/calls/GroupCallOverlay";
import { GamesProvider } from "@/contexts/GamesContext";
import { GameRoomOverlay } from "@/components/games/GameRoomOverlay";
import { GameInviteToast } from "@/components/games/GameInviteToast";
import { SocialProvider } from "@/contexts/SocialContext";
import { CreateSocialModal } from "@/components/social/CreateSocialModal";
import { PWAProvider } from "@/contexts/PWAContext";
import { OfflineIndicator } from "@/components/pwa/PWAInstallCard";
import { SyrooSplash } from "@/components/layout/SyrooSplash";
import { applyAppearanceToDocument, loadUserPreferences } from "@/lib/preferences/userPreferences";
import { AuthSkeleton, ChatSkeleton, SettingsSkeleton, AdminSkeleton } from "@/components/ChatSkeleton";

const Index = lazy(() => import("./pages/Index"));
const Auth = lazy(() => import("./pages/Auth"));
const Settings = lazy(() => import("./pages/Settings"));
const Admin = lazy(() => import("./pages/Admin"));
const Games = lazy(() => import("./pages/Games"));
const Social = lazy(() => import("./pages/Social"));
const Download = lazy(() => import("./pages/Download"));
const Promo = lazy(() => import("./pages/Promo"));
const NotFound = lazy(() => import("./pages/NotFound"));

const queryClient = new QueryClient();

const StartupSplashGate = () => {
  const { loading, profile } = useAuth();
  useEffect(() => {
    const prefs = loadUserPreferences(profile?.id);
    applyAppearanceToDocument(prefs.appearance);
  }, [profile?.id]);
  return <SyrooSplash authReady={!loading} />;
};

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
      <Route path="/" element={<Social />} />
      <Route path="/chats" element={<Index />} />
      <Route path="/social" element={<Social />} />
      <Route path="/profile/:username" element={<Social />} />
      <Route path="/auth" element={<Auth />} />
      <Route path="/download" element={<Download />} />
      <Route path="/promo" element={<Promo />} />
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
          <StartupSplashGate />
          <CallProvider>
            <GroupCallProvider>
              <GamesProvider>
                <SocialProvider>
                  <BrowserRouter basename={import.meta.env.BASE_URL}>
                    <AppRoutes />
                    <OfflineIndicator />
                    <CallOverlay />
                    <GroupCallOverlay />
                    <GameRoomOverlay />
                    <GameInviteToast />
                    <CreateSocialModal />
                  </BrowserRouter>
                </SocialProvider>
              </GamesProvider>
            </GroupCallProvider>
          </CallProvider>
        </AuthProvider>
      </PWAProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
