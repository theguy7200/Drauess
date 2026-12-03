import { Paintbrush, Sparkles } from 'lucide-react';
import { useCountdown } from '../../hooks/useCountdown';

interface WordPickerModalProps {
  isDrawer: boolean;
  drawerNickname: string;
  wordChoices?: string[];
  endsAt: number | null;
  onSelectWord: (word: string) => void;
}

export function WordPickerModal({
  isDrawer,
  drawerNickname,
  wordChoices,
  endsAt,
  onSelectWord,
}: WordPickerModalProps) {
  const secondsLeft = useCountdown(endsAt);

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center rounded-3xl bg-slate-950/65 p-4 backdrop-blur-sm animate-float-in">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        {isDrawer ? (
          <>
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">
              <Sparkles className="h-6 w-6" />
            </div>
            <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Choose a Word to Draw
            </h3>
            <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
              Auto-picking in <span className="font-mono font-bold">{secondsLeft}s</span>
            </p>
            <div className="mt-5 grid gap-2.5">
              {(wordChoices ?? []).map((word) => (
                <button
                  key={word}
                  type="button"
                  onClick={() => onSelectWord(word)}
                  className="rounded-2xl border-2 border-indigo-200 bg-indigo-50/70 px-4 py-3 text-base font-extrabold capitalize text-indigo-700 transition hover:-translate-y-0.5 hover:border-indigo-500 hover:bg-indigo-600 hover:text-white active:scale-95 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200 dark:hover:border-indigo-400 dark:hover:bg-indigo-600 dark:hover:text-white cursor-pointer"
                >
                  {word}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-300">
              <Paintbrush className="h-6 w-6 animate-bounce" />
            </div>
            <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              {drawerNickname} is picking a word...
            </h3>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Get ready to guess! ({secondsLeft}s)
            </p>
          </>
        )}
      </div>
    </div>
  );
}
