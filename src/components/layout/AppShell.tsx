import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import {
  Clapperboard,
  Compass,
  Gamepad2,
  Heart,
  Home,
  MessageSquare,
  PlusSquare,
  Settings,
  Shield,
  User,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useSocial } from "@/contexts/SocialContext";

export type AppNavId =
  | "feed"
  | "reels"
  | "explore"
  | "messages"
  | "games"
  | "activity"
  | "profile"
  | "admin"
  | "settings";

interface AppShellProps {
  children: ReactNode;
  activeNav: AppNavId;
  fullHeight?: boolean;
  hideMobileNav?: boolean;
}

export function AppShell({
  children,
  activeNav,
  fullHeight = false,
  hideMobileNav = false,
}: AppShellProps) {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { unreadNotifCount, openComposer } = useSocial();

  const primaryItems: Array<{
    id: AppNavId;
    label: string;
    icon: typeof Home;
    to: string;
  }> = [
    { id: "feed", label: "Feed", icon: Home, to: "/" },
    { id: "reels", label: "Reels", icon: Clapperboard, to: "/social?tab=reels" },
    { id: "explore", label: "Explore", icon: Compass, to: "/social?tab=explore" },
    { id: "messages", label: "Messages", icon: MessageSquare, to: "/chats" },
    { id: "games", label: "Games", icon: Gamepad2, to: "/games" },
  ];

  const secondaryItems: Array<{
    id: AppNavId | "create";
    label: string;
    icon: typeof Home;
    to?: string;
    badge?: number;
  }> = [
    { id: "create", label: "Create", icon: PlusSquare },
    {
      id: "activity",
      label: "Activity",
      icon: Heart,
      to: "/social?tab=activity",
      badge: unreadNotifCount,
    },
    { id: "profile", label: "Profile", icon: User, to: "/social?tab=profile" },
    ...(profile?.is_admin || profile?.is_moderator
      ? [
          {
            id: "admin" as const,
            label: profile.is_admin ? "Admin" : "Mod",
            icon: Shield,
            to: "/admin",
          },
        ]
      : []),
    { id: "settings", label: "Settings", icon: Settings, to: "/settings" },
  ];

  const mobileTabs: Array<{
    id: AppNavId;
    label: string;
    icon: typeof Home;
    to: string;
  }> = [
    { id: "feed", label: "Feed", icon: Home, to: "/" },
    { id: "reels", label: "Reels", icon: Clapperboard, to: "/social?tab=reels" },
    { id: "messages", label: "Messages", icon: MessageSquare, to: "/chats" },
    { id: "games", label: "Games", icon: Gamepad2, to: "/games" },
    { id: "profile", label: "Profile", icon: User, to: "/social?tab=profile" },
  ];

  return (
    <div
      className={`bg-black text-white flex flex-col md:flex-row w-full ${
        fullHeight ? "h-[100dvh] overflow-hidden" : "min-h-[100dvh]"
      }`}
    >
      {/* Unified Desktop / Tablet Left Navigation Rail */}
      <aside
        aria-label="Primary navigation"
        className="hidden md:flex md:flex-col md:w-[68px] lg:w-56 shrink-0 border-r border-white/[0.08] bg-[#050505] sticky top-0 h-[100dvh] px-2 lg:px-3 py-4 justify-between z-40"
      >
        <div className="flex flex-col gap-5">
          <button
            type="button"
            onClick={() => navigate("/")}
            aria-label="Syroo Home"
            className="flex items-center justify-center lg:justify-start gap-2.5 px-1 lg:px-3 h-9 text-left rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
          >
            <img src="/syroo-logo.svg" alt="Syroo" className="w-7 h-7 rounded-lg shrink-0" />
            <span className="hidden lg:inline font-syne text-lg font-bold tracking-tight text-white">
              Syroo
            </span>
          </button>

          <nav className="flex flex-col gap-1">
            {primaryItems.map(({ id, label, icon: Icon, to }) => {
              const active = activeNav === id;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`nav-${id}`}
                  aria-current={active ? "page" : undefined}
                  title={label}
                  onClick={() => navigate(to)}
                  className={`flex items-center justify-center lg:justify-start gap-3 px-0 lg:px-3 h-11 rounded-xl text-sm transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-white/[0.11] font-semibold text-white"
                      : "text-white/60 hover:text-white hover:bg-white/[0.06]"
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span className="hidden lg:inline">{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col gap-1 border-t border-white/[0.08] pt-3">
          {secondaryItems.map(({ id, label, icon: Icon, to, badge }) => {
            const active = activeNav === id;
            return (
              <button
                key={id}
                type="button"
                data-testid={`nav-${id}`}
                aria-current={active ? "page" : undefined}
                title={label}
                onClick={() => {
                  if (id === "create") {
                    openComposer(activeNav === "reels" ? "reel" : "post");
                  } else if (to) {
                    navigate(to);
                  }
                }}
                className={`flex items-center justify-center lg:justify-start gap-3 px-0 lg:px-3 h-10 rounded-xl text-sm transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? "bg-white/[0.11] font-semibold text-white"
                    : "text-white/60 hover:text-white hover:bg-white/[0.06]"
                }`}
              >
                <div className="relative shrink-0">
                  <Icon className="w-[19px] h-[19px]" />
                  {badge && badge > 0 ? (
                    <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                      {badge > 99 ? "99+" : badge}
                    </span>
                  ) : null}
                </div>
                <span className="hidden lg:inline">{label}</span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Route Content */}
      <div
        className={`flex-1 min-w-0 flex flex-col ${
          fullHeight ? "h-full min-h-0 overflow-hidden" : "min-h-[100dvh]"
        }`}
      >
        {children}
      </div>

      {/* Unified Mobile Bottom Navigation Bar (5 consistent tabs across every page) */}
      {!hideMobileNav && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 inset-x-0 h-14 bg-[#050505]/95 backdrop-blur-md border-t border-white/[0.08] grid grid-cols-5 items-center z-40"
        >
          {mobileTabs.map(({ id, label, icon: Icon, to }) => {
            const active = activeNav === id;
            return (
              <button
                key={id}
                type="button"
                data-testid={`mobile-nav-${id}`}
                aria-current={active ? "page" : undefined}
                onClick={() => navigate(to)}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] h-14 px-1 transition-colors min-w-0 ${
                  active ? "text-white" : "text-white/45 hover:text-white/75"
                }`}
              >
                <Icon className={`w-5 h-5 shrink-0 ${active ? "stroke-[2.25]" : ""}`} />
                <span className="text-[10px] font-medium truncate max-w-full">
                  {label}
                </span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}
