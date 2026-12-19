alter table T_ROUTE_MODEL add column RTM_DOCXTEMPLATEID_C varchar(36);
alter table T_ROUTE_MODEL add column RTM_DOCXTEMPLATENAME_C varchar(255);
alter table T_ROUTE_MODEL add column RTM_DOCXAPPENDHISTORY_B boolean default true not null;
alter table T_ROUTE add column RTE_DOCXTEMPLATEID_C varchar(36);
alter table T_ROUTE add column RTE_DOCXTEMPLATENAME_C varchar(255);
alter table T_ROUTE add column RTE_DOCXAPPENDHISTORY_B boolean default true not null;
alter table T_ROUTE add column RTE_SHAREPDFMODE_C varchar(16) default 'STANDARD' not null;
alter table T_ROUTE add column RTE_SHAREAPPENDHISTORY_B boolean default true not null;
update T_CONFIG set CFG_VALUE_C = '66' where CFG_ID_C = 'DB_VERSION';
