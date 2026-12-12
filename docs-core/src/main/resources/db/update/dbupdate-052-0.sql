alter table T_ROUTE_MODEL add column RTM_CATEGORY_C varchar(100);
update T_ROUTE_MODEL set RTM_CATEGORY_C = 'HR' where RTM_ID_C = 'default-leave-request';
update T_CONFIG set CFG_VALUE_C = '52' where CFG_ID_C = 'DB_VERSION';
