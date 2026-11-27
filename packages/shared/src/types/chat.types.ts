import type { UserRole } from './auth.types.js';

export type ChatMessage = {
  id: string;
  rideId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  content: string;
  createdAt: string;
};
