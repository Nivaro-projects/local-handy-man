-- Behaviour checks for 20261225_account_dispatch_services_commission.sql.
-- Runs as real roles with row rules on, then rolls everything back. Stops at the first failure.
\set ON_ERROR_STOP on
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
CREATE FUNCTION pg_temp.act_as(p_user UUID, p_role TEXT DEFAULT 'authenticated') RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', p_role)::text, true);
$$;

INSERT INTO auth.users (id) VALUES
 ('c0000000-0000-4000-8000-000000000001'),('c0000000-0000-4000-8000-000000000002'),
 ('70000000-0000-4000-8000-000000000001'),('70000000-0000-4000-8000-000000000002'),
 ('70000000-0000-4000-8000-000000000003'),('a0000000-0000-4000-8000-000000000001');
INSERT INTO public.customers (id, full_name, phone, email) VALUES
 ('c0000000-0000-4000-8000-000000000001','Check One','9000000001','one@example.com'),
 ('c0000000-0000-4000-8000-000000000002','Check Two','9000000002',NULL);
INSERT INTO public.technicians (id, auth_user_id, full_name, phone, service_category, neighborhood, status) VALUES
 ('71000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001','Tech One','9100000001','Electrical Repairs','X','Approved'),
 ('71000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000002','Tech Two','9100000002','Electrical Repairs','X','Approved'),
 ('71000000-0000-4000-8000-000000000003','70000000-0000-4000-8000-000000000003','Tech Pending','9100000003','Electrical Repairs','X','Pending Approval');
INSERT INTO public.admin_users (auth_user_id) VALUES ('a0000000-0000-4000-8000-000000000001');

-- customer: books an active service only, cannot change the protected fields or call server functions
SET LOCAL ROLE authenticated;
SELECT pg_temp.act_as('c0000000-0000-4000-8000-000000000001');
INSERT INTO public.bookings (id, customer_id, full_name, phone, service_category, neighborhood, address, description, preferred_date, time_slot)
SELECT 'CHK-'||n,'c0000000-0000-4000-8000-000000000001','Check One','9000000001','Electrical Repairs','Perala','Secret street','Fan','today','soon' FROM generate_series(1,5) n;
SELECT pg_temp.fails($$INSERT INTO public.bookings (id, customer_id, full_name, phone, service_category, neighborhood, address, description, preferred_date, time_slot)
 VALUES ('CHK-X','c0000000-0000-4000-8000-000000000001','a','9','Made up','a','a','a','a','a')$$, '%row-level security%');
SELECT pg_temp.fails($$UPDATE public.customers SET email='x@example.com' WHERE id=auth.uid()$$, '%after verification%');
SELECT pg_temp.fails($$UPDATE public.customers SET phone='9' WHERE id=auth.uid()$$, '%after verification%');
SELECT pg_temp.fails($$SELECT public.erase_customer(auth.uid())$$, '%permission denied%');
SELECT pg_temp.fails($$INSERT INTO public.services(name) VALUES ('Hacked')$$, '%row-level security%');
SELECT pg_temp.fails($$SELECT public.claim_job('CHK-1')$$, 'NOT_APPROVED');
UPDATE public.customers SET username='check.one' WHERE id=auth.uid();
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM public.commission_settings)=0, 'customer can read commission rates';
  ASSERT (SELECT count(*) FROM public.open_jobs())=0, 'customer sees offers';
END $$;
SELECT pg_temp.act_as('c0000000-0000-4000-8000-000000000002');
SELECT pg_temp.fails($$UPDATE public.customers SET username='check.one' WHERE id=auth.uid()$$, '%duplicate key%');
SELECT pg_temp.fails($$UPDATE public.customers SET username='Bad Name' WHERE id=auth.uid()$$, '%username_format%');

-- pending technician gets nothing
SELECT pg_temp.act_as('70000000-0000-4000-8000-000000000003');
DO $$ BEGIN ASSERT (SELECT count(*) FROM public.open_jobs())=0, 'pending technician sees offers'; END $$;
SELECT pg_temp.fails($$SELECT public.claim_job('CHK-1')$$, 'NOT_APPROVED');
SELECT pg_temp.fails($$UPDATE public.technicians SET phone='9' WHERE auth_user_id=auth.uid()$$, '%after verification%');

-- approved technicians: first wins, second is told, three at most
SELECT pg_temp.act_as('70000000-0000-4000-8000-000000000001');
DO $$ DECLARE n INT; BEGIN
  ASSERT (SELECT count(*) FROM public.open_jobs() WHERE id LIKE 'CHK-%')=5, 'offers missing';
  ASSERT (SELECT count(*) FROM public.bookings WHERE id LIKE 'CHK-%')=0, 'full booking visible before accepting';
  UPDATE public.bookings SET assigned_technician_id=public.current_technician_id(), status='Accepted' WHERE id='CHK-1';
  GET DIAGNOSTICS n = ROW_COUNT; ASSERT n=0, 'direct claim bypassed claim_job';
