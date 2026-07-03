"use client";

import { useNotificationStore } from "@/stores/notification";
import { LiquidGlass } from "@/components/ui";

const animationStyles = `
  @keyframes toast-in {
    0% { opacity: 0; transform: translateY(-20px) scale(0.9); }
    100% { opacity: 1; transform: translateY(0) scale(1); }
  }
  @keyframes toast-out {
    0% { opacity: 1; transform: translateY(0) scale(1); }
    100% { opacity: 0; transform: translateY(-10px) scale(0.95); }
  }
  .toast-enter {
    animation: toast-in 0.3s cubic-bezier(0.21, 1.02, 0.73, 1) forwards;
  }
  .toast-exit {
    animation: toast-out 0.2s ease-out forwards;
  }
`;

export function Toast() {
  const { notifications } = useNotificationStore();

  if (notifications.length === 0) return null;

  return (
    <>
      <style>{animationStyles}</style>
      <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[200] flex flex-col items-center gap-2">
        {notifications.map((notification) => (
          <div
            key={notification.id}
            className={`${notification.isExiting ? "toast-exit" : "toast-enter"}`}
          >
            <LiquidGlass borderRadius={999}>
              <p className="px-4 py-2 text-sm text-foreground">
                {notification.message}
              </p>
            </LiquidGlass>
          </div>
        ))}
      </div>
    </>
  );
}
