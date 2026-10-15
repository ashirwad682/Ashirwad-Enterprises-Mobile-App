-- Migration: Fix delivered_at timezone (TIMESTAMP → TIMESTAMPTZ)
-- The view delivery_progress_view depends on this column, so we must:
-- 1. Drop the view
-- 2. Alter the column type
-- 3. Recreate the view

BEGIN;

-- Step 1: Drop the dependent view
DROP VIEW IF EXISTS public.delivery_progress_view;

-- Step 2: Alter delivered_at to TIMESTAMP WITH TIME ZONE
ALTER TABLE public.orders
  ALTER COLUMN delivered_at TYPE TIMESTAMP WITH TIME ZONE
  USING delivered_at AT TIME ZONE 'UTC';

-- Step 3: Recreate the view (identical definition, now uses TIMESTAMPTZ column)
CREATE OR REPLACE VIEW delivery_progress_view AS
WITH logs AS (
  SELECT
    order_id,
    event_type,
    created_at,
    event_details,
    ROW_NUMBER() OVER (PARTITION BY order_id, event_type ORDER BY created_at ASC) AS event_rank
  FROM public.delivery_logs
)
SELECT
  o.id AS order_id,
  o.user_id,
  o.status,
  o.delivery_status,
  o.payment_method,
  o.total_amount,
  o.delivery_partner_id,
  o.created_at,
  o.updated_at,
  o.delivered_at,
  o.cod_amount_received,
  jsonb_build_object(
    'pending', o.created_at,
    'assigned', (SELECT l.created_at FROM logs l WHERE l.order_id = o.id AND l.event_type = 'assigned' ORDER BY l.created_at ASC LIMIT 1),
    'packed', (SELECT l.created_at FROM logs l WHERE l.order_id = o.id AND l.event_type IN ('status_packed') ORDER BY l.created_at ASC LIMIT 1),
    'dispatched', (SELECT l.created_at FROM logs l WHERE l.order_id = o.id AND l.event_type IN ('status_dispatched', 'delivery_dispatched') ORDER BY l.created_at ASC LIMIT 1),
    'out_for_delivery', (SELECT l.created_at FROM logs l WHERE l.order_id = o.id AND l.event_type IN ('status_out_for_delivery','delivery_started') ORDER BY l.created_at ASC LIMIT 1),
    'delivered', o.delivered_at
  ) AS stage_timestamps,
  COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'event_type', l.event_type,
        'status', COALESCE(l.event_details->>'status', REPLACE(l.event_type, '_', ' ')),
        'note', l.event_details->>'note',
        'details', l.event_details,
        'created_at', l.created_at
      )
      ORDER BY l.created_at
    ) FILTER (WHERE l.order_id IS NOT NULL),
    '[]'::jsonb
  ) AS journey
FROM public.orders o
LEFT JOIN logs l ON l.order_id = o.id
GROUP BY
  o.id,
  o.user_id,
  o.status,
  o.delivery_status,
  o.payment_method,
  o.total_amount,
  o.delivery_partner_id,
  o.created_at,
  o.updated_at,
  o.delivered_at,
  o.cod_amount_received
ORDER BY o.created_at DESC;

COMMENT ON VIEW delivery_progress_view IS 'Aggregated delivery timeline per order combining delivery_logs entries and order milestones.';

COMMIT;

NOTIFY pgrst, 'reload schema';
