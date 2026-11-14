import { useEffect, useState } from 'react';
import { Check, Download } from 'lucide-react';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

function isAppInstalled() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  );
}

function isIosDevice() {
  return (
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export function usePwaInstall() {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(isAppInstalled);
  const [installRequested, setInstallRequested] = useState(false);
  const [isIos] = useState(isIosDevice);

  useEffect(() => {
    const displayMode = window.matchMedia('(display-mode: standalone)');
    const syncInstalledStatus = () => {
      const currentStatus = isAppInstalled();
      setInstalled(currentStatus);
      if (currentStatus) setInstallRequested(false);
    };
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallRequested(false);
      setPromptEvent(null);
    };

    displayMode.addEventListener('change', syncInstalledStatus);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      displayMode.removeEventListener('change', syncInstalledStatus);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const requestInstall = async () => {
    if (!promptEvent) return;
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    setPromptEvent(null);
    setInstallRequested(choice.outcome === 'accepted');
  };

  return {
    installed,
    installRequested,
    isIos,
    canPromptInstall: promptEvent !== null,
    requestInstall,
  };
}

type Props = {
  install: ReturnType<typeof usePwaInstall>;
  compact?: boolean;
};

export function InstallPwaButton({ install, compact = false }: Props) {
  const [showInstructions, setShowInstructions] = useState(false);
  const [installError, setInstallError] = useState('');
  const { installed, installRequested, isIos, canPromptInstall, requestInstall } = install;

  const onInstallClick = async () => {
    setInstallError('');
    if (!canPromptInstall) {
      setShowInstructions((current) => !current);
      return;
    }

    try {
      await requestInstall();
    } catch {
      setInstallError('Could not open the installation prompt. Use your browser menu instead.');
      setShowInstructions(true);
    }
  };

  const status = installed
    ? 'Installed on this device'
    : installRequested
      ? 'Install request accepted; waiting for confirmation'
      : canPromptInstall
        ? 'Ready to install'
        : 'Not installed';

  return (
    <section className={`install-card${compact ? ' install-card-compact' : ''}`}>
      <div>
        <h2>Install ConnectDraw</h2>
        <p>{status}</p>
      </div>
      {installed ? (
        <span className="install-complete" aria-label="App installed">
          <Check size={16} /> Installed
        </span>
      ) : (
        <button type="button" className="primary" onClick={onInstallClick}>
          <Download size={16} /> Install
        </button>
      )}
      {!installed && !canPromptInstall && showInstructions && (
        <p className="install-instructions">
          {isIos
            ? 'In Safari, tap Share, then choose “Add to Home Screen”.'
            : 'Use your browser menu to choose “Install app” or “Add to Home Screen”, if available.'}
        </p>
      )}
      {installError && (
        <p className="install-instructions" role="alert">
          {installError}
        </p>
      )}
    </section>
  );
}
