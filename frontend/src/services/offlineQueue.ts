import type { FetchArgs, FetchBaseQueryError } from '@reduxjs/toolkit/query';

export type QueuedTag = string | { type: string; id?: string | number } | null | undefined;

export interface QueuedMutation {
  id: string;
  endpointName: string;
  args: FetchArgs;
  tags: QueuedTag[] | null;
  createdAt: string;
}

export interface ReplayHandlers {
  onSuccess: (item: QueuedMutation) => void;
  onError: (item: QueuedMutation, error: FetchBaseQueryError) => void;
}

export function isNetworkError(error: FetchBaseQueryError): boolean {
  return error.status === 'FETCH_ERROR';
}

// Storage is the source of truth, so several tabs share one queue without overwriting each other.
export class OfflineQueue {
  private readonly storage: Storage;
  private readonly key: string;
  private snapshot: QueuedMutation[];
  private readonly listeners = new Set<() => void>();
  private replaying = false;

  constructor(storage: Storage, key: string) {
    this.storage = storage;
    this.key = key;
    this.snapshot = this.read();
  }

  getItems = (): QueuedMutation[] => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  refresh(): void {
    this.snapshot = this.read();
    this.emit();
  }

  enqueue(endpointName: string, args: FetchArgs): QueuedMutation {
    const item: QueuedMutation = {
      id: crypto.randomUUID(),
      endpointName,
      args,
      tags: null,
      createdAt: new Date().toISOString(),
    };
    this.update((items) => [...items, item]);
    return item;
  }

  setTags(id: string, tags: QueuedTag[]): void {
    this.update((items) => items.map((item) => (item.id === id ? { ...item, tags } : item)));
  }

  async replay(
    send: (item: QueuedMutation) => Promise<{ error?: FetchBaseQueryError }>,
    { onSuccess, onError }: ReplayHandlers,
  ): Promise<void> {
    if (this.replaying) {
      return;
    }
    this.replaying = true;
    try {
      for (let item = this.read()[0]; item; item = this.read()[0]) {
        const { error } = await send(item);
        if (error && isNetworkError(error)) {
          return;
        }
        // Re-read: tags may have been stored while the request was underway.
        const sent = this.read().find((i) => i.id === item.id) ?? item;
        this.update((items) => items.filter((i) => i.id !== item.id));
        if (error) {
          onError(sent, error);
        } else {
          onSuccess(sent);
        }
      }
    } finally {
      this.replaying = false;
    }
  }

  private read(): QueuedMutation[] {
    const raw = this.storage.getItem(this.key);
    return raw ? JSON.parse(raw) : [];
  }

  private update(change: (items: QueuedMutation[]) => QueuedMutation[]): void {
    this.snapshot = change(this.read());
    this.storage.setItem(this.key, JSON.stringify(this.snapshot));
    this.emit();
  }

  private emit(): void {
    this.listeners.forEach((listener) => listener());
  }
}
