-- Add dynamic form fields and structured form data columns for workflows (v50)
alter table T_ROUTE_MODEL add column RTM_FORMFIELDS_C varchar(8000);
alter table T_ROUTE add column RTE_IDROUTEMODEL_C varchar(36);
alter table T_ROUTE add column RTE_FORMFIELDS_C varchar(8000);
alter table T_ROUTE add column RTE_FORMDATA_C varchar(8000);
alter table T_ROUTE_STEP add column RTP_FORMFIELDS_C varchar(8000);
alter table T_ROUTE_STEP add column RTP_FORMDATA_C varchar(8000);

-- Seed built-in English example workflow model: Leave Request (default-leave-request)
insert into T_ROUTE_MODEL (RTM_ID_C, RTM_NAME_C, RTM_STEPS_C, RTM_FORMFIELDS_C, RTM_VERSION_N, RTM_CREATEDATE_D) values ('default-leave-request', 'Leave Request', '[{"type":"APPROVE","name":"Manager Approval","target":{"name":"administrators","type":"GROUP"},"allow_upload":true,"require_upload":false,"form_fields":[],"transitions":[{"name":"APPROVED","actions":[]},{"name":"REJECTED","actions":[]}]},{"type":"VALIDATE","name":"HR Confirmation","target":{"name":"administrators","type":"GROUP"},"allow_upload":false,"require_upload":false,"form_fields":[{"key":"hr_verified","type":"CHECKBOX","label":"HR Verified","required":true},{"key":"hr_note","type":"TEXT","label":"HR Note","required":false,"placeholder":"Optional HR remarks"}],"transitions":[{"name":"VALIDATED","actions":[]}]}]', '[{"key":"leave_type","type":"SELECT","label":"Leave Type","required":true,"options":["Annual Leave","Sick Leave","Personal Leave","Official Leave","Marriage Leave","Bereavement Leave"]},{"key":"leave_period","type":"DATETIME_RANGE","label":"Leave Period","required":true},{"key":"deputy","type":"USER_PICKER","label":"Deputy","required":true}]', 1, now());
insert into T_ACL (ACL_ID_C, ACL_PERM_C, ACL_SOURCEID_C, ACL_TARGETID_C) values ('acl-admin-leave-route-read', 'READ', 'default-leave-request', 'administrators');
insert into T_ACL (ACL_ID_C, ACL_PERM_C, ACL_SOURCEID_C, ACL_TARGETID_C) values ('acl-admin-leave-route-write', 'WRITE', 'default-leave-request', 'administrators');
insert into T_ACL (ACL_ID_C, ACL_PERM_C, ACL_SOURCEID_C, ACL_TARGETID_C) values ('acl-all-leave-route-read', 'READ', 'default-leave-request', 'guest');

-- Update DB version to 50
update T_CONFIG set CFG_VALUE_C = '50' where CFG_ID_C = 'DB_VERSION';
