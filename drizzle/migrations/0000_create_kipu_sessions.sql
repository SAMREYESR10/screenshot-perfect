CREATE TABLE public.kipu_sessions (
  id uuid PRIMARY KEY,
  state jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.kipu_sessions TO service_role;
ALTER TABLE public.kipu_sessions ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.kipu_sessions IS 'Simulated Kipu demo state per browser session. Server-only: RLS enabled with no policies, reached through the service role from server functions.';