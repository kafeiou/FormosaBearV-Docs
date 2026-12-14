-- Add trust self-signed SSL/TLS certificate flag to T_LDAP_CONFIG (default true) (v61)
alter table T_LDAP_CONFIG add column LDC_TRUSTSELFSIGNED_B boolean default true not null;

-- Update DB version to 61
update T_CONFIG set CFG_VALUE_C = '61' where CFG_ID_C = 'DB_VERSION';
