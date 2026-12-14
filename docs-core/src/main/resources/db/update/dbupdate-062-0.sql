-- Add group sync mode (FIRST_LOGIN, ADD_ONLY, FULL_SYNC) to T_LDAP_CONFIG (v62)
alter table T_LDAP_CONFIG add column LDC_GROUPSYNCMODE_C varchar(20) default 'FIRST_LOGIN' not null;

-- Update DB version to 62
update T_CONFIG set CFG_VALUE_C = '62' where CFG_ID_C = 'DB_VERSION';
