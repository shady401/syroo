import { Plus } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useSocial } from "@/contexts/SocialContext";
import { SocialAvatar } from "./SocialAvatar";

interface StoriesTrayProps {
  onOpenStoryGroup: (authorId: string) => void;
}

export function StoriesTray({ onOpenStoryGroup }: StoriesTrayProps) {
  const { profile } = useAuth();
  const { storyGroups, profilesById, openComposer } = useSocial();

  const myGroup = profile ? storyGroups.find((g) => g.author_id === profile.id) : undefined;
  const otherGroups = storyGroups.filter((g) => g.author_id !== profile?.id);

  return (
    <section
      aria-label="Stories"
      className="flex items-center gap-4 overflow-x-auto pb-3 pt-1 px-1 scrollbar-none border-b border-white/[0.08]"
    >
      {/* Current user story slot */}
      <div className="flex flex-col items-center gap-1.5 shrink-0 w-[72px]">
        <div className="relative">
          <button
            type="button"
            onClick={() => (myGroup ? onOpenStoryGroup(myGroup.author_id) : openComposer("story"))}
            aria-label={myGroup ? "View your story" : "Create your story"}
            className="focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-full transition-transform active:scale-95"
          >
            <SocialAvatar
              profile={profile}
              size="lg"
              storyState={myGroup ? (myGroup.hasUnseen ? "unseen" : "seen") : "none"}
            />
          </button>
          <button
            type="button"
            onClick={() => openComposer("story")}
            aria-label="Add a new story"
            className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-white text-black border-2 border-[#050505] flex items-center justify-center hover:bg-zinc-200 transition-colors"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
          </button>
        </div>
        <span className="text-[11px] text-white/75 truncate max-w-full">Your story</span>
      </div>

      {/* Other users' active stories */}
      {otherGroups.map((group) => {
        const author = profilesById[group.author_id];
        if (!author) return null;
        return (
          <button
            key={group.author_id}
            type="button"
            onClick={() => onOpenStoryGroup(group.author_id)}
            aria-label={`View ${author.username}'s story`}
            className="flex flex-col items-center gap-1.5 shrink-0 w-[72px] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-xl transition-transform active:scale-95"
          >
            <SocialAvatar
              profile={author}
              size="lg"
              storyState={group.hasUnseen ? "unseen" : "seen"}
            />
            <span
              className={`text-[11px] truncate max-w-full ${
                group.hasUnseen ? "text-white font-medium" : "text-white/50"
              }`}
            >
              {author.username}
            </span>
          </button>
        );
      })}
    </section>
  );
}
