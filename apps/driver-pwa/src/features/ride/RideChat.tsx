import { useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import type { ChatMessage } from '@taxi/shared';
import { createChatSocket } from '@/services/socket';

type ChatAck = {
  ok: boolean;
  error?: string;
};

type RideChatProps = {
  rideId: string;
  accessToken: string;
  currentUserId?: string;
};

const formatMessageTime = (value: string) =>
  new Date(value).toLocaleTimeString('ro-RO', {
    hour: '2-digit',
    minute: '2-digit',
  });

export const RideChat = ({ rideId, accessToken, currentUserId }: RideChatProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [draft, setDraft] = useState('');
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState('');
  const socketRef = useRef<Socket | null>(null);
  const isOpenRef = useRef(isOpen);
  const listRef = useRef<HTMLDivElement | null>(null);

  isOpenRef.current = isOpen;

  useEffect(() => {
    const socket = createChatSocket(rideId, accessToken);
    socketRef.current = socket;
    setMessages([]);
    setUnreadCount(0);
    setError('');

    const appendMessage = (message: ChatMessage) => {
      setMessages((current) =>
        current.some((existing) => existing.id === message.id)
          ? current
          : [...current, message].sort((left, right) => left.createdAt.localeCompare(right.createdAt))
      );

      if (!isOpenRef.current && message.senderId !== currentUserId) {
        setUnreadCount((count) => count + 1);
      }
    };

    socket.on('connect', () => {
      setIsConnected(true);
      setError('');
    });
    socket.on('disconnect', () => setIsConnected(false));
    socket.on('connect_error', () => {
      setIsConnected(false);
      setError('Chat-ul nu este disponibil momentan. Reîncercăm automat.');
    });
    socket.on('chat:history', (history: ChatMessage[]) => setMessages(history));
    socket.on('chat:message', appendMessage);
    socket.on('chat:error', (payload: { message?: string }) => {
      setError(payload?.message ?? 'A apărut o eroare în chat.');
    });
    socket.connect();

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [rideId, accessToken, currentUserId]);

  useEffect(() => {
    if (isOpen) {
      setUnreadCount(0);
      listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
    }
  }, [isOpen, messages.length]);

  return (
    <section className="panel chat-panel">
      <button type="button" className="chat-toggle" onClick={() => setIsOpen((open) => !open)} aria-expanded={isOpen}>
        <span>Chat cu dispeceratul</span>
        {unreadCount > 0 ? <span className="chat-unread">{unreadCount} nou{unreadCount === 1 ? '' : 'i'}</span> : null}
        <span className="chat-toggle-icon" aria-hidden="true">
          {isOpen ? '▲' : '▼'}
        </span>
      </button>

      {isOpen ? (
        <div className="chat-body">
          <div className="chat-messages" ref={listRef}>
            {messages.length === 0 ? (
              <p className="muted">Niciun mesaj încă. Scrie-i dispecerului dacă ai nevoie de ceva.</p>
            ) : (
              messages.map((message) => {
                const isOwn = message.senderId === currentUserId;

                return (
                  <div key={message.id} className={`chat-message ${isOwn ? 'chat-message-own' : ''}`.trim()}>
                    <span className="chat-meta">
                      {isOwn ? 'Tu' : message.senderName} · {formatMessageTime(message.createdAt)}
                    </span>
                    <p>{message.content}</p>
                  </div>
                );
              })
            )}
          </div>

          <form
            className="chat-compose"
            onSubmit={(event) => {
              event.preventDefault();
              const content = draft.trim();

              if (!content || !socketRef.current) {
                return;
              }

              setError('');
              socketRef.current.emit('chat:send', { content }, (response?: ChatAck) => {
                if (!response?.ok) {
                  setError(response?.error ?? 'Nu am putut trimite mesajul.');
                  return;
                }

                setDraft('');
              });
            }}
          >
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Mesaj pentru dispecerat..."
              maxLength={500}
              enterKeyHint="send"
            />
            <button type="submit" className="primary-button" disabled={!isConnected || draft.trim().length === 0}>
              Trimite
            </button>
          </form>
        </div>
      ) : null}

      {error ? <p className="field-error">{error}</p> : null}
    </section>
  );
};
