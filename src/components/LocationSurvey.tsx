import React, { useEffect, useState } from 'react';
import { SERVICE_RADIUS_KM, markSurveyDone, surveyDone } from '../lib/location';
import { useLocation } from '../context/LocationContext';

export const LocationSurvey: React.FC = () => {
  const { place, settled, served } = useLocation();
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!settled || surveyDone()) return;
    setOpen(true);
  }, [settled]);

  const close = () => {
    markSurveyDone();
    setOpen(false);
  };

  const submit = async (answer: 'yes' | 'adjust' | 'notify' | 'no') => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/surveys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          answer,
          source: place?.source ?? 'unknown',
          label: place?.label ?? '',
          comment,
          lat: place?.lat,
          lng: place?.lng,
          accuracy: place?.accuracy,
          inServiceArea: served === true,
        }),
      });
      // 503 means the table or service role is not set up yet; still remember the answer locally.
      if (!res.ok && res.status !== 503) {
        throw new Error('save failed');
      }
      close();
      return true;
    } catch {
      setError('Could not save that just now. You can dismiss this and continue.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  const inArea = served === true;

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-4 bg-black/30">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="location-survey-title"
        className="w-full max-w-md rounded-2xl bg-white border border-black/[0.08] shadow-xl p-5"
      >
        <h2 id="location-survey-title" className="text-lg font-semibold text-[#1D1D1F]">
          {inArea ? 'Is this the right area?' : 'We currently work in Chirala'}
        </h2>
        <p className="mt-2 text-sm text-[#86868B] leading-relaxed">
          {inArea
            ? `We detected ${place?.label || 'your location'}, inside the ${SERVICE_RADIUS_KM} km Chirala service area. Confirm it, or adjust the pin if this is not your street.`
            : `We detected ${place?.label || 'your location'}, outside the ${SERVICE_RADIUS_KM} km Chirala area. You can still adjust the pin if this looks wrong.`}
        </p>

        <label htmlFor="location-survey-comment" className="mt-4 block text-xs font-semibold text-[#1D1D1F]">
          Optional note
        </label>
        <textarea
          id="location-survey-comment"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={500}
          rows={2}
          className="mt-1 w-full rounded-lg border border-black/[0.08] px-3 py-2 text-sm text-[#1D1D1F] focus:outline-none focus:ring-1 focus:ring-[#0071E3]"
        />

        {error && <p className="mt-2 text-xs font-semibold text-red-900">{error}</p>}

        <div className="mt-4 flex flex-col gap-2">
          {inArea ? (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={() => void submit('yes')}
                className="min-h-[44px] rounded-lg bg-[#0071E3] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                Yes, this is my area
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  void submit('adjust').then((saved) => {
                    if (!saved) return;
                    if (document.getElementById('booking')) {
                      document.getElementById('booking')?.scrollIntoView({ behavior: 'smooth' });
                    } else {
                      window.location.assign('/#booking');
                    }
                  });
                }}
                className="min-h-[44px] rounded-lg border border-[#D2D2D7] text-sm font-semibold text-[#1D1D1F] cursor-pointer"
              >
                I need to adjust the pin
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={() => void submit('notify')}
                className="min-h-[44px] rounded-lg bg-[#0071E3] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                Tell me if you expand here
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void submit('no')}
                className="min-h-[44px] rounded-lg border border-[#D2D2D7] text-sm font-semibold text-[#1D1D1F] cursor-pointer"
              >
                No thanks
              </button>
            </>
          )}
          <button
            type="button"
            onClick={close}
            className="min-h-[40px] text-xs font-semibold text-[#86868B] hover:text-[#1D1D1F] cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
};
