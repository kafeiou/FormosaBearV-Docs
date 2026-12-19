package com.sismics.docs.core.service;

import com.sismics.docs.core.constant.RouteStepType;
import com.sismics.docs.core.dao.dto.DocumentDto;
import com.sismics.docs.core.dao.dto.RouteDto;
import com.sismics.docs.core.dao.dto.RouteStepDto;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.poi.wp.usermodel.HeaderFooterType;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.apache.poi.xwpf.usermodel.XWPFFooter;
import org.apache.poi.xwpf.usermodel.XWPFHeader;
import org.apache.poi.xwpf.usermodel.XWPFParagraph;
import org.apache.poi.xwpf.usermodel.XWPFRun;
import org.apache.poi.xwpf.usermodel.XWPFTable;
import org.apache.poi.xwpf.usermodel.XWPFTableRow;
import org.junit.Assert;
import org.junit.Test;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;

/**
 * Unit tests for WorkflowDocxTemplateService (pure-Java DOCX filling, inspection, PDF conversion & page stamping).
 */
public class WorkflowDocxTemplateServiceTest {

    private Path createSampleTemplateDocx() throws Exception {
        Path tmp = Files.createTempFile("wf-tpl-test-", ".docx");
        try (XWPFDocument doc = new XWPFDocument()) {
            // Header with placeholder
            XWPFHeader header = doc.createHeader(HeaderFooterType.DEFAULT);
            header.createParagraph().createRun().setText("Case: {{sys.case_id}} | Title: {{sys.doc_title}}");

            // Footer with placeholder
            XWPFFooter footer = doc.createFooter(HeaderFooterType.DEFAULT);
            footer.createParagraph().createRun().setText("Route: {{sys.route_name}}");

            // Cross-run split placeholder paragraph (simulating Word splitting a token across 3 runs)
            XWPFParagraph p1 = doc.createParagraph();
            XWPFRun r1 = p1.createRun();
            r1.setBold(true);
            r1.setText("Applicant: {{sys.");
            XWPFRun r2 = p1.createRun();
            r2.setText("initiator_");
            XWPFRun r3 = p1.createRun();
            r3.setText("name}} | Priority: {{form.priority.check:Urgent}} Urgent {{form.priority.check:Normal}} Normal");

            // Step approval cells + fixed grid index + typo placeholder for inspection test
            XWPFParagraph p2 = doc.createParagraph();
            p2.createRun().setText(
                    "S1={{step.1.signer}}|S2={{step.2.signer}}|S3={{step.3.signer}}|FirstItem={{form.items.1.item_name}}|Typo={{form.unknown_xyz}}");

            // Dynamic GRID table
            XWPFTable table = doc.createTable(2, 2);
            table.getRow(0).getCell(0).setText("Item");
            table.getRow(0).getCell(1).setText("Qty");
            table.getRow(1).getCell(0).setText("{{#form.items}}{{item_name}}");
            table.getRow(1).getCell(1).setText("{{qty}}{{/form.items}}");

            try (var os = Files.newOutputStream(tmp)) {
                doc.write(os);
            }
        }
        return tmp;
    }

