alter table T_ROUTE_MODEL add column RTM_HEADER_C varchar(500);
alter table T_ROUTE_MODEL add column RTM_FOOTER_C varchar(500);
alter table T_ROUTE add column RTE_HEADER_C varchar(500);
alter table T_ROUTE add column RTE_FOOTER_C varchar(500);
alter table T_ROUTE add column RTE_SHARETOKEN_C varchar(64);
update T_CONFIG set CFG_VALUE_C = '55' where CFG_ID_C = 'DB_VERSION';
