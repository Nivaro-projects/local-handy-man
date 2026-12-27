-- Behaviour checks for 20261227_price_before_work.sql: one booking from request to completed, one refused price,
-- and every way round the rules. Runs as real roles with row rules on, then rolls everything back.
BEGIN;
CREATE FUNCTION pg_temp.fails(p_sql TEXT, p_like TEXT) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE p_like THEN RETURN; END IF;
    RAISE EXCEPTION 'wrong error for [%]: %', p_sql, SQLERRM;
  END;
  RAISE EXCEPTION 'should have been refused: %', p_sql;
END $$;
CREATE FUNCTION pg_temp.act_as(p_user UUID) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
INSERT INTO auth.users (id) VALUES ('c0000000-0000-4000-8000-000000000001'),('c0000000-0000-4000-8000-000000000002'),
 ('70000000-0000-4000-8000-000000000001'),('70000000-0000-4000-8000-000000000002');
INSERT INTO public.customers (id, full_name, phone) VALUES
 ('c0000000-0000-4000-8000-000000000001','Check One','9000000001'),('c0000000-0000-4000-8000-000000000002','Check Two','9000000002');
INSERT INTO public.technicians (id, auth_user_id, full_name, phone, service_category, neighborhood, status) VALUES
 ('71000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001','Tech One','9100000001','Electrical Repairs','X','Approved'),
 ('71000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000002','Tech Two','9100000002','Electrical Repairs','X','Approved');

SET LOCAL ROLE authenticated;
-- 1. customer sends three requests; none may arrive with a price on it
SELECT pg_temp.act_as('c0000000-0000-4000-8000-000000000001');
SELECT pg_temp.fails($$INSERT INTO public.bookings (id, customer_id, full_name, phone, service_category, neighborhood, address, description, preferred_date, time_slot, approved_amount)
 VALUES ('CHK-X',auth.uid(),'Check One','9000000001','Electrical Repairs','Perala','Street','Fan','today','soon',1)$$, '%row-level security%');
INSERT INTO public.bookings (id, customer_id, full_name, phone, service_category, neighborhood, address, description, preferred_date, time_slot)
SELECT 'CHK-'||n, auth.uid(),'Check One','9000000001','Electrical Repairs','Perala','Street','Fan','today','soon' FROM generate_series(1,3) n;

-- 2. technician accepts, cannot start, finish or write a price straight into the row
SELECT pg_temp.act_as('70000000-0000-4000-8000-000000000001');
SELECT public.claim_job('CHK-1'); SELECT public.claim_job('CHK-2'); SELECT public.claim_job('CHK-3');
SELECT pg_temp.fails($$UPDATE public.bookings SET status='In Progress' WHERE id='CHK-1'$$, '%invalid technician status transition%');
SELECT pg_temp.fails($$UPDATE public.bookings SET approved_amount=500 WHERE id='CHK-1'$$, '%through the job steps%');
SELECT pg_temp.fails($$UPDATE public.bookings SET visit_charge=99 WHERE id='CHK-1'$$, '%through the job steps%');
SELECT pg_temp.fails($$SELECT public.complete_job('CHK-1',500,'UPI')$$, 'NOT_YOUR_JOB');
SELECT pg_temp.fails($$SELECT public.send_price('CHK-1',0)$$, 'BAD_PRICE');
SELECT pg_temp.fails($$SELECT public.answer_price('CHK-1',500,true)$$, 'PRICE_CHANGED');
SELECT public.send_price('CHK-1',500);
SELECT pg_temp.fails($$SELECT public.answer_price('CHK-1',500,true)$$, 'PRICE_CHANGED');
SELECT pg_temp.act_as('70000000-0000-4000-8000-000000000002');
SELECT pg_temp.fails($$SELECT public.send_price('CHK-1',600)$$, 'NOT_YOUR_JOB');

