CREATE TABLE public.demo_rate_limits (
  ip_hash text PRIMARY KEY CHECK (ip_hash ~ '^[a-f0-9]{64}$'),
  window_started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  checks integer NOT NULL DEFAULT 1 CHECK (checks BETWEEN 1 AND 11)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.demo_rate_limits TO service_role;
REVOKE ALL ON public.demo_rate_limits FROM anon, authenticated;
ALTER TABLE public.demo_rate_limits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Server only demo counters" ON public.demo_rate_limits FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE INDEX demo_rate_limits_window_idx ON public.demo_rate_limits(window_started_at);
CREATE FUNCTION public.consume_demo_check(_ip_hash text)
RETURNS TABLE(allowed boolean, retry_after integer, remaining integer)
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public
AS $$
DECLARE
  current_time timestamptz := clock_timestamp();
  counter public.demo_rate_limits%ROWTYPE;
BEGIN
  IF _ip_hash IS NULL OR _ip_hash !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION 'Invalid network fingerprint';
  END IF;
  DELETE FROM public.demo_rate_limits WHERE window_started_at < current_time - interval '1 hour';
  INSERT INTO public.demo_rate_limits AS limits(ip_hash, window_started_at, checks)
  VALUES (_ip_hash, current_time, 1)
  ON CONFLICT (ip_hash) DO UPDATE SET
    checks = CASE WHEN limits.window_started_at <= current_time - interval '60 seconds' THEN 1 ELSE least(limits.checks + 1, 11) END,
    window_started_at = CASE WHEN limits.window_started_at <= current_time - interval '60 seconds' THEN current_time ELSE limits.window_started_at END
  RETURNING * INTO counter;
  RETURN QUERY SELECT counter.checks <= 10,
    CASE WHEN counter.checks <= 10 THEN 0 ELSE greatest(1, ceil(extract(epoch FROM counter.window_started_at + interval '60 seconds' - current_time))::integer) END,
    greatest(0, 10 - counter.checks);
END;
$$;
REVOKE ALL ON FUNCTION public.consume_demo_check(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_demo_check(text) TO service_role;
COMMENT ON TABLE public.demo_rate_limits IS 'Platform-level transient abuse counters only; no tenant or action data. Expired fingerprints removed on the next demo check.';