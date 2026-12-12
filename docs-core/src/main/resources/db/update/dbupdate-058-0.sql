-- Add org_level and multi-language display_names to T_GROUP, job_title and job_rank to T_USER, and dept group ID to T_ROUTE (v58)
alter table T_GROUP add column GRP_ORGLEVEL_N integer default 0 not null;
alter table T_GROUP add column GRP_DISPLAYNAMES_C varchar(4000);

alter table T_USER add column USE_JOBTITLE_C varchar(100);
alter table T_USER add column USE_JOBRANK_N integer;

alter table T_ROUTE add column RTE_IDDEPTGROUP_C varchar(36);

-- Upgrade existing department groups to org_level = 2 (Department)
update T_GROUP set GRP_ORGLEVEL_N = 2 where GRP_ISDEPARTMENT_B = true;

-- Default built-in DCC group to Functional/Role group (org_level = 0) so cross-department DCC members are not treated as multi-department
update T_GROUP set GRP_ORGLEVEL_N = 0, GRP_ISDEPARTMENT_B = false, GRP_IDMANAGER_C = null where GRP_ID_C = 'dcc-department' and GRP_DELETEDATE_D is null;

-- Pre-populate 16-language display_names for built-in HR, DCC, and common groups (editable by admins)
update T_GROUP set GRP_DISPLAYNAMES_C = '{"en":"Human Resources","zh_TW":"人力資源部","zh_CN":"人力资源部","ja":"人事部","vi":"Phòng Nhân sự","de":"Personalabteilung","fr":"Ressources humaines","es":"Recursos Humanos","it":"Risorse Umane","pt":"Recursos Humanos","pt_BR":"Recursos Humanos","pl":"Dział Kadr","ru":"Отдел кадров","el":"Ανθρώπινο Δυναμικό","sq_AL":"Burimet Njerëzore","sr":"Људски ресурси"}' where lower(GRP_NAME_C) = 'hr' and GRP_DISPLAYNAMES_C is null and GRP_DELETEDATE_D is null;
update T_GROUP set GRP_DISPLAYNAMES_C = '{"en":"Document Control Center","zh_TW":"文件管制中心","zh_CN":"文件控制中心","ja":"文書管理センター","vi":"Trung tâm Kiểm soát Tài liệu","de":"Dokumentenlenkungsstelle","fr":"Centre de contrôle des documents","es":"Centro de Control Documental","it":"Centro Controllo Documenti","pt":"Centro de Controlo Documental","pt_BR":"Centro de Controle Documental","pl":"Centrum Kontroli Dokumentów","ru":"Центр управления документами","el":"Κέντρο Ελέγχου Εγγράφων","sq_AL":"Qendra e Kontrollit të Dokumenteve","sr":"Центар за контролу докумената"}' where lower(GRP_NAME_C) = 'dcc' and GRP_DISPLAYNAMES_C is null and GRP_DELETEDATE_D is null;
update T_GROUP set GRP_DISPLAYNAMES_C = '{"en":"All Staff (common)","zh_TW":"全體員工 (common)","zh_CN":"全体员工 (common)","ja":"全社員 (common)","vi":"Toàn thể nhân viên (common)","de":"Alle Mitarbeitenden (common)","fr":"Tous les employés (common)","es":"Todo el personal (common)","it":"Tutto il personale (common)","pt":"Todos os colaboradores (common)","pt_BR":"Todos os colaboradores (common)","pl":"Wszyscy pracownicy (common)","ru":"Все сотрудники (common)","el":"Όλο το προσωπικό (common)","sq_AL":"I gjithë stafi (common)","sr":"Сви запослени (common)"}' where lower(GRP_NAME_C) = 'common' and GRP_DISPLAYNAMES_C is null and GRP_DELETEDATE_D is null;

-- Update DB version to 58
update T_CONFIG set CFG_VALUE_C = '58' where CFG_ID_C = 'DB_VERSION';
