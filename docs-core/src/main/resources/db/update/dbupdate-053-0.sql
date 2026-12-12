alter table T_ROUTE_STEP add column RTP_REASSIGNLOG_C varchar(4000);
update T_CONFIG set CFG_VALUE_C = '53' where CFG_ID_C = 'DB_VERSION';
