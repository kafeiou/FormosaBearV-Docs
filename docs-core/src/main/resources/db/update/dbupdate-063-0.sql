-- Add standalone API key table (v63)
create table T_API_KEY (AKY_ID_C varchar(36) not null, AKY_IDUSER_C varchar(36) not null, AKY_NAME_C varchar(100) not null, AKY_KEYPREFIX_C varchar(16) not null, AKY_KEYHASH_C varchar(64) not null, AKY_CREATEDATE_D timestamp not null, AKY_EXPIRESDATE_D timestamp, AKY_LASTUSEDDATE_D timestamp, AKY_DELETEDATE_D timestamp, primary key (AKY_ID_C));
create index IDX_AKY_USER on T_API_KEY (AKY_IDUSER_C);
create unique index IDX_AKY_KEYHASH on T_API_KEY (AKY_KEYHASH_C);

-- Add external API trigger toggle and optional slug to T_ROUTE_MODEL (v63)
alter table T_ROUTE_MODEL add column RTM_APIENABLED_B boolean default false not null;
alter table T_ROUTE_MODEL add column RTM_APISLUG_C varchar(64);
create index IDX_RTM_APISLUG on T_ROUTE_MODEL (RTM_APISLUG_C);

-- Update DB version to 63
update T_CONFIG set CFG_VALUE_C = '63' where CFG_ID_C = 'DB_VERSION';
