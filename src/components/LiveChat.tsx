import React, { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { INITIAL_CHAT_MESSAGES, KENYAN_TRADER_NAMES } from '../data/defaults';
import { ChatMessage, UserAccount } from '../types/market';

interface LiveChatProps {
  user: UserAccount | null;
  onLoginClick: () => void;
}

const SIM_COMMENTS = [
  'EUR/USD has great momentum today.',
  'Locked in +80% payout on the 10-second window!',
  'Remember to manage your stake size carefully.',
  'AI Scanner just flagged a clean BUY setup.',
  'Who else is joining the Nairobi 24H Sprint tournament?',
];

export const LiveChat: React.FC<LiveChatProps> = ({ user, onLoginClick }) => {
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_CHAT_MESSAGES);
  const [input, setInput] = useState('');
  const [onlineCount, setOnlineCount] = useState(2341);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const id = setInterval(() => {
      setOnlineCount((c) => c + Math.floor(Math.random() * 9) - 4);
    }, 6000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      const isSys = Math.random() > 0.55;
      const name = KENYAN_TRADER_NAMES[Math.floor(Math.random() * KENYAN_TRADER_NAMES.length)];
      const newMsg: ChatMessage = isSys
        ? {
            id: `sim-sys-${Date.now()}`,
            user_id: null,
            username: 'System',
            message: `System: ${name.replace('.', '')} has successfully withdrawn $ ${(12 + Math.random() * 110).toFixed(2)}. Congratulations! ✅`,
            type: 'system_simulated',
            created_at: new Date().toISOString(),
          }
        : {
            id: `sim-usr-${Date.now()}`,
            user_id: `sim-${Math.random()}`,
            username: name.replace(/[^a-zA-Z0-9]/g, '') + '254',
            message: SIM_COMMENTS[Math.floor(Math.random() * SIM_COMMENTS.length)],
            type: 'user',
            created_at: new Date().toISOString(),
          };
      setMessages((prev) => [...prev.slice(-45), newMsg]);
    }, 18000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = () => {
    const text = input.trim();
    if (!text || !user) return;
    const msg: ChatMessage = {
      id: `usr-${Date.now()}`,
      user_id: user.id,
      username: user.username,
      message: text,
      type: 'user',
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, msg]);
    setInput('');
  };

  return (
    <div className="w-full h-full bg-white dark:bg-[#0a0f1c] flex flex-col">
      <div className="px-4 py-2.5 bg-gray-50 dark:bg-[#111827] border-b border-gray-200 dark:border-[#1f2937] flex items-center justify-between shrink-0">
        <div className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
          Live Chat
        </div>
        <div className="text-xs font-mono text-gray-500">{onlineCount.toLocaleString()} Online</div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2 bg-white dark:bg-[#0a0f1c]">
        {messages.map((m) => {
          const isSystem = m.type !== 'user';
          const isMine = Boolean(user && m.user_id === user.id);
          if (isSystem) {
            const isTour = m.type === 'tournament';
            return (
              <div
                key={m.id}
                className={`py-1.5 px-2.5 rounded-lg text-xs leading-relaxed border ${
                  isTour
                    ? 'bg-amber-400/10 border-amber-400/30 text-amber-700 dark:text-amber-200 font-semibold'
                    : 'bg-emerald-500/10 border-emerald-500/20 text-gray-700 dark:text-gray-300'
                }`}
              >
                {m.message}
              </div>
            );
          }

          const d = new Date(m.created_at);
          const timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

          return (
            <div key={m.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
              {!isMine && (
                <span className="text-[11px] text-[#3b82f6] font-bold mb-0.5 px-1">
                  {m.username}
                </span>
              )}
              <div
                className={`max-w-[85%] px-3 py-1.5 rounded-2xl text-xs leading-relaxed ${
                  isMine
                    ? 'bg-[var(--theme-accent)] text-black rounded-br-sm font-semibold'
                    : 'bg-gray-100 dark:bg-[#1f2937] text-gray-800 dark:text-gray-200 rounded-bl-sm'
                }`}
              >
                {m.message}
              </div>
              <span className="text-[10px] font-mono text-gray-500 mt-0.5 px-1">{timeStr}</span>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-gray-200 dark:border-[#1f2937] bg-gray-50 dark:bg-[#111827] p-2.5 shrink-0">
        {user ? (
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="Say something…"
              maxLength={300}
              className="flex-1 bg-white dark:bg-[#1f2937] border border-gray-300 dark:border-[#374151] focus:border-[var(--theme-accent)] rounded-full px-3 py-2 text-xs text-gray-900 dark:text-white placeholder:text-gray-500 focus:outline-none transition-colors"
            />
            <button
              type="button"
              onClick={handleSend}
              disabled={!input.trim()}
              aria-label="Send message"
              className="w-8 h-8 rounded-full bg-[var(--theme-accent)] hover:bg-[var(--theme-accent-hover)] disabled:opacity-40 text-black flex items-center justify-center shrink-0 transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onLoginClick}
            className="text-xs text-gray-500 hover:text-[var(--theme-accent)] text-center w-full italic py-1 transition-colors"
          >
            Login to join the chat
          </button>
        )}
      </div>
    </div>
  );
};
