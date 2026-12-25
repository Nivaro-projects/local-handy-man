import React, { useCallback, useEffect, useState } from 'react';
import { commissionFor, type CommissionRule } from '../../lib/jobRules';
import { commissionService, type SavedRule } from '../../services/commissionService';
import { setServiceActive, useServices } from '../../services/serviceCatalog';
import type { TechnicianRecord } from '../../types';
import { AuthNote, OutlineField } from '../auth/AuthFields';
import { Popup } from '../ui/Popup';
import { Panel, primaryButton, quietButton } from './parts';

const EXAMPLE = 350;
const LIMIT = { percentage: 50, fixed: 5000 };
const rateText = (r: CommissionRule) => (r.config_type === 'percentage' ? `${r.rate}%` : `₹${r.fixed_fee} a job`);

interface AdminRatesProps {
  technicians: TechnicianRecord[];
  onAdd: () => void;
}

/** Services and what Nivaro takes from each. One list, because one decides the other. */
export const AdminRates: React.FC<AdminRatesProps> = ({ technicians, onAdd }) => {
  const services = useServices();
  const [rules, setRules] = useState<SavedRule[] | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  /** undefined: closed. null: the rate for every service. */
  const [editing, setEditing] = useState<string | null | undefined>(undefined);
  const [closing, setClosing] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRules(await commissionService.rules());
      setError('');
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);
  useEffect(() => void load(), [load]);

  const base = rules?.find((r) => r.service_name === null);
  const own = (name: string) => rules?.find((r) => r.service_name === name);

  const run = async (work: () => Promise<void>, done: string) => {
    setError('');
    setNotice('');
    try {
      await work();
      setNotice(done);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <Panel
      title="Services and commission"
      note="Commission is worked out when a technician finishes a job. A new rate applies to jobs finished after you save it, never to old ones."
      action={<button type="button" className={primaryButton} onClick={onAdd}>Add a service</button>}
    >
      {error && <AuthNote tone="error" className="mb-4">{error}</AuthNote>}
      {notice && <AuthNote tone="ok" className="mb-4">{notice}</AuthNote>}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-hairline">
        <div>
          <p className="text-lg font-semibold">Usual rate</p>
          <p className="text-base text-ink-secondary">
            {base
              ? `${rateText(base)}. On a ₹${EXAMPLE} job, Nivaro gets ₹${commissionFor(EXAMPLE, '', [base])}.`
              : rules ? 'Not set. Nivaro earns nothing until you set it.' : 'Loading'}
          </p>
        </div>
        <button type="button" className={quietButton} disabled={!rules} onClick={() => setEditing(null)}>Change usual rate</button>
      </div>
      <ul>
        {services.map((s) => {
          const rule = own(s.name);
          const ready = technicians.filter((t) => t.serviceCategory === s.name && t.status === 'Approved').length;
          return (
            <li key={s.name} className="py-5 border-b border-hairline last:border-0 last:pb-0 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-lg font-semibold">{s.name}{!s.is_active && <span className="font-normal text-ink-secondary"> (switched off)</span>}</p>
                <p className="text-base text-ink-secondary">
                  {rule ? `Own rate: ${rateText(rule)}` : 'Usual rate'}.{' '}
                  {ready ? `${ready} approved ${ready === 1 ? 'technician' : 'technicians'}.` : 'No approved technician yet.'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={quietButton} disabled={!rules} onClick={() => setEditing(s.name)}>Change rate</button>
                <button
                  type="button"
                  className={quietButton}
                  onClick={() => (s.is_active ? setClosing(s.name) : void run(() => setServiceActive(s.name, true), `${s.name} can be booked again.`))}
                >
                  {s.is_active ? 'Switch off' : 'Switch on'}
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {editing !== undefined && (
        <RatePopup
          service={editing}
          rule={editing === null ? base : own(editing)}
          fallback={base}
          onClose={() => setEditing(undefined)}
          onSaved={async (message) => {
            setEditing(undefined);
            setNotice(message);
            await load();
          }}
        />
      )}
      <Popup
        open={closing !== null}
        onClose={() => setClosing(null)}
        title={`Switch off ${closing}?`}
        text="Customers cannot book it until you switch it on again. Bookings already made stay."
      >
        <button
          type="button"
          className="font-semibold"
          onClick={() => {
            const name = closing!;
            setClosing(null);
            void run(() => setServiceActive(name, false), `${name} is switched off.`);
          }}
        >
          Switch off
        </button>
        <button type="button" onClick={() => setClosing(null)}>Cancel</button>
      </Popup>
    </Panel>
  );
};

const RatePopup: React.FC<{
  service: string | null;
  rule?: SavedRule;
  fallback?: SavedRule;
  onClose: () => void;
  onSaved: (message: string) => void;
}> = ({ service, rule, fallback, onClose, onSaved }) => {
  const start = rule ?? fallback;
  const [type, setType] = useState<CommissionRule['config_type']>(start?.config_type ?? 'percentage');
  const [value, setValue] = useState(String(start ? (start.config_type === 'percentage' ? start.rate : start.fixed_fee) : 10));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const amount = Number(value);
  const valid = value.trim() !== '' && amount >= 0 && amount <= LIMIT[type];
  const preview = valid
    ? commissionFor(EXAMPLE, '', [{ service_name: null, config_type: type, rate: amount, fixed_fee: amount }])!
    : null;

  const save = async (work: () => Promise<void>, message: string) => {
    setSaving(true);
    setError('');
    try {
      await work();
      onSaved(message);
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return setError(type === 'percentage' ? 'Enter a percentage from 0 to 50.' : 'Enter an amount from ₹0 to ₹5,000.');
    void save(() => commissionService.saveRule(rule?.id ?? null, service, type, amount), 'Rate saved. It applies to jobs finished from now on.');
  };

  return (
    <Popup open onClose={onClose} title={service ? `Rate for ${service}` : 'Usual rate'} size="form">
      <form onSubmit={submit} className="mt-6 space-y-5" noValidate>
        <div role="radiogroup" aria-label="How commission is charged" className="grid grid-cols-2 gap-2">
          {([['percentage', 'Part of the bill'], ['fixed', 'Same amount each job']] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={type === id}
              onClick={() => setType(id)}
              className={`min-h-[56px] px-3 rounded-2xl border text-base font-medium cursor-pointer ${type === id ? 'border-ink ring-1 ring-ink' : 'border-hairline text-ink-secondary hover:text-ink'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div>
          <label htmlFor="rate-value" className="nv-label">{type === 'percentage' ? 'Percentage' : 'Rupees for each job'}</label>
          <OutlineField>
            <input id="rate-value" type="number" inputMode="decimal" min={0} max={LIMIT[type]} step="any" value={value} onChange={(e) => setValue(e.target.value)} />
          </OutlineField>
        </div>
        {preview !== null && (
          <p className="text-lg" aria-live="polite">
            On a ₹{EXAMPLE} job, Nivaro gets <strong>₹{preview}</strong> and the technician keeps <strong>₹{EXAMPLE - preview}</strong>.
          </p>
        )}
        {error && <AuthNote tone="error">{error}</AuthNote>}
        <button type="submit" disabled={saving} className={`${primaryButton} w-full`}>{saving ? 'Saving' : 'Save rate'}</button>
        {service && rule && (
          <button
            type="button"
            disabled={saving}
            className={`${quietButton} w-full`}
            onClick={() => void save(() => commissionService.removeRule(rule.id), `${service} uses the usual rate again.`)}
          >
            Use the usual rate instead
          </button>
        )}
        <button type="button" onClick={onClose} className="w-full min-h-[44px] text-base font-medium cursor-pointer">Cancel</button>
      </form>
    </Popup>
  );
};
