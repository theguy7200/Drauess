import { useEffect, useState } from 'react';

export function useCountdown(endsAt: number | null): number {
  const [secondsLeft, setSecondsLeft] = useState<number>(() =>
    endsAt ? Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)) : 0,
  );

  useEffect(() => {
    if (!endsAt) {
      setSecondsLeft(0);
      return;
    }

    const update = () => {
      setSecondsLeft(Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)));
    };
    update();
    const id = window.setInterval(update, 250);
    return () => window.clearInterval(id);
  }, [endsAt]);

  return secondsLeft;
}
