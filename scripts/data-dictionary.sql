-- Returns one JSON document describing every table, view, column, policy and list in
-- the public schema. Used by scripts/gen-data-dictionary.mjs.
select json_build_object(
  'tables', (
    select json_agg(json_build_object(
      'name', c.relname,
      'comment', obj_description(c.oid, 'pg_class'),
      'rls', c.relrowsecurity,
      'view', c.relkind = 'v',
      'columns', (
        select json_agg(json_build_object(
          'name', a.attname,
          'type', format_type(a.atttypid, a.atttypmod),
          'nullable', not a.attnotnull,
          'comment', col_description(c.oid, a.attnum),
          'references', (
            select fc.relname || '.' || fa.attname
            from pg_constraint k
            join pg_class fc on fc.oid = k.confrelid
            join pg_attribute fa on fa.attrelid = k.confrelid and fa.attnum = k.confkey[1]
            where k.conrelid = c.oid and k.contype = 'f' and k.conkey = array[a.attnum]
            limit 1)
        ) order by a.attnum)
        from pg_attribute a
        where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
          -- A view lists only what it adds to its table.
          and (c.relkind = 'r' or col_description(c.oid, a.attnum) is not null)),
      'policies', (
        select json_agg(json_build_object('name', p.polname, 'command',
          case p.polcmd when 'r' then 'select' when 'a' then 'insert' when 'w' then 'update'
                        when 'd' then 'delete' else 'all' end) order by p.polname)
        from pg_policy p where p.polrelid = c.oid)
    ) order by c.relname)
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'v')),
  'lists', (
    select json_agg(json_build_object(
      'list', v.list, 'project', pr.code, 'code', v.code, 'label', v.label,
      'description', v.description, 'active', v.active)
      order by v.list, pr.code nulls first, v.sort_order, v.code)
    from public.vocab v left join public.projects pr on pr.id = v.project_id)
);
