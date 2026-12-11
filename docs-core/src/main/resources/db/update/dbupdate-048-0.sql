-- Add version columns to T_ROUTE_MODEL and T_ROUTE for immutable workflow history auditing
alter table T_ROUTE_MODEL add column RTM_VERSION_N integer default 1 not null;
alter table T_ROUTE add column RTE_VERSION_N integer default 1 not null;

-- Update DB version to 48
update T_CONFIG set CFG_VALUE_C = '48' where CFG_ID_C = 'DB_VERSION';
