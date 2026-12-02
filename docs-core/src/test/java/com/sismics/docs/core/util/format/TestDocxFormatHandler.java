package com.sismics.docs.core.util.format;

import com.lowagie.text.Font;
import com.sismics.docs.core.util.PdfUtil;
import fr.opensagres.poi.xwpf.converter.pdf.PdfConverter;
import fr.opensagres.poi.xwpf.converter.pdf.PdfOptions;
import fr.opensagres.xdocreport.itext.extension.font.IFontProvider;
import com.lowagie.text.pdf.BaseFont;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.apache.poi.xwpf.usermodel.XWPFParagraph;
import org.apache.poi.xwpf.usermodel.XWPFRun;
import org.junit.Assert;
import org.junit.Test;

import java.awt.Color;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;

/**
 * Tests for DOCX CJK and multi-language font fallback during PDF conversion.
 */
public class TestDocxFormatHandler {

    @Test
    public void testCjkDocxWithLatinFontPreservesChinese() throws Exception {
        // 1. Verify getFontProvider(true) falls back to a CJK-capable font even when Arial is requested
        IFontProvider cjkProvider = PdfUtil.getFontProvider(true);
        Font resolved = cjkProvider.getFont("Arial", BaseFont.IDENTITY_H, 12f, Font.NORMAL, Color.BLACK);
        Assert.assertNotNull(resolved);
        Assert.assertNotNull(resolved.getBaseFont());
        Assert.assertTrue("Resolved font must contain CJK glyphs",
                resolved.getBaseFont().charExists('\u4e2d') && resolved.getBaseFont().charExists('\u6587'));

        // 2. Build a DOCX where Chinese text is explicitly styled with Arial (reproducing Word w:ascii="Arial")
        ByteArrayOutputStream docxOut = new ByteArrayOutputStream();
        try (XWPFDocument doc = new XWPFDocument()) {
            doc.createStyles();
            org.openxmlformats.schemas.wordprocessingml.x2006.main.CTSectPr sectPr = doc.getDocument().getBody().addNewSectPr();
            org.openxmlformats.schemas.wordprocessingml.x2006.main.CTPageSz pgSz = sectPr.addNewPgSz();
            pgSz.setW(java.math.BigInteger.valueOf(11906));
            pgSz.setH(java.math.BigInteger.valueOf(16838));
            XWPFParagraph p = doc.createParagraph();
            XWPFRun run = p.createRun();
            run.setFontFamily("Arial");
            run.setFontSize(13);
            run.setText("有害物質送測流程 SOP 測試 2026");
            doc.write(docxOut);
        }

        // 3. Convert to PDF using PdfUtil.getFontProvider(true)
        ByteArrayOutputStream pdfOut = new ByteArrayOutputStream();
        try (XWPFDocument doc = new XWPFDocument(new ByteArrayInputStream(docxOut.toByteArray()))) {
            PdfOptions options = PdfOptions.create();
            options.fontEncoding(BaseFont.IDENTITY_H);
            options.fontProvider(PdfUtil.getFontProvider(true));
            PdfConverter.getInstance().convert(doc, pdfOut, options);
        }

        // 4. Verify Chinese text is present and extractable in the generated PDF
        try (PDDocument pdDoc = PDDocument.load(pdfOut.toByteArray())) {
            String text = new PDFTextStripper().getText(pdDoc);
            Assert.assertTrue("PDF must contain Chinese title", text.contains("有害物質送測流程"));
            Assert.assertTrue("PDF must contain Latin/numeric text", text.contains("SOP"));
            Assert.assertTrue("PDF must contain year", text.contains("2026"));
        }
    }

    @Test
    public void testNormalizeParagraphLineSpacing() {
        try (XWPFDocument doc = new XWPFDocument()) {
            XWPFParagraph pNoLine = doc.createParagraph();
            pNoLine.getCTP().addNewPPr().addNewSpacing().setAfter(java.math.BigInteger.valueOf(180));

            XWPFParagraph pExplicit = doc.createParagraph();
            pExplicit.getCTP().addNewPPr().addNewSpacing().setLine(java.math.BigInteger.valueOf(360));

            DocxFormatHandler.normalizeParagraphLineSpacing(doc);

            Assert.assertEquals(java.math.BigInteger.valueOf(288), pNoLine.getCTP().getPPr().getSpacing().getLine());
            Assert.assertEquals(java.math.BigInteger.valueOf(360), pExplicit.getCTP().getPPr().getSpacing().getLine());
        } catch (Exception e) {
            Assert.fail(e.getMessage());
        }
    }

    @Test
    public void testNonCjkFontProviderResolvesCleanly() {
        IFontProvider nonCjkProvider = PdfUtil.getFontProvider(false);
        Font resolved = nonCjkProvider.getFont("NonExistentFontXYZ", BaseFont.IDENTITY_H, 0f, Font.NORMAL, Color.BLACK);
        Assert.assertNotNull(resolved);
        Assert.assertNotNull(resolved.getBaseFont());
        Assert.assertTrue("Fallback size guard must ensure positive font size", resolved.getSize() > 0f);
    }
}
