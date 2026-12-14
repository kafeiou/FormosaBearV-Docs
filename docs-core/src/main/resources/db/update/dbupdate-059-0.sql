-- Add parallel countersign group/mode and conditional routing rules snapshot to T_ROUTE_STEP (v59)
alter table T_ROUTE_STEP add column RTP_PARALLELGROUP_C varchar(36);
alter table T_ROUTE_STEP add column RTP_PARALLELMODE_C varchar(16);
alter table T_ROUTE_STEP add column RTP_ROUTINGRULES_C varchar(8000);

-- Update DB version to 59
update T_CONFIG set CFG_VALUE_C = '59' where CFG_ID_C = 'DB_VERSION';
