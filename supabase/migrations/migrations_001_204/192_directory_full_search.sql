-- ProBot and directory search over everything a pro shows on their public page, not only the
-- name and description: licenses and their category names, the business trades, a handyman
-- profile's trades, the services list, Services tab items (name, category, description),
-- Products shown on the profile, live billboard promotions, owner bio and certifications.
-- A city matches the business address or the handyman profile's service area.
--
-- Words are matched by prefix on a language-neutral index ('simple'), so the app can send word
-- stems: "plumb" finds plumber, plumbing, plumbers; "electric" finds electrician and electrical.
-- The app builds the stems (lib/data/directorySearch.ts) and only sends [a-z0-9] terms.
--
-- matched_in tells where each pro matched: name, trade, services, products, profile. The app uses
-- it to keep "listed for this trade" apart from "mentions it on their profile".
--
-- The text is built per query. That is fine for a few thousand businesses; past that, move the
-- documents into a stored, indexed column.

-- A list column as plain words, whether it is TEXT[] or JSONB (strings, or objects with a name).
-- Callers pass to_jsonb(column), which works for both types.
CREATE OR REPLACE FUNCTION public.directory_list_text(value JSONB)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN value IS NULL THEN NULL
    WHEN jsonb_typeof(value) = 'array' THEN (
      SELECT string_agg(
        CASE
          WHEN jsonb_typeof(item) = 'object'
            THEN concat_ws(' ', item->>'name', item->>'title', item->>'label', item->>'service', item->>'description')
          ELSE item #>> '{}'
        END,
        ' '
      )
      FROM jsonb_array_elements(value) AS item
    )
    WHEN jsonb_typeof(value) = 'string' THEN value #>> '{}'
    ELSE value::text
  END
$$;