END $$;
SELECT public.claim_job('CHK-1');
SELECT pg_temp.act_as('70000000-0000-4000-8000-000000000002');
SELECT pg_temp.fails($$SELECT public.claim_job('CHK-1')$$, 'JOB_TAKEN');
SELECT pg_temp.fails($$SELECT public.complete_job('CHK-1',100,'UPI')$$, 'NOT_YOUR_JOB');
UPDATE public.technicians SET availability='Offline' WHERE auth_user_id=auth.uid();
SELECT pg_temp.fails($$SELECT public.claim_job('CHK-2')$$, 'OFF_DUTY');
SELECT pg_temp.act_as('70000000-0000-4000-8000-000000000001');
SELECT public.claim_job('CHK-2'); SELECT public.claim_job('CHK-3');
SELECT pg_temp.fails($$SELECT public.claim_job('CHK-4')$$, 'TOO_MANY_JOBS');

-- finishing writes bill, payment and commission; the rate at that moment is kept
SELECT pg_temp.fails($$SELECT public.complete_job('CHK-1',100,'UPI')$$, 'NOT_YOUR_JOB');
UPDATE public.bookings SET status='In Progress' WHERE id='CHK-1';
SELECT public.complete_job('CHK-1',555,'UPI');
DO $$ BEGIN
  ASSERT (SELECT commission_amount=56 AND technician_payout_amount=499 AND commission_rate=10 AND status='Due' FROM public.commissions WHERE booking_id='CHK-1'), 'commission wrong';
END $$;
SELECT pg_temp.fails($$UPDATE public.commission_settings SET rate=0 WHERE false; INSERT INTO public.commission_settings(config_type,rate,service_name) VALUES ('percentage',0,'Electrical Repairs')$$, '%row-level security%');

-- the account cannot be erased mid-job
RESET ROLE; SELECT pg_temp.act_as(NULL,'service_role'); SET LOCAL ROLE service_role;
SELECT pg_temp.fails($$SELECT public.erase_customer('c0000000-0000-4000-8000-000000000001')$$, 'JOB_IN_PROGRESS');

-- admin: adds a service, sets an override, new service is bookable
RESET ROLE; SET LOCAL ROLE authenticated; SELECT pg_temp.act_as('a0000000-0000-4000-8000-000000000001');
INSERT INTO public.services(name) VALUES ('Check Service');
SELECT pg_temp.fails($$INSERT INTO public.services(name) VALUES ('check service')$$, '%duplicate key%');
SELECT pg_temp.fails($$INSERT INTO public.commission_settings(config_type,rate) VALUES ('percentage',90)$$, '%');
INSERT INTO public.commission_settings(config_type,fixed_fee,service_name) VALUES ('fixed',40,'Electrical Repairs');
UPDATE public.commission_settings SET rate=15 WHERE service_name IS NULL;
SELECT pg_temp.act_as('70000000-0000-4000-8000-000000000001');
UPDATE public.bookings SET status='In Progress' WHERE id='CHK-2';
SELECT public.complete_job('CHK-2',400,'Cash on Completion');
SELECT public.release_job('CHK-3','bike broke down');
SELECT pg_temp.fails($$SELECT public.release_job('CHK-1','x')$$, 'NOT_YOUR_JOB');
DO $$ BEGIN
  ASSERT (SELECT commission_amount FROM public.commissions WHERE booking_id='CHK-2')=40, 'override ignored';
  ASSERT (SELECT commission_amount FROM public.commissions WHERE booking_id='CHK-1')=56, 'old record changed';
  ASSERT (SELECT count(*) FROM public.open_jobs() WHERE id='CHK-3')=1, 'released job not offered again';
END $$;
SELECT pg_temp.act_as('c0000000-0000-4000-8000-000000000001');
DO $$ BEGIN ASSERT (SELECT count(*) FROM public.payments)=2, 'customer cannot read own payments'; END $$;

-- erase
RESET ROLE; SELECT pg_temp.act_as(NULL,'service_role'); SET LOCAL ROLE service_role;
DO $$ BEGIN
  ASSERT public.erase_customer('c0000000-0000-4000-8000-000000000001') = '{"keep_login": false}'::jsonb, 'erase result';
  ASSERT NOT EXISTS (SELECT 1 FROM public.customers WHERE id='c0000000-0000-4000-8000-000000000001'), 'profile left';
  ASSERT NOT EXISTS (SELECT 1 FROM public.bookings WHERE id LIKE 'CHK-%' AND (full_name='Check One' OR phone='9000000001' OR address='Secret street')), 'details left';
  ASSERT (SELECT count(*) FROM public.bookings WHERE id LIKE 'CHK-%' AND status='Cancelled')=3, 'open bookings not cancelled';
  ASSERT (SELECT count(*) FROM public.commissions WHERE booking_id LIKE 'CHK-%')=2, 'money records lost';
END $$;

RESET ROLE; SET LOCAL ROLE anon; SELECT pg_temp.act_as(NULL,'anon');
DO $$ BEGIN ASSERT (SELECT count(*) FROM public.services WHERE name IN ('Electrical Repairs','Plumbing Repairs'))=2, 'public cannot see services'; END $$;
SELECT pg_temp.fails($$SELECT * FROM public.open_jobs()$$, '%permission denied%');
RESET ROLE;
ROLLBACK;
\echo 'account_dispatch_checks: all passed'
