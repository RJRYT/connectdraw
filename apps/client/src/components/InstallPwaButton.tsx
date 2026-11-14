import { useEffect, useState } from 'react';
import { Download, Info } from 'lucide-react';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

type Props = { compact?: boolean };

export function InstallPwaButton({ compact = false }: Props) {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [showIosHelp, setShowIosHelp] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    const ios =
      /iphone|ipad|ipod/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    setInstalled(standalone);
    setIsIos(ios && !standalone);

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPromptEvent(null);
      setShowIosHelp(false);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (installed || (!promptEvent && !isIos)) return null;

  const install = async () => {
    if (isIos && !promptEvent) {
      setShowIosHelp((current) => !current);
      return;
    }
    if (!promptEvent) return;
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome !== 'accepted') setPromptEvent(null);
  };

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={install}
        className={compact ? 'tool inline-flex items-center gap-1.5' : 'primary'}
      >
        {isIos && !promptEvent ? (
          <Info size={compact ? 14 : 16} />
        ) : (
          <Download size={compact ? 14 : 16} />
        )}
        {compact
          ? isIos && !promptEvent
            ? 'Install help'
            : 'Install'
          : isIos && !promptEvent
            ? 'How to install'
            : 'Install ConnectDraw'}
      </button>
      {showIosHelp && (
        <p className="max-w-xs text-xs leading-relaxed text-slate-500">
          In Safari, tap Share, choose “Add to Home Screen”, then tap Add.
        </p>
      )}
    </div>
  );
}