CREATE OR REPLACE FUNCTION public.search_directory_pros(
  prefix_terms TEXT[],
  exact_terms TEXT[] DEFAULT NULL,
  phrase TEXT DEFAULT NULL,
  city TEXT DEFAULT NULL,
  max_rows INTEGER DEFAULT 300
)
RETURNS TABLE (business_id UUID, rank REAL, matched_in TEXT[], matches_all BOOLEAN)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH terms AS (
    SELECT
      ARRAY(
        SELECT t || ':*' FROM unnest(COALESCE(prefix_terms, '{}'::text[])) AS t WHERE t ~ '^[a-z0-9]{2,40}$'
      ) || ARRAY(
        SELECT t FROM unnest(COALESCE(exact_terms, '{}'::text[])) AS t WHERE t ~ '^[a-z0-9]{1,40}$'
      ) AS parts
  ),
  q AS (
    SELECT
      CASE WHEN cardinality(parts) = 0 THEN NULL ELSE to_tsquery('simple', array_to_string(parts, ' | ')) END AS q_any,
      CASE WHEN cardinality(parts) = 0 THEN NULL ELSE to_tsquery('simple', array_to_string(parts, ' & ')) END AS q_all
    FROM terms
  ),
  docs AS (
    SELECT
      b.id,
      b.business_name,
      b.display_order,
      b.created_at,
      to_tsvector('simple', concat_ws(' ', b.primary_trade, public.directory_list_text(to_jsonb(b.trades)), lic.txt, hp.trades_txt)) AS trade_doc,
      to_tsvector('simple', concat_ws(' ', public.directory_list_text(to_jsonb(b.services)), bs.txt, pbs.txt)) AS services_doc,
      to_tsvector('simple', COALESCE(prod.txt, '')) AS products_doc,
      to_tsvector(
        'simple',
        concat_ws(' ', b.company_description, b.owner_bio, b.owner_certifications, hp.bio, pbs.descr, bb.txt)
      ) AS profile_doc
    FROM public.businesses b
    LEFT JOIN public.addresses a ON a.id = b.business_address_id
    LEFT JOIN LATERAL (
      SELECT string_agg(concat_ws(' ', l.license_name, l.license_type, lc.name), ' ') AS txt
      FROM public.licenses l
      LEFT JOIN public.license_categories lc ON lc.code = l.license_type
      WHERE l.business_id = b.id
    ) lic ON true
    LEFT JOIN LATERAL (
      SELECT string_agg(s.service_name, ' ') AS txt FROM public.business_services s WHERE s.business_id = b.id
    ) bs ON true
    LEFT JOIN LATERAL (
      SELECT string_agg(concat_ws(' ', s.name, s.category), ' ') AS txt, string_agg(s.description, ' ') AS descr
      FROM public.pro_booking_services s
      WHERE s.business_id = b.id AND s.is_active
    ) pbs ON true
    LEFT JOIN LATERAL (
      SELECT string_agg(concat_ws(' ', p.name, p.brand, p.category, p.trade, p.description), ' ') AS txt
      FROM public.pro_crm_products p
      WHERE p.owner_id = b.owner_id AND p.show_on_profile AND p.status = 'active'
    ) prod ON true
    LEFT JOIN LATERAL (
      SELECT public.directory_list_text(to_jsonb(h.trades)) AS trades_txt, h.service_area, h.bio
      FROM public.handyman_profiles h
      WHERE h.user_id = b.owner_id
      LIMIT 1
    ) hp ON true
    LEFT JOIN LATERAL (
      SELECT string_agg(concat_ws(' ', s.headline, s.body, s.badge), ' ') AS txt
      FROM public.pro_billboard_slides s
      WHERE s.business_id = b.id
        AND s.is_active
        AND (s.starts_on IS NULL OR s.starts_on <= CURRENT_DATE)
        AND (s.ends_on IS NULL OR s.ends_on >= CURRENT_DATE)
    ) bb ON true
    WHERE b.is_active IS TRUE
      AND (
        search_directory_pros.city IS NULL
        OR btrim(search_directory_pros.city) = ''
        OR a.city ILIKE btrim(search_directory_pros.city)
        OR COALESCE(hp.service_area, '') ILIKE '%' || btrim(search_directory_pros.city) || '%'
      )
  ),
  scored AS (
    SELECT
      d.id,
      d.display_order,
      d.created_at,
      (search_directory_pros.phrase IS NOT NULL AND char_length(btrim(search_directory_pros.phrase)) >= 2 AND d.business_name ILIKE '%' || btrim(search_directory_pros.phrase) || '%') AS by_name,
      COALESCE(d.trade_doc @@ q.q_any, false) AS by_trade,
      COALESCE(d.services_doc @@ q.q_any, false) AS by_services,
      COALESCE(d.products_doc @@ q.q_any, false) AS by_products,
      COALESCE(d.profile_doc @@ q.q_any, false) AS by_profile,
      COALESCE(
        (setweight(d.trade_doc, 'A') || setweight(d.services_doc, 'B') || setweight(d.products_doc, 'C') || setweight(d.profile_doc, 'D'))
          @@ q.q_all,
        false
      ) AS all_terms,
      COALESCE(
        ts_rank(
          setweight(d.trade_doc, 'A') || setweight(d.services_doc, 'B') || setweight(d.products_doc, 'C') || setweight(d.profile_doc, 'D'),
          q.q_any
        ),
        0
      ) AS text_rank
    FROM docs d
    CROSS JOIN q
  ),
  hits AS (
    SELECT s.*, bool_or(s.all_terms) OVER () AS any_all_terms
    FROM scored s
    WHERE s.by_name OR s.by_trade OR s.by_services OR s.by_products OR s.by_profile
  )
  SELECT
    h.id,
    (h.text_rank + CASE WHEN h.by_name THEN 1 ELSE 0 END + CASE WHEN h.by_trade THEN 0.5 ELSE 0 END)::real,
    array_remove(
      ARRAY[
        CASE WHEN h.by_name THEN 'name' END,
        CASE WHEN h.by_trade THEN 'trade' END,
        CASE WHEN h.by_services THEN 'services' END,
        CASE WHEN h.by_products THEN 'products' END,
        CASE WHEN h.by_profile THEN 'profile' END
      ],
      NULL
    ),
    h.all_terms OR h.by_name
  FROM hits h
  -- Several words ("water heater"): when some pros match all of them, drop pros that match only one.
  WHERE h.all_terms OR h.by_name OR NOT h.any_all_terms
  ORDER BY
    (h.all_terms OR h.by_name) DESC,
    h.by_trade DESC,
    (h.by_services OR h.by_products) DESC,
    (h.text_rank + CASE WHEN h.by_name THEN 1 ELSE 0 END) DESC,
    h.display_order ASC NULLS LAST,
    h.created_at DESC
  LIMIT LEAST(GREATEST(COALESCE(max_rows, 300), 1), 500);
$$;

REVOKE ALL ON FUNCTION public.search_directory_pros(text[], text[], text, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_directory_pros(text[], text[], text, text, integer) TO anon, authenticated, service_role;

COMMENT ON FUNCTION public.search_directory_pros(text[], text[], text, text, integer) IS
  'Directory and ProBot search over all public business text (trades, licenses, services, Services tab, products, profile, billboard). Returns where each pro matched.';
