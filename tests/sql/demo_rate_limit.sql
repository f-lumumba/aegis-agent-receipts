-- Platform-level demo limiter checks; always rolls back all test counters.
BEGIN;
DO $$
DECLARE
  fingerprint text := repeat('a', 64);
  other_fingerprint text := repeat('b', 64);
  result record;
BEGIN
  DELETE FROM public.demo_rate_limits WHERE ip_hash IN (fingerprint, other_fingerprint);
  FOR i IN 1..10 LOOP
    SELECT * INTO result FROM public.consume_demo_check(fingerprint);
    IF NOT result.allowed OR result.remaining <> 10 - i THEN
      RAISE EXCEPTION 'Demo call % should be allowed, with % remaining', i, 10 - i;
    END IF;
  END LOOP;
  SELECT * INTO result FROM public.consume_demo_check(fingerprint);
  IF result.allowed OR result.retry_after < 1 OR result.retry_after > 60 THEN
    RAISE EXCEPTION 'Eleventh demo call must be rate limited';
  END IF;
  SELECT * INTO result FROM public.consume_demo_check(other_fingerprint);
  IF NOT result.allowed OR result.remaining <> 9 THEN
    RAISE EXCEPTION 'Other network must have independent allowance';
  END IF;
  UPDATE public.demo_rate_limits SET window_started_at = clock_timestamp() - interval '61 seconds' WHERE ip_hash = fingerprint;
  SELECT * INTO result FROM public.consume_demo_check(fingerprint);
  IF NOT result.allowed OR result.remaining <> 9 THEN
    RAISE EXCEPTION 'Allowance must reset after 60 seconds';
  END IF;
  IF has_table_privilege('anon', 'public.demo_rate_limits', 'SELECT') OR has_table_privilege('authenticated', 'public.demo_rate_limits', 'UPDATE') THEN
    RAISE EXCEPTION 'Visitors must not access counters';
  END IF;
  IF has_function_privilege('anon', 'public.consume_demo_check(text)', 'EXECUTE') OR has_function_privilege('authenticated', 'public.consume_demo_check(text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Visitors must not bypass server limiter';
  END IF;
  RAISE NOTICE 'DEMO RATE LIMIT: ALL CHECKS PASSED';
END;
$$;
ROLLBACK;