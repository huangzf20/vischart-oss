-- Allow AI image/SVG prompt optimization requests to be logged.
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
      'prompt_optimize',
      'svg_generate',
      'compose_pages'
    )
  );
