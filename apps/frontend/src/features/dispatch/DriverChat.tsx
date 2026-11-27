import { useEffect, useMemo, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { createChatSocket } from '@/services/socket';
import { useAuthStore } from '@/store/authStore';
import type { ChatMessage } from '@/types/chat.types';
import type { Ride } from '@/types/ride.types';

type DriverChatProps = {
  rides: Ride[];
  selectedRideId?: string;
  onSelectRide: (rideId: string) => void;
};

type ChatAck = {
  ok: boolean;
  error?: string;
};

const formatMessageTime = (value: string) =>
  new Date(value).toLocaleTimeString('ro-RO', {
    hour: '2-digit',
    minute: '2-digit',
  });

export const DriverChat = ({ rides, selectedRideId, onSelectRide }: DriverChatProps) => {
  const accessToken = useAuthStore((state) => state.accessToken);
  const currentUser = useAuthStore((state) => state.user);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [connectionError, setConnectionError] = useState('');
  const [sendError, setSendError] = useState('');
  const [isConnected, setIsConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const currentRide = useMemo(
    () => rides.find((ride) => ride.id === selectedRideId) ?? rides[0],
    [rides, selectedRideId]
  );

  useEffect(() => {
    if (!selectedRideId && rides[0]) {
      onSelectRide(rides[0].id);
    }
  }, [onSelectRide, rides, selectedRideId]);

  useEffect(() => {
    if (!currentRide?.id || !accessToken) {
      setMessages([]);
      setIsConnected(false);
      setConnectionError('');
      return;
    }

    const socket = createChatSocket(currentRide.id, accessToken);
    socketRef.current = socket;
    setMessages([]);
    setSendError('');
    setConnectionError('');

    const appendMessage = (message: ChatMessage) => {
      setMessages((currentMessages) => {
        const existingMessage = currentMessages.find((currentMessage) => currentMessage.id === message.id);

        if (existingMessage) {
          return currentMessages;
        }

        return [...currentMessages, message].sort((left, right) => left.createdAt.localeCompare(right.createdAt));
      });
    };

    socket.on('connect', () => {
      setIsConnected(true);
      setConnectionError('');
    });
    socket.on('disconnect', () => {
      setIsConnected(false);
    });
    socket.on('connect_error', (error) => {
      setIsConnected(false);
      setConnectionError(error.message || 'Nu am putut conecta chat-ul live.');
    });
    socket.on('chat:history', (history: ChatMessage[]) => {
      setMessages(history);
    });
    socket.on('chat:message', appendMessage);
    socket.on('chat:error', (payload: { message?: string }) => {
      setConnectionError(payload.message ?? 'A apărut o eroare în chat.');
    });

    socket.connect();

    return () => {
      socket.off('connect');
      socket.off('disconnect');
      socket.off('connect_error');
      socket.off('chat:history');
      socket.off('chat:message', appendMessage);
      socket.off('chat:error');
      socket.disconnect();
      if (socketRef.current === socket) {
        socketRef.current = null;
      }
    };
  }, [accessToken, currentRide?.id]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  if (rides.length === 0) {
    return <div className="empty-state">Selectează sau creează o cursă activă pentru a deschide conversația live.</div>;
  }

  if (!currentRide) {
    return <div className="empty-state">Nu există o cursă selectată pentru chat.</div>;
  }

  return (
    <div className="chat-shell">
      <div className="chat-toolbar">
        <div>
          <strong>{currentRide.pickupAddress}</strong>
          <div className="muted">{currentRide.dropoffAddress}</div>
        </div>
        <Select value={currentRide.id} onChange={(event) => onSelectRide(event.target.value)}>
          {rides.map((ride) => (
            <option key={ride.id} value={ride.id}>
              {ride.pickupAddress} → {ride.dropoffAddress}
            </option>
          ))}
        </Select>
      </div>

      <div className={`status-chip ${isConnected ? 'status-chip-disponibil' : 'status-chip-offline'}`}>
        {isConnected ? 'Chat conectat' : 'Chat offline'}
      </div>

      {connectionError ? <div className="field-error">{connectionError}</div> : null}

      <div ref={scrollRef} className="chat-thread chat-thread-scroll">
        {messages.length === 0 ? (
          <div className="empty-state">Nu există mesaje pentru această cursă. Conversația începe la primul mesaj trimis.</div>
        ) : (
          messages.map((message) => {
            const isOutbound = currentUser?.id === message.senderId;

            return (
              <div
                key={message.id}
                className={`chat-message ${isOutbound ? 'chat-message-outbound' : ''}`.trim()}
              >
                <div className="chat-message-meta">
                  <strong>{isOutbound ? 'Tu' : message.senderName}</strong>
                  <span>{formatMessageTime(message.createdAt)}</span>
                </div>
                <div>{message.content}</div>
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

          setSendError('');
          socketRef.current.emit('chat:send', { content }, (response?: ChatAck) => {
            if (!response?.ok) {
              setSendError(response?.error ?? 'Nu am putut trimite mesajul.');
              return;
            }

            setDraft('');
          });
        }}
      >
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Scrie un mesaj pentru șofer..."
          maxLength={500}
        />
        <Button type="submit" disabled={!isConnected || draft.trim().length === 0}>
          Trimite
        </Button>
      </form>

      {sendError ? <div className="field-error">{sendError}</div> : null}
    </div>
  );
};
