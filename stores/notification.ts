import { create } from "zustand";

export type NotificationType = "success" | "error" | "warning" | "info";

export interface Notification {
  id: string;
  type: NotificationType;
  message: string;
  duration?: number;
  isExiting?: boolean;
}

interface NotificationState {
  notifications: Notification[];
  addNotification: (type: NotificationType, message: string, duration?: number) => void;
  removeNotification: (id: string) => void;
  clearAll: () => void;
}

let idCounter = 0;

export const useNotificationStore = create<NotificationState>((set) => ({
  notifications: [],

  addNotification: (type, message, duration = 3000) => {
    const id = `notification-${++idCounter}`;
    set((state) => ({
      notifications: [...state.notifications, { id, type, message, duration }],
    }));

    if (duration > 0) {
      setTimeout(() => {
        // 先标记为退出状态
        set((state) => ({
          notifications: state.notifications.map((n) =>
            n.id === id ? { ...n, isExiting: true } : n
          ),
        }));
        // 动画结束后移除
        setTimeout(() => {
          set((state) => ({
            notifications: state.notifications.filter((n) => n.id !== id),
          }));
        }, 200);
      }, duration);
    }
  },

  removeNotification: (id) => {
    // 先标记为退出状态
    set((state) => ({
      notifications: state.notifications.map((n) =>
        n.id === id ? { ...n, isExiting: true } : n
      ),
    }));
    // 动画结束后移除
    setTimeout(() => {
      set((state) => ({
        notifications: state.notifications.filter((n) => n.id !== id),
      }));
    }, 200);
  },

  clearAll: () => {
    set({ notifications: [] });
  },
}));

export const notify = {
  success: (message: string, duration?: number) =>
    useNotificationStore.getState().addNotification("success", message, duration),
  error: (message: string, duration?: number) =>
    useNotificationStore.getState().addNotification("error", message, duration),
  warning: (message: string, duration?: number) =>
    useNotificationStore.getState().addNotification("warning", message, duration),
  info: (message: string, duration?: number) =>
    useNotificationStore.getState().addNotification("info", message, duration),
};
