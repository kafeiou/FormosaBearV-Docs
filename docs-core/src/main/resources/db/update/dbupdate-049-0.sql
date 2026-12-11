-- Add step-scoped upload flags to T_ROUTE_STEP
alter table T_ROUTE_STEP add column RTP_ALLOWUPLOAD_B boolean default false not null;
alter table T_ROUTE_STEP add column RTP_REQUIREUPLOAD_B boolean default false not null;

-- Add workflow-only flag to T_DOCUMENT (hides 0-file direct workflow containers from document/tag lists until a file is uploaded)
alter table T_DOCUMENT add column DOC_WORKFLOWONLY_B boolean default false not null;

-- Add initiation description to T_ROUTE (HTML/rich text supported)
alter table T_ROUTE add column RTE_DESCRIPTION_C varchar(4000);

-- Update DB version to 49
update T_CONFIG set CFG_VALUE_C = '49' where CFG_ID_C = 'DB_VERSION';
