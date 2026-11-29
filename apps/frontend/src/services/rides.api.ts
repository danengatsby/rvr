import type { ActiveRideFilters, PaginatedResponse, RideListFilters } from '@/types/api.types';
import type { Ride } from '@/types/ride.types';
import type { DispatcherRideCreateSchema } from '@taxi/shared';
import { api } from './api-client';
import { buildQueryConfig, toUserFacingError } from './api-helpers';
import type {
  PaymentRecord,
  PublicRideTrackingState,
  RideCancelReason,
  RideHistoryEntry,
  RideRating,
  RideRatingSchema,
  RideTrackingLink,
} from '@taxi/shared';

export const ridesApi = {
  async getRides(params?: RideListFilters): Promise<PaginatedResponse<Ride>> {
    try {
      const response = await api.get<{ data: PaginatedResponse<Ride> }>(
        '/api/rides',
        buildQueryConfig(params)
      );
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut încărca cursele.');
    }
  },

  async getActiveRides(params?: ActiveRideFilters): Promise<Ride[]> {
    try {
      const response = await api.get<{ data: Ride[] }>('/api/rides/active', buildQueryConfig(params));
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut încărca cursele active pentru dispecerat.');
    }
  },

  async getRideHistory(rideId: string): Promise<RideHistoryEntry[]> {
    try {
      const response = await api.get<{ data: RideHistoryEntry[] }>(`/api/rides/${rideId}/history`);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut încărca istoricul cursei.');
    }
  },

  async getRideTrackingLink(rideId: string): Promise<RideTrackingLink> {
    try {
      const response = await api.get<{ data: RideTrackingLink }>(`/api/rides/${rideId}/tracking-link`);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut genera linkul de urmărire.');
    }
  },

  async submitRideRating(rideId: string, payload: RideRatingSchema): Promise<RideRating> {
    try {
      const response = await api.post<{ data: RideRating }>(`/api/rides/${rideId}/rating`, payload);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut salva evaluarea cursei.');
    }
  },

  async reassignRide(rideId: string, payload: { driverId: string; reason: string }): Promise<Ride> {
    try {
      const response = await api.post<{ data: Ride }>(`/api/rides/${rideId}/reassign`, payload);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut reasigna cursa către alt șofer.');
    }
  },

  async cancelRide(rideId: string, payload: { reason: RideCancelReason; notes?: string }): Promise<Ride> {
    try {
      const response = await api.post<{ data: Ride }>(`/api/rides/${rideId}/cancel`, payload);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut anula cursa operațional.');
    }
  },

  async createPaymentIntent(rideId: string, receiptEmail: string): Promise<{ clientSecret: string }> {
    try {
      const response = await api.post<{ data: { clientSecret: string } }>('/api/payments/create-intent', {
        rideId,
        receiptEmail,
      });
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut porni plata cu cardul pentru cursa selectată.');
    }
  },

  async getRidePayment(rideId: string): Promise<PaymentRecord | null> {
    try {
      const response = await api.get<{ data: PaymentRecord | null }>(`/api/payments/${rideId}`);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut încărca detaliile plății pentru această cursă.');
    }
  },

  async refundRidePayment(rideId: string, reason: string): Promise<{ refundId: string }> {
    try {
      const response = await api.post<{ data: { refundId: string } }>(`/api/payments/${rideId}/refund`, {
        reason,
      });
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut iniția rambursarea plății.');
    }
  },

  async getPublicTrackingState(token: string): Promise<PublicRideTrackingState> {
    try {
      const response = await api.get<{ data: PublicRideTrackingState }>(`/api/tracking/${token}`);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut încărca tracking-ul public pentru această cursă.');
    }
  },

  async getPublicTrackingStatus(token: string): Promise<PublicRideTrackingState> {
    try {
      const response = await api.get<{ data: PublicRideTrackingState }>(`/api/tracking/${token}/status`);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut actualiza statusul public al cursei.');
    }
  },

  async createRide(payload: DispatcherRideCreateSchema): Promise<Ride> {
    try {
      const response = await api.post<{ data: Ride }>('/api/rides', payload);
      return response.data.data;
    } catch (error) {
      throw toUserFacingError(error, 'Nu am putut crea cursa.');
    }
  },
};
