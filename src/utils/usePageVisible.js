import { useEffect, useState } from 'react';

// Whether the game's tab is the one on screen. The countdowns (a dome's 10 seconds, the
// Marking Bench's 30) pause while it isn't - a player who switches to a chat or another
// app mid-round shouldn't come back to spoilt cookies or an auto-submitted marking.
export default function usePageVisible() {
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || document.visibilityState !== 'hidden');
  useEffect(() => {
    const update = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return visible;
}
