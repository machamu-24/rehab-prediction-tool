import { Minimize, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

declare global {
  interface Window {
    rehabDesktopWindow?: {
      watchFullScreen: (callback: (fullScreen: boolean) => void) => () => void;
      leaveFullScreen: () => void;
      close: () => void;
    };
  }
}

export function DesktopWindowControls() {
  const [fullScreen, setFullScreen] = useState(false);
  const desktopWindow = window.rehabDesktopWindow;

  useEffect(
    () => desktopWindow?.watchFullScreen(setFullScreen),
    [desktopWindow]
  );

  if (!desktopWindow || !fullScreen) return null;

  return (
    <div
      role="group"
      aria-label="全画面の操作"
      className="fixed bottom-3 left-3 z-40 flex gap-1 rounded-lg border bg-card p-1 shadow-sm"
    >
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => desktopWindow.leaveFullScreen()}
      >
        <Minimize aria-hidden="true" />
        全画面を解除
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => desktopWindow.close()}
      >
        <X aria-hidden="true" />
        アプリを終了
      </Button>
    </div>
  );
}
