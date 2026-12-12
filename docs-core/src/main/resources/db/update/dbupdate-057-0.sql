-- Add require_files to T_ROUTE_MODEL, creator/cancel metadata to T_ROUTE, and allow_reject/allow_reassign to T_ROUTE_STEP (v57)
alter table T_ROUTE_MODEL add column RTM_REQUIREFILES_B boolean default false not null;

alter table T_ROUTE add column RTE_IDCREATOR_C varchar(36);
alter table T_ROUTE add column RTE_CANCELREASON_C varchar(500);
alter table T_ROUTE add column RTE_CANCELUSER_C varchar(36);

alter table T_ROUTE_STEP add column RTP_ALLOWREJECT_B boolean default false not null;
alter table T_ROUTE_STEP add column RTP_ALLOWREASSIGN_B boolean default false not null;

-- Backfill allow_reject = true for existing APPROVE steps
update T_ROUTE_STEP set RTP_ALLOWREJECT_B = true where RTP_TYPE_C = 'APPROVE';

-- Backfill RTE_IDCREATOR_C from document owner for legacy routes
update T_ROUTE r set RTE_IDCREATOR_C = (select d.DOC_IDUSER_C from T_DOCUMENT d where d.DOC_ID_C = r.RTE_IDDOCUMENT_C) where r.RTE_IDCREATOR_C is null;

-- Seed default DCC department group idempotently (preserving HR department)
insert into T_GROUP (GRP_ID_C, GRP_NAME_C, GRP_DESCRIPTION_C, GRP_ISDEPARTMENT_B, GRP_IDMANAGER_C) select 'dcc-department', 'DCC', 'Document Control Center', true, 'admin' from T_USER where USE_ID_C = 'admin' and not exists (select 1 from T_GROUP where lower(GRP_NAME_C) = 'dcc' and GRP_DELETEDATE_D is null);
insert into T_USER_GROUP (UGP_ID_C, UGP_IDUSER_C, UGP_IDGROUP_C) select 'ug-admin-dcc-dept', 'admin', 'dcc-department' from T_GROUP where GRP_ID_C = 'dcc-department' and GRP_DELETEDATE_D is null and not exists (select 1 from T_USER_GROUP where UGP_IDUSER_C = 'admin' and UGP_IDGROUP_C = 'dcc-department' and UGP_DELETEDATE_D is null);

-- Upgrade built-in Document review workflow: require_files = true, category DCC, ISO9001/ISO13485 type, 3-step Direct Manager -> Department Manager (auto-skip) -> DCC Approval
update T_ROUTE_MODEL set RTM_REQUIREFILES_B = true, RTM_CATEGORY_C = 'DCC', RTM_FORMFIELDS_C = '[{"key":"doc_type","type":"SELECT","label":"Document Type","required":true,"show_in_summary":true,"options":["ISO9001","ISO13485"]}]', RTM_STEPS_C = '[{"type":"APPROVE","name":"Direct Manager Approval","target":{"name":"DIRECT_MANAGER","type":"DIRECT_MANAGER"},"allow_upload":true,"require_upload":false,"skip_if_same_as_previous":false,"allow_reject":true,"allow_reassign":true,"form_fields":[],"transitions":[{"name":"APPROVED","actions":[]},{"name":"REJECTED","actions":[]}]},{"type":"APPROVE","name":"Department Manager Approval","target":{"name":"DEPARTMENT_MANAGER","type":"DEPARTMENT_MANAGER"},"allow_upload":true,"require_upload":false,"skip_if_same_as_previous":true,"allow_reject":true,"allow_reassign":false,"form_fields":[],"transitions":[{"name":"APPROVED","actions":[]},{"name":"REJECTED","actions":[]}]},{"type":"APPROVE","name":"DCC Approval","target":{"name":"DCC","type":"GROUP"},"allow_upload":true,"require_upload":false,"skip_if_same_as_previous":false,"allow_reject":true,"allow_reassign":true,"form_fields":[{"key":"dcc_verified","type":"CHECKBOX","label":"DCC Verified","required":true},{"key":"dcc_note","type":"TEXT","label":"DCC Note","required":false,"placeholder":"Optional DCC remarks"}],"transitions":[{"name":"APPROVED","actions":[]},{"name":"REJECTED","actions":[]}]}]' where RTM_ID_C = 'default-document-review' and RTM_DELETEDATE_D is null;

-- Permanently disable guest login and soft-delete all legacy guest ACLs
update T_CONFIG set CFG_VALUE_C = 'false' where CFG_ID_C = 'GUEST_LOGIN';
update T_ACL set ACL_DELETEDATE_D = now() where ACL_TARGETID_C = 'guest' and ACL_DELETEDATE_D is null;

-- Update DB version to 57
update T_CONFIG set CFG_VALUE_C = '57' where CFG_ID_C = 'DB_VERSION';
