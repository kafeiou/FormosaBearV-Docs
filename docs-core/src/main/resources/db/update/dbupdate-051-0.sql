-- Add direct manager column to T_USER and upgrade default-leave-request to 3-step dynamic workflow (v51)
alter table T_USER add column USE_IDMANAGER_C varchar(36);

-- Upgrade built-in Leave Request workflow to 3 steps: Deputy (FORM_USER) -> Direct Manager (DIRECT_MANAGER) -> HR (GROUP)
update T_ROUTE_MODEL set RTM_STEPS_C = '[{"type":"VALIDATE","name":"Deputy Confirmation","target":{"name":"deputy","type":"FORM_USER"},"allow_upload":false,"require_upload":false,"form_fields":[],"transitions":[{"name":"VALIDATED","actions":[]}]},{"type":"APPROVE","name":"Direct Manager Approval","target":{"name":"DIRECT_MANAGER","type":"DIRECT_MANAGER"},"allow_upload":true,"require_upload":false,"form_fields":[],"transitions":[{"name":"APPROVED","actions":[]},{"name":"REJECTED","actions":[]}]},{"type":"VALIDATE","name":"HR Confirmation","target":{"name":"administrators","type":"GROUP"},"allow_upload":false,"require_upload":false,"form_fields":[{"key":"hr_verified","type":"CHECKBOX","label":"HR Verified","required":true},{"key":"hr_note","type":"TEXT","label":"HR Note","required":false,"placeholder":"Optional HR remarks"}],"transitions":[{"name":"VALIDATED","actions":[]}]}]' where RTM_ID_C = 'default-leave-request';

-- Update DB version to 51
update T_CONFIG set CFG_VALUE_C = '51' where CFG_ID_C = 'DB_VERSION';
