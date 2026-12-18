-- The factory's own model, in its own JSON form: lines, stations, workers,
-- workflows, routings and the hold. One row.
create table factory (
    id integer primary key check (id = 1),
    config text not null
);

-- What the factory's model has no place for, kept beside it: what a step is
-- told, and the skills, MCP servers and plugins an agent's step gets.
create table step_kit (
    workflow text not null,
    step text not null,
    told text not null default '',
    skills text not null default '[]',
    mcp_servers text not null default '[]',
    plugins text not null default '[]',
    primary key (workflow, step)
);

-- The line being talked about now.
create table focus (
    id integer primary key check (id = 1),
    line text not null
);