-- 3. only this customer answers, and only the price they were shown
SELECT pg_temp.act_as('c0000000-0000-4000-8000-000000000002');
SELECT pg_temp.fails($$SELECT public.answer_price('CHK-1',500,true)$$, 'PRICE_CHANGED');
SELECT pg_temp.act_as('c0000000-0000-4000-8000-000000000001');
SELECT pg_temp.fails($$SELECT public.answer_price('CHK-1',400,true)$$, 'PRICE_CHANGED');
SELECT pg_temp.fails($$UPDATE public.bookings SET quote_amount=1 WHERE id='CHK-1'$$, '%through the job steps%');
SELECT pg_temp.fails($$UPDATE public.bookings SET status='In Progress' WHERE id='CHK-1'$$, '%only cancel unassigned%');
SELECT public.answer_price('CHK-1',500,true);
DO $$ BEGIN ASSERT (SELECT status='In Progress' AND approved_amount=500 AND quote_amount IS NULL AND visit_charge IS NULL FROM public.bookings WHERE id='CHK-1'), 'approval wrong'; END $$;

-- 4. extra work: refused, so the first price stands; then the bill cannot go above it
SELECT pg_temp.act_as('70000000-0000-4000-8000-000000000001');
SELECT pg_temp.fails($$SELECT public.send_price('CHK-1',500)$$, 'NOT_HIGHER');
SELECT public.send_price('CHK-1',800);
SELECT pg_temp.fails($$SELECT public.complete_job('CHK-1',500,'UPI')$$, 'PRICE_WAITING');
SELECT pg_temp.act_as('c0000000-0000-4000-8000-000000000001');
SELECT public.answer_price('CHK-1',800,false);
SELECT pg_temp.act_as('70000000-0000-4000-8000-000000000001');
SELECT pg_temp.fails($$SELECT public.complete_job('CHK-1',501,'UPI')$$, 'ABOVE_PRICE');
SELECT pg_temp.fails($$UPDATE public.bookings SET status='Completed' WHERE id='CHK-1'$$, '%invalid technician status transition%');
SELECT public.complete_job('CHK-1',500,'UPI');
DO $$ BEGIN
  ASSERT (SELECT status='Completed' AND final_bill_amount=500 FROM public.bookings WHERE id='CHK-1'), 'not completed';
  ASSERT (SELECT customer_bill_amount=500 AND commission_amount=50 AND technician_payout_amount=450 AND status='Due' FROM public.commissions WHERE booking_id='CHK-1'), 'commission wrong';
END $$;

-- 5. refused price: visit charge, booking over, no commission, and it cannot be answered twice
SELECT public.send_price('CHK-2',2500);
SELECT pg_temp.act_as('c0000000-0000-4000-8000-000000000001');
SELECT public.answer_price('CHK-2',2500,false);
SELECT pg_temp.fails($$SELECT public.answer_price('CHK-2',2500,true)$$, 'PRICE_CHANGED');
DO $$ BEGIN
  ASSERT (SELECT status='Cancelled' AND visit_charge=99 AND approved_amount IS NULL FROM public.bookings WHERE id='CHK-2'), 'refusal wrong';
  ASSERT (SELECT amount=500 AND payment_status='Paid' FROM public.payments WHERE booking_id='CHK-1'), 'payment wrong';
  ASSERT (SELECT count(*)=0 FROM public.payments WHERE booking_id='CHK-2'), 'refusal wrote a payment';
END $$;
UPDATE public.bookings SET service_rating=5 WHERE id='CHK-1';

-- 6. a technician who gives the job up takes their price with them
SELECT pg_temp.act_as('70000000-0000-4000-8000-000000000001');
DO $$ BEGIN ASSERT (SELECT count(*)=0 FROM public.commissions WHERE booking_id='CHK-2'), 'commission on a refused price'; END $$;
SELECT public.send_price('CHK-3',700);
SELECT public.release_job('CHK-3','far');
SELECT pg_temp.act_as('70000000-0000-4000-8000-000000000002');
SELECT public.claim_job('CHK-3');
DO $$ BEGIN ASSERT (SELECT quote_amount IS NULL AND status='Accepted' FROM public.bookings WHERE id='CHK-3'), 'old price left on the job'; END $$;

RESET ROLE;
SELECT set_config('request.jwt.claims','',true);
SELECT pg_temp.fails($$SET LOCAL ROLE anon; SELECT public.send_price('CHK-3',1)$$, '%permission denied%');
RESET ROLE;
SELECT 'ALL PRICE CHECKS PASSED' AS result, string_agg(concat_ws(' ', actor_role, coalesce(from_status,'-')||'>'||to_status, reason, metadata->>'price'), '; ' ORDER BY booking_version, created_at) AS history
  FROM public.booking_events WHERE booking_id='CHK-1';
ROLLBACK;
