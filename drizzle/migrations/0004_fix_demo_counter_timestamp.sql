CREATE OR REPLACE FUNCTION public.consume_demo_check(_ip_hash text)
RETURNS TABLE(allowed boolean, retry_after integer, remaining integer)
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public
AS $$
DECLARE
  v_now timestamptz := clock_timestamp();
  counter public.demo_rate_limits%ROWTYPE;
BEGIN
  IF _ip_hash IS NULL OR _ip_hash !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invalid network fingerprint'; END IF;
  DELETE FROM public.demo_rate_limits WHERE window_started_at < v_now - interval '1 hour';
  INSERT INTO public.demo_rate_limits AS limits(ip_hash, window_started_at, checks)
  VALUES (_ip_hash, v_now, 1)
  ON CONFLICT (ip_hash) DO UPDATE SET
    checks = CASE WHEN limits.window_started_at <= v_now - interval '60 seconds' THEN 1 ELSE least(limits.checks + 1, 11) END,
    window_started_at = CASE WHEN limits.window_started_at <= v_now - interval '60 seconds' THEN v_now ELSE limits.window_started_at END
  RETURNING * INTO counter;
  RETURN QUERY SELECT counter.checks <= 10,
    CASE WHEN counter.checks <= 10 THEN 0 ELSE greatest(1, ceil(extract(epoch FROM counter.window_started_at + interval '60 seconds' - v_now))::integer) END,
    greatest(0, 10 - counter.checks);
END;
$$;
REVOKE ALL ON FUNCTION public.consume_demo_check(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_demo_check(text) TO service_role;