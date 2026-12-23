import { useMutation, useQueryClient } from '@tanstack/react-query';
import { bffFetch } from '@/lib/bffClient';

interface RateBookingPayload {
  bookingId: string;
  rating: number; // 1 to 5
  reviewText?: string;
  expectedVersion: number;
}

export function useRateBooking() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ bookingId, rating, reviewText, expectedVersion }: RateBookingPayload) => {
      return bffFetch(`/bookings/${encodeURIComponent(bookingId)}/transition`, {
        method: 'POST',
        idempotencyKey: crypto.randomUUID(),
        body: { action: 'rate', rating, feedback: reviewText, expectedVersion },
      });
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['booking', variables.bookingId] });
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
    },
  });
}






