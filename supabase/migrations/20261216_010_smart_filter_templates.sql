-- Nullable, additive metadata for editable filters. Existing PNGs remain unchanged.
-- Existing filters RLS policies govern this column; no policy grants are changed.
alter table public.filters
  add column if not exists smart_template jsonb;
alter table public.filters
  add constraint filters_smart_template_shape check (
    smart_template is null or coalesce((
      jsonb_typeof(smart_template) = 'object'
      and smart_template->>'version' = '1'
      and smart_template->>'height' in ('1350','1920')
      and jsonb_typeof(smart_template->'layers') = 'array'
      and jsonb_typeof(smart_template->'fonts') = 'array'
      and jsonb_array_length(smart_template->'layers') between 1 and 30
      and jsonb_array_length(smart_template->'fonts') <= 3
      and octet_length(smart_template::text) <= 1400000
    ),false)
  ) not valid;
alter table public.filters validate constraint filters_smart_template_shape;
comment on column public.filters.smart_template is 'Optional versioned text layers (and authorized font files); PNG is stored separately. NULL = traditional filter.';
