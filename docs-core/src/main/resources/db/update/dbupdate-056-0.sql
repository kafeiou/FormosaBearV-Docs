-- Add department flag and department manager to T_GROUP (v56)
alter table T_GROUP add column GRP_ISDEPARTMENT_B boolean default false not null;
alter table T_GROUP add column GRP_IDMANAGER_C varchar(36);

-- Add applicant department snapshot to T_ROUTE and auto-skip flag to T_ROUTE_STEP (v56)
alter table T_ROUTE add column RTE_DEPTNAME_C varchar(100);
alter table T_ROUTE_STEP add column RTP_SKIPIFSAME_B boolean default false not null;

-- Seed default HR department group idempotently (does not duplicate if an active HR group already exists)
insert into T_GROUP (GRP_ID_C, GRP_NAME_C, GRP_DESCRIPTION_C, GRP_ISDEPARTMENT_B, GRP_IDMANAGER_C) select 'hr-department', 'HR', 'Human Resources Department', true, 'admin' from T_USER where USE_ID_C = 'admin' and not exists (select 1 from T_GROUP where lower(GRP_NAME_C) = 'hr' and GRP_DELETEDATE_D is null);
insert into T_USER_GROUP (UGP_ID_C, UGP_IDUSER_C, UGP_IDGROUP_C) select 'ug-admin-hr-dept', 'admin', 'hr-department' from T_GROUP where GRP_ID_C = 'hr-department' and GRP_DELETEDATE_D is null and not exists (select 1 from T_USER_GROUP where UGP_IDUSER_C = 'admin' and UGP_IDGROUP_C = 'hr-department' and UGP_DELETEDATE_D is null);

-- Upgrade built-in Leave Request example to 4-step workflow (Deputy -> Direct Manager -> Department Manager [auto-skip if same] -> HR)
update T_ROUTE_MODEL set RTM_STEPS_C = '[{"type":"VALIDATE","name":"Deputy Confirmation","target":{"name":"deputy","type":"FORM_USER"},"allow_upload":false,"require_upload":false,"skip_if_same_as_previous":false,"form_fields":[],"transitions":[{"name":"VALIDATED","actions":[]}]},{"type":"APPROVE","name":"Direct Manager Approval","target":{"name":"DIRECT_MANAGER","type":"DIRECT_MANAGER"},"allow_upload":true,"require_upload":false,"skip_if_same_as_previous":false,"form_fields":[],"transitions":[{"name":"APPROVED","actions":[]},{"name":"REJECTED","actions":[]}]},{"type":"APPROVE","name":"Department Manager Approval","target":{"name":"DEPARTMENT_MANAGER","type":"DEPARTMENT_MANAGER"},"allow_upload":true,"require_upload":false,"skip_if_same_as_previous":true,"form_fields":[],"transitions":[{"name":"APPROVED","actions":[]},{"name":"REJECTED","actions":[]}]},{"type":"VALIDATE","name":"HR Confirmation","target":{"name":"HR","type":"GROUP"},"allow_upload":false,"require_upload":false,"skip_if_same_as_previous":false,"form_fields":[{"key":"hr_verified","type":"CHECKBOX","label":"HR Verified","required":true},{"key":"hr_note","type":"TEXT","label":"HR Note","required":false,"placeholder":"Optional HR remarks"}],"transitions":[{"name":"VALIDATED","actions":[]}]}]' where RTM_ID_C = 'default-leave-request' and RTM_DELETEDATE_D is null;

-- Update DB version to 56
update T_CONFIG set CFG_VALUE_C = '56' where CFG_ID_C = 'DB_VERSION';