    @Test
    public void testInspectRenderDocxAndMergedPdfWithUnifiedPageNumbers() throws Exception {
        Path tplPath = createSampleTemplateDocx();
        try {
            WorkflowDocxTemplateService svc = new WorkflowDocxTemplateService();

            String formFieldsJson = "["
                    + "{\"key\":\"priority\",\"label\":\"Priority\",\"type\":\"SELECT\",\"options\":[\"Urgent\",\"Normal\"]},"
                    + "{\"key\":\"items\",\"label\":\"Items\",\"type\":\"GRID\",\"columns\":["
                    + "{\"key\":\"item_name\",\"label\":\"Item\",\"type\":\"TEXT\"},"
                    + "{\"key\":\"qty\",\"label\":\"Qty\",\"type\":\"NUMBER\"}"
                    + "]}"
                    + "]";
            String stepsJson = "["
                    + "{\"name\":\"Manager Review\",\"type\":\"VALIDATE\"},"
                    + "{\"name\":\"Director Approve\",\"type\":\"APPROVE\"},"
                    + "{\"name\":\"VP Approve\",\"type\":\"APPROVE\"}"
                    + "]";

            // 1. Inspect placeholders
            WorkflowDocxTemplateService.InspectionResult inspect = svc.inspectTemplate(tplPath, formFieldsJson, stepsJson);
            Assert.assertTrue(inspect.matched.contains("sys.case_id"));
            Assert.assertTrue(inspect.matched.contains("sys.initiator_name"));
            Assert.assertTrue(inspect.matched.contains("form.priority.check:Urgent"));
            Assert.assertTrue(inspect.matched.contains("#form.items"));
            Assert.assertTrue(inspect.matched.contains("step.1.signer"));
            Assert.assertTrue(inspect.unknown.contains("form.unknown_xyz"));

            // 2. Build context with Return + Re-approval on Step 1, Pending Step 2, Auto-skipped Step 3
            DocumentDto docDto = new DocumentDto();
            docDto.setId("DOC-001");
            docDto.setTitle("Purchase Request");

            RouteDto routeDto = new RouteDto()
                    .setId("CASE-2026-01")
                    .setName("PR Workflow")
                    .setVersion(1)
                    .setCreateTimestamp(1700000000000L)
                    .setCreatorName("Alice Chen")
                    .setCreatorUsername("alice")
                    .setDepartmentName("R&D")
                    .setFormFields(formFieldsJson)
                    .setFormData("{\"priority\":\"Urgent\",\"items\":[{\"item_name\":\"Laptop\",\"qty\":\"2\"},{\"item_name\":\"Monitor\",\"qty\":\"4\"}]}");

            RouteStepDto s1Old = new RouteStepDto();
            s1Old.setName("Manager Review");
            s1Old.setType(RouteStepType.VALIDATE);
            s1Old.setValidatorUserName("old_mgr");
            s1Old.setTransition("VALIDATED");
            s1Old.setEndDateTimestamp(1700001000000L);

            RouteStepDto s2Return = new RouteStepDto();
            s2Return.setName("Director Approve");
            s2Return.setType(RouteStepType.APPROVE);
            s2Return.setValidatorUserName("dir_bob");
            s2Return.setTransition("RETURNED");
            s2Return.setEndDateTimestamp(1700002000000L);

            RouteStepDto s1New = new RouteStepDto();
            s1New.setName("Manager Review");
            s1New.setType(RouteStepType.VALIDATE);
            s1New.setValidatorUserName("new_mgr");
            s1New.setTransition("VALIDATED");
            s1New.setEndDateTimestamp(1700003000000L);

            RouteStepDto s2Pending = new RouteStepDto();
            s2Pending.setName("Director Approve");
            s2Pending.setType(RouteStepType.APPROVE);
            s2Pending.setEndDateTimestamp(null);

            RouteStepDto s3Skipped = new RouteStepDto();
            s3Skipped.setName("VP Approve");
            s3Skipped.setType(RouteStepType.APPROVE);
            s3Skipped.setTransition("SKIPPED");
            s3Skipped.setComment("AUTO_SKIPPED_SAME_REVIEWER");
            s3Skipped.setEndDateTimestamp(1700004000000L);

            List<RouteStepDto> steps = Arrays.asList(s1Old, s2Return, s1New, s2Pending, s3Skipped);
            WorkflowDocxTemplateService.TemplateContext ctx =
                    svc.buildContext(docDto, routeDto, steps, "PENDING", "zh_TW", -480);

            // 3. Render DOCX and verify replacements
            ByteArrayOutputStream docxOut = new ByteArrayOutputStream();
            svc.renderDocx(tplPath, ctx, docxOut);
            try (XWPFDocument filled = new XWPFDocument(new ByteArrayInputStream(docxOut.toByteArray()))) {
                String hdrText = filled.getHeaderList().get(0).getParagraphs().get(0).getText();
                Assert.assertTrue(hdrText.contains("Case: CASE-2026-01"));
                Assert.assertTrue(hdrText.contains("Title: Purchase Request"));

                String ftrText = filled.getFooterList().get(0).getParagraphs().get(0).getText();
                Assert.assertTrue(ftrText.contains("Route: PR Workflow"));

                String bodyP1 = filled.getParagraphs().get(0).getText();
                Assert.assertTrue(bodyP1.contains("Applicant: Alice Chen"));
                Assert.assertTrue(bodyP1.contains("■ Urgent"));
                Assert.assertTrue(bodyP1.contains("□ Normal"));

                String bodyP2 = filled.getParagraphs().get(1).getText();
                Assert.assertTrue(bodyP2.contains("S1=new_mgr"));
                Assert.assertTrue(bodyP2.contains("S2=|")); // Pending after return -> blank
                Assert.assertTrue(bodyP2.contains("S3=(略過)"));
                Assert.assertTrue(bodyP2.contains("FirstItem=Laptop"));

                // Dynamic GRID table should now have 1 header row + 2 cloned data rows = 3 rows
                XWPFTable tbl = filled.getTables().get(0);
                Assert.assertEquals(3, tbl.getNumberOfRows());
                XWPFTableRow r1 = tbl.getRow(1);
                XWPFTableRow r2 = tbl.getRow(2);
                Assert.assertEquals("Laptop", r1.getCell(0).getText());
                Assert.assertEquals("2", r1.getCell(1).getText());
                Assert.assertEquals("Monitor", r2.getCell(0).getText());
                Assert.assertEquals("4", r2.getCell(1).getText());
            }

            // 4. Render PDF with approval history appended on new page + unified x / y page numbers
            WorkflowPdfExportService.RoundRecord roundRec =
                    new WorkflowPdfExportService.RoundRecord(1, routeDto, "PENDING", steps);
            ByteArrayOutputStream pdfOut = new ByteArrayOutputStream();
            svc.renderPdf(tplPath, ctx, roundRec, docDto, "tester", true, "zh_TW", -480, pdfOut);
            byte[] pdfBytes = pdfOut.toByteArray();
            Assert.assertTrue(pdfBytes.length > 1000);

            try (PDDocument pdf = PDDocument.load(pdfBytes)) {
                int totalPages = pdf.getNumberOfPages();
                Assert.assertTrue("Expected at least 2 pages (template + new-page history)", totalPages >= 2);
                PDFTextStripper stripper = new PDFTextStripper();
                stripper.setStartPage(1);
                stripper.setEndPage(1);
                String page1Text = stripper.getText(pdf);
                Assert.assertTrue(page1Text.contains("1 / " + totalPages));
                Assert.assertTrue("Expected ■ glyph in PDF", page1Text.contains("■"));
                Assert.assertTrue("Expected □ glyph in PDF", page1Text.contains("□"));

                stripper.setStartPage(totalPages);
                stripper.setEndPage(totalPages);
                String lastPageText = stripper.getText(pdf);
                Assert.assertTrue(lastPageText.contains(totalPages + " / " + totalPages));
            }
        } finally {
            Files.deleteIfExists(tplPath);
        }
    }

