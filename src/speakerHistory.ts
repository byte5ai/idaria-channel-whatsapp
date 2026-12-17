import type { SpeakerHistoryStore } from '@idaria/channel-sdk';
import type { MemoryAccessor } from '@idaria/plugin-api';

const HISTORY_FILE = 'speaker-history.json';
const MAX_CHATS = 500;
const FLUSH_DELAY_MS = 2_000;

interface Entry {
  agentIds: Set<string>;
  lastAgentId?: string;
}

interface StoredEntry {
  agentIds: string[];
  lastAgentId?: string;
}

/**
 * Remembers which agents spoke in which WhatsApp chat, so the plain
 * name line (INV-4) is decided the same way after a restart. `get`/`record`
 * stay synchronous (the SDK contract); persistence is a debounced
 * write-through to the plugin-wide memory tree. Persistence failures only
 * cost a later redundant or missing name line, never an answer.
 */
export class PersistentSpeakerHistoryStore implements SpeakerHistoryStore {
  private readonly byChat = new Map<string, Entry>();
  private flushTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly memory: MemoryAccessor | undefined,
    private readonly onError: (message: string, error: unknown) => void = () => {},
  ) {}

  /** Load the persisted history. Call once at activation. */
  async load(): Promise<void> {
    if (!this.memory) return;
    try {
      if (!(await this.memory.exists(HISTORY_FILE))) return;
      const parsed = JSON.parse(await this.memory.readFile(HISTORY_FILE)) as Record<string, StoredEntry>;
      for (const [key, stored] of Object.entries(parsed)) {
        if (!Array.isArray(stored.agentIds)) continue;
        this.byChat.set(key, {
          agentIds: new Set(stored.agentIds.filter((id) => typeof id === 'string')),
          ...(typeof stored.lastAgentId === 'string' ? { lastAgentId: stored.lastAgentId } : {}),
        });
      }
    } catch (err) {
      this.onError('could not load speaker history', err);
    }
  }

  get(chatKey: string): { agentIds: ReadonlySet<string>; lastAgentId?: string } | undefined {
    return this.byChat.get(chatKey);
  }

  record(chatKey: string, agentId: string): void {
    const previous = this.byChat.get(chatKey);
    const agentIds = new Set(previous?.agentIds ?? []);
    agentIds.add(agentId);
    // Re-insert so the Map keeps recency order for the bounded eviction below.
    this.byChat.delete(chatKey);
    this.byChat.set(chatKey, { agentIds, lastAgentId: agentId });
    this.evictOldest();
    this.scheduleFlush();
  }

  /** Write pending changes now (deactivate). */
  async flush(): Promise<void> {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = undefined;
    }
    if (!this.memory) return;
    const out: Record<string, StoredEntry> = {};
    for (const [key, entry] of this.byChat) {
      out[key] = {
        agentIds: [...entry.agentIds],
        ...(entry.lastAgentId !== undefined ? { lastAgentId: entry.lastAgentId } : {}),
      };
    }
    try {
      await this.memory.writeFile(HISTORY_FILE, JSON.stringify(out));
    } catch (err) {
      this.onError('could not persist speaker history', err);
    }
  }

  private evictOldest(): void {
    while (this.byChat.size > MAX_CHATS) {
      const oldest = this.byChat.keys().next().value;
      if (oldest === undefined) return;
      this.byChat.delete(oldest);
    }
  }

  private scheduleFlush(): void {
    if (!this.memory || this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = undefined;
      void this.flush();
    }, FLUSH_DELAY_MS);
    this.flushTimer.unref?.();
  }
}
