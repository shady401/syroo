import { Fragment } from "react";

interface RichCaptionProps {
  text: string;
  onTagClick?: (tag: string) => void;
  onMentionClick?: (username: string) => void;
  className?: string;
}

export function RichCaption({ text, onTagClick, onMentionClick, className = "" }: RichCaptionProps) {
  if (!text) return null;
  const parts = text.split(/(#[a-zA-Z0-9_]+|@[a-zA-Z0-9_]+)/g);

  return (
    <span className={className}>
      {parts.map((part, idx) => {
        if (part.startsWith("#") && part.length > 1) {
          const tag = part.slice(1).toLowerCase();
          return (
            <button
              key={idx}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onTagClick?.(tag);
              }}
              className="text-sky-400 hover:text-sky-300 font-normal transition-colors"
            >
              {part}
            </button>
          );
        }
        if (part.startsWith("@") && part.length > 1) {
          const uname = part.slice(1).toLowerCase();
          return (
            <button
              key={idx}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMentionClick?.(uname);
              }}
              className="text-white/90 hover:text-white font-medium underline-offset-2 hover:underline transition-colors"
            >
              {part}
            </button>
          );
        }
        return <Fragment key={idx}>{part}</Fragment>;
      })}
    </span>
  );
}