    @Test
    public void testBuiltInTemplatesStarterDocxAcrossLocales() throws Exception {
        WorkflowDocxTemplateService svc = new WorkflowDocxTemplateService();
        String[] locales = {"zh_TW", "zh_CN", "ja", "vi", "en"};
        for (String folder : com.sismics.docs.core.util.BuiltInWorkflowTemplateLoader.TEMPLATE_FOLDERS) {
            for (String loc : locales) {
                jakarta.json.JsonObject tpl = com.sismics.docs.core.util.BuiltInWorkflowTemplateLoader.loadTemplate(folder, loc);
                String name = tpl.getString("name");
                String fieldsJson = tpl.getJsonArray("form_fields").toString();
                String stepsJson = tpl.getJsonArray("steps").toString();

                Path tmp = Files.createTempFile("builtin-starter-" + folder + "-" + loc + "-", ".docx");
                try {
                    try (var os = Files.newOutputStream(tmp)) {
                        svc.generateStarterDocx(name, fieldsJson, loc, os);
                    }
                    // Inspection must match placeholders with zero unknown tokens
                    WorkflowDocxTemplateService.InspectionResult inspect = svc.inspectTemplate(tmp, fieldsJson, stepsJson);
                    Assert.assertTrue("Expected matched placeholders for " + folder + "/" + loc, !inspect.matched.isEmpty());
                    Assert.assertTrue("Unexpected unknown placeholders for " + folder + "/" + loc + ": " + inspect.unknown,
                            inspect.unknown.isEmpty());

                    // Sample preview PDF with appended approval history must succeed with unified x / y
                    WorkflowDocxTemplateService.SamplePreviewBundle sample =
                            svc.buildSamplePreview(name, fieldsJson, stepsJson, loc);
                    ByteArrayOutputStream pdfOut = new ByteArrayOutputStream();
                    svc.renderPdf(tmp, sample.context, sample.roundRecord, sample.document,
                            "admin", true, loc, -480, pdfOut);
                    try (PDDocument pdf = PDDocument.load(pdfOut.toByteArray())) {
                        int total = pdf.getNumberOfPages();
                        Assert.assertTrue("Expected >= 2 pages for " + folder + "/" + loc, total >= 2);
                        PDFTextStripper stripper = new PDFTextStripper();
                        stripper.setStartPage(1);
                        stripper.setEndPage(1);
                        Assert.assertTrue(stripper.getText(pdf).contains("1 / " + total));
                    }
                } finally {
                    Files.deleteIfExists(tmp);
                }
            }
        }
    }
}
