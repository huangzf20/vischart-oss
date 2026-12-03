-- Allow the Recraft utility edits (remove background, vectorize, crisp upscale) to be
-- logged. Without this the request succeeds but its credit log insert violates the
-- request_type check constraint.
alter table public.ai_request_logs
  drop constraint if exists ai_request_logs_request_type_check;

alter table public.ai_request_logs
  add constraint ai_request_logs_request_type_check check (
    request_type in (
      'text_rewrite',
      'chart_assistant',
      'image_generate',
      'image_edit',
      'image_utility',
      'compose_pages'
    )
  );
