-- The factory folder the owner opened, so a restart can open it again.
create table folder (
    id integer primary key check (id = 1),
    path text not null
);
