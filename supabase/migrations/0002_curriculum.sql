-- CME Pakistan — 0002 curriculum: Year > Block > Module > Subject > Topic. Structure only.

create table public.years (
  id uuid primary key default gen_random_uuid(),
  title text not null unique,
  position int not null default 0,
  status text not null default 'active' check (status in ('active','hidden')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.blocks (
  id uuid primary key default gen_random_uuid(),
  year_id uuid not null references public.years (id) on delete restrict,
  title text not null, position int not null default 0,
  status text not null default 'active' check (status in ('active','hidden')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (year_id, title)
);
create table public.modules (
  id uuid primary key default gen_random_uuid(),
  block_id uuid not null references public.blocks (id) on delete restrict,
  title text not null, position int not null default 0,
  status text not null default 'active' check (status in ('active','hidden')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (block_id, title)
);
create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.modules (id) on delete restrict,
  title text not null, position int not null default 0,
  status text not null default 'active' check (status in ('active','hidden')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (module_id, title)
);
create table public.topics (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects (id) on delete restrict,
  title text not null check (length(btrim(title)) > 0),
  position int not null default 0,
  learning_objectives jsonb not null default '[]'::jsonb,
  status text not null default 'active' check (status in ('active','hidden')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index blocks_year_idx on public.blocks (year_id, position);
create index modules_block_idx on public.modules (block_id, position);
create index subjects_module_idx on public.subjects (module_id, position);
create index topics_subject_idx on public.topics (subject_id, position);
create index topics_title_idx on public.topics using gin (to_tsvector('simple', title));
do $$ declare t text; begin
  foreach t in array array['years','blocks','modules','subjects','topics'] loop
    execute format('create trigger %I_updated before update on public.%I
      for each row execute function public.set_updated_at()', t, t);
  end loop; end $$;

-- Seed: STRUCTURE ONLY. No topics, no content.
insert into public.years (title, position) values ('1st Year MBBS', 1);
insert into public.blocks (year_id, title, position)
  select y.id, b.title, b.pos from public.years y,
  (values ('Block A',1),('Block B',2),('Block C',3)) as b(title,pos);
insert into public.modules (block_id, title, position)
  select bl.id, m.title, m.pos from public.blocks bl
  join (values ('Block A','Foundation',1),('Block A','Blood',2),('Block B','MSK',1),
               ('Block C','CVS',1),('Block C','Respiratory',2)) as m(block,title,pos)
    on m.block = bl.title;
insert into public.subjects (module_id, title, position)
  select mo.id, s.title, s.pos from public.modules mo,
  (values ('Physiology',1),('Anatomy',2),('Biochemistry',3),('Histology',4),
          ('Embryology',5),('Minors',6)) as s(title,pos);
