"use client";

import { CheckCircle, AlertCircle, AlertTriangle, Info } from "lucide-react";
import { useNotificationStore, type NotificationType } from "@/stores/notification";

const iconMap: Record<NotificationType, typeof CheckCircle> = {
  success: CheckCircle,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
};

const colorMap: Record<NotificationType, string> = {
  success: "bg-green-500/90 text-white",
  error: "bg-red-500/90 text-white",
  warning: "bg-yellow-500/90 text-white",
  info: "bg-blue-500/90 text-white",
};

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
      <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[200] flex flex-col items-center gap-2">
        {notifications.map((notification) => {
          const Icon = iconMap[notification.type];
          return (
            <div
              key={notification.id}
              className={`${notification.isExiting ? "toast-exit" : "toast-enter"} flex items-center gap-2 rounded-full px-4 py-2 shadow-lg ${colorMap[notification.type]}`}
            >
              <Icon className="h-4 w-4" />
              <p className="text-sm">{notification.message}</p>
            </div>
          );
        })}
      </div>
    </>
  );
}
