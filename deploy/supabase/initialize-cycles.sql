-- Idempotent data setup. No schema changes, point resets, image writes or history deletions.
-- Existing IDs are discovered, and new IDs are generated inside the transaction.
BEGIN;
SELECT pg_advisory_xact_lock(61204, 1);
DO $$
DECLARE
  board RECORD;
  layout JSONB := '{}'::jsonb;
  group_id TEXT := gen_random_uuid()::text;
  board_id TEXT;
  division TEXT;
  position INTEGER := 0;
BEGIN
  IF EXISTS (SELECT 1 FROM public."Setting" WHERE key='competition_structure') THEN RETURN; END IF;
  UPDATE public."Category" SET name='Draft League · Season 1' WHERE name='Draft League';
  FOR board IN SELECT id,name FROM public."Category" ORDER BY "createdAt",id LOOP
    layout := layout || jsonb_build_object(board.id,jsonb_build_object('cycleId','cycle-1','groupId',NULL,'label',board.name,'order',position));
    position := position+1;
  END LOOP;
  position := 0;
  FOREACH division IN ARRAY ARRAY['Sinistcha','Appletun','Polteageist','Alcremie'] LOOP
    INSERT INTO public."Category" (id,name,"createdAt") VALUES(gen_random_uuid()::text,'Draft League · Season 2 · '||division,now())
      ON CONFLICT(name) DO UPDATE SET name=EXCLUDED.name RETURNING id INTO board_id;
    layout := layout || jsonb_build_object(board_id,jsonb_build_object('cycleId','cycle-1','groupId',group_id,'label',division,'order',position));
    position := position+1;
  END LOOP;
  INSERT INTO public."Setting"(key,value) VALUES('competition_structure',jsonb_build_object(
    'version',1,'currentCycleId','cycle-1',
    'cycles',jsonb_build_array(jsonb_build_object('id','cycle-1','name','Cycle 1','locked',false,'startedAt',NULL,'balances',NULL)),
    'groups',jsonb_build_array(jsonb_build_object('id',group_id,'name','Draft League · Season 2','cycleId','cycle-1','order',1)),
    'boards',layout,'tabOrder','[]'::jsonb
  )::text);
END $$;
COMMIT;
