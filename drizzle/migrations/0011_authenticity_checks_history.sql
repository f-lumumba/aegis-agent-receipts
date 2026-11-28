CREATE TABLE public.authenticity_checks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 created_by uuid NOT NULL,
 file_name text NOT NULL CHECK (char_length(file_name) BETWEEN 1 AND 200),
 artifact_kind text NOT NULL CHECK (artifact_kind IN ('pdf','jpeg','png','gif','webp','email','receipt','text','unknown')),
 score int NOT NULL CHECK (score BETWEEN 0 AND 100),
 verdict text NOT NULL CHECK (verdict IN ('genuine','review','forged')),
 findings jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(findings) = 'array'),
 facts jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(facts) = 'array'),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX authenticity_checks_org_time ON public.authenticity_checks (org_id, created_at DESC);
GRANT SELECT ON public.authenticity_checks TO authenticated;
GRANT ALL ON public.authenticity_checks TO service_role;
ALTER TABLE public.authenticity_checks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Organization members read authenticity checks" ON public.authenticity_checks FOR SELECT TO authenticated USING (public.is_aal2() AND public.is_org_member(org_id, auth.uid()));