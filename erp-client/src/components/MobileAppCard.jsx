import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { Card, Button, Badge, Alert, useToast, Icons } from '../ui.jsx';

export default function MobileAppCard() {
  const toast = useToast();
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [netInfo, setNetInfo] = useState(null);

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    setIsStandalone(standalone);

    const onBeforeInstall = e => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    api.get('/org/network-info').then(setNetInfo).catch(() => {});
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  const installNativePrompt = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const res = await deferredPrompt.userChoice;
    if (res?.outcome === 'accepted') {
      toast.success('Career Line Coaching installed as an app!');
      setIsStandalone(true);
    }
    setDeferredPrompt(null);
  };

  const copyUrl = url => {
    navigator.clipboard?.writeText(url).then(() => toast.success('Copied mobile URL!')).catch(() => toast.info(url));
  };

  return (
    <Card
      title="Mobile Phone App (Android & iPhone)"
      subtitle="Install Career Line Coaching on your phone's home screen to run full-screen like a native mobile application"
      actions={
        isStandalone ? (
          <Badge color="green" dot>Installed App Mode</Badge>
        ) : deferredPrompt ? (
          <Button size="sm" onClick={installNativePrompt}>
            {Icons.download('w-4 h-4')} Install App
          </Button>
        ) : null
      }
    >
      <div className="space-y-4">
        {isStandalone ? (
          <Alert type="success">
            You are running Career Line Coaching in standalone mobile application mode.
          </Alert>
        ) : (
          <>
            {netInfo?.lan_urls?.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-brand-50/70 border border-brand-200 space-y-2">
                <div className="text-xs font-semibold text-brand-900">
                  1. Open on your phone (connected to the same Wi-Fi):
                </div>
                <div className="flex flex-wrap gap-2">
                  {netInfo.lan_urls.map(u => (
                    <div key={u} className="inline-flex items-center gap-2 bg-white border border-brand-200 rounded-xl px-3 py-1.5">
                      <code className="text-xs font-mono font-semibold text-brand-700">{u}</code>
                      <button type="button" onClick={() => copyUrl(u)}
                        className="text-xs font-medium text-slate-600 hover:text-brand-700 underline">
                        Copy
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="font-semibold text-slate-800 text-sm">Android (Chrome)</div>
                <ol className="list-decimal list-inside space-y-1 text-slate-600">
                  <li>Open the URL above in <strong>Chrome</strong> on your Android phone.</li>
                  <li>Tap the <strong>⋮ Menu</strong> (top right) → <strong>Add to Home screen</strong> / <strong>Install app</strong>.</li>
                  <li>Tap <strong>Install</strong> — Career Line Coaching appears in your app drawer as a full-screen app.</li>
                </ol>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="font-semibold text-slate-800 text-sm">iPhone / iPad (Safari)</div>
                <ol className="list-decimal list-inside space-y-1 text-slate-600">
                  <li>Open the URL above in <strong>Safari</strong> on your iPhone.</li>
                  <li>Tap the <strong>Share</strong> button (square with up arrow).</li>
                  <li>Tap <strong>Add to Home Screen</strong> → <strong>Add</strong> to launch full-screen like an app.</li>
                </ol>
              </div>
            </div>
          </>
        )}
      </div>
    </Card>
  );
}
