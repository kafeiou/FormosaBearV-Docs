-- Add impersonator user ID to T_AUTHENTICATION_TOKEN for server-verified admin impersonation (v60)
alter table T_AUTHENTICATION_TOKEN add column AUT_IMPERSONATORID_C varchar(36);

-- Update DB version to 60
update T_CONFIG set CFG_VALUE_C = '60' where CFG_ID_C = 'DB_VERSION';
