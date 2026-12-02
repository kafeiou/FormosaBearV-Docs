package com.sismics.docs.core.util.format;

import com.google.common.io.Closer;
import com.lowagie.text.pdf.BaseFont;
import com.sismics.docs.core.model.context.AppContext;
import com.sismics.docs.core.util.PdfUtil;
import com.sismics.util.mime.MimeType;
import fr.opensagres.poi.xwpf.converter.pdf.PdfConverter;
import fr.opensagres.poi.xwpf.converter.pdf.PdfOptions;
import org.apache.pdfbox.io.MemoryUsageSetting;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.apache.poi.xwpf.usermodel.XWPFFooter;
import org.apache.poi.xwpf.usermodel.XWPFHeader;
import org.apache.poi.xwpf.usermodel.XWPFParagraph;
import org.apache.poi.xwpf.usermodel.XWPFTable;
import org.apache.poi.xwpf.usermodel.XWPFTableCell;
import org.apache.poi.xwpf.usermodel.XWPFTableRow;
import org.openxmlformats.schemas.wordprocessingml.x2006.main.CTPPr;
import org.openxmlformats.schemas.wordprocessingml.x2006.main.CTSpacing;
import org.openxmlformats.schemas.wordprocessingml.x2006.main.STLineSpacingRule;

import java.awt.image.BufferedImage;
import java.io.InputStream;
import java.io.OutputStream;
import java.math.BigInteger;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * DOCX format handler.
 *
 * @author bgamard
 */
public class DocxFormatHandler implements FormatHandler {
    /**
     * Temporary PDF file.
     */
    private Path temporaryPdfFile;

    @Override
    public boolean accept(String mimeType) {
        return MimeType.OFFICE_DOCUMENT.equals(mimeType);
    }

    @Override
    public BufferedImage generateThumbnail(Path file) throws Exception {
        // Use the PDF format handler
        return new PdfFormatHandler().generateThumbnail(getGeneratedPdf(file));
    }

    @Override
    public String extractContent(String language, Path file) throws Exception {
        // Use the PDF format handler
        return new PdfFormatHandler().extractContent(language, getGeneratedPdf(file));
    }

    @Override
    public void appendToPdf(Path file, PDDocument doc, boolean fitImageToPage, int margin, MemoryUsageSetting memUsageSettings, Closer closer) throws Exception {
        // Use the PDF format handler
        new PdfFormatHandler().appendToPdf(getGeneratedPdf(file), doc, fitImageToPage, margin, memUsageSettings, closer);
    }

    /**
     * Generate a PDF from this DOCX.
     *
     * @param file File
     * @return PDF file
     * @throws Exception e
     */
    private Path getGeneratedPdf(Path file) throws Exception {
        if (temporaryPdfFile == null) {
            temporaryPdfFile = AppContext.getInstance().getFileService().createTemporaryFile();
            try (InputStream inputStream = Files.newInputStream(file);
                 OutputStream outputStream = Files.newOutputStream(temporaryPdfFile)) {
                XWPFDocument document = new XWPFDocument(inputStream);
                normalizeParagraphLineSpacing(document);
                PdfOptions options = PdfOptions.create();
                options.fontEncoding(BaseFont.IDENTITY_H);
                options.fontProvider(PdfUtil.getFontProvider(containsCjk(document)));
                PdfConverter.getInstance().convert(document, outputStream, options);
            }
        }

        return temporaryPdfFile;
    }

    /**
     * Ensures paragraphs lacking an explicit w:line spacing attribute receive a clean 1.2x auto line height.
     * Works around an xdocreport PDF converter bug where CJK paragraphs with w:after/w:afterLines but no w:line
     * collapse vertically and overlap.
     */
    static void normalizeParagraphLineSpacing(XWPFDocument document) {
        normalizeParagraphs(document.getParagraphs());
        for (XWPFTable table : document.getTables()) {
            normalizeTableParagraphs(table);
        }
        for (XWPFHeader header : document.getHeaderList()) {
            normalizeParagraphs(header.getParagraphs());
        }
        for (XWPFFooter footer : document.getFooterList()) {
            normalizeParagraphs(footer.getParagraphs());
        }
    }

    private static void normalizeTableParagraphs(XWPFTable table) {
        for (XWPFTableRow row : table.getRows()) {
            for (XWPFTableCell cell : row.getTableCells()) {
                normalizeParagraphs(cell.getParagraphs());
                for (XWPFTable nested : cell.getTables()) {
                    normalizeTableParagraphs(nested);
                }
            }
        }
    }

    private static void normalizeParagraphs(java.util.List<XWPFParagraph> paragraphs) {
        if (paragraphs == null) {
            return;
        }
        for (XWPFParagraph p : paragraphs) {
            if (p.getCTP() == null) {
                continue;
            }
            CTPPr ppr = p.getCTP().isSetPPr() ? p.getCTP().getPPr() : p.getCTP().addNewPPr();
            CTSpacing sp = ppr.isSetSpacing() ? ppr.getSpacing() : ppr.addNewSpacing();
            if (!sp.isSetLine()) {
                sp.setLine(BigInteger.valueOf(288)); // 1.2x auto line spacing (240 = 1.0x)
                sp.setLineRule(STLineSpacingRule.AUTO);
            }
        }
    }

    private static boolean containsCjk(XWPFDocument document) {
        if (paragraphsContainCjk(document.getParagraphs())) {
            return true;
        }
        for (XWPFTable table : document.getTables()) {
            if (tableContainsCjk(table)) {
                return true;
            }
        }
        for (XWPFHeader header : document.getHeaderList()) {
            if (paragraphsContainCjk(header.getParagraphs())) {
                return true;
            }
        }
        for (XWPFFooter footer : document.getFooterList()) {
            if (paragraphsContainCjk(footer.getParagraphs())) {
                return true;
            }
        }
        return false;
    }

    private static boolean tableContainsCjk(XWPFTable table) {
        for (XWPFTableRow row : table.getRows()) {
            for (XWPFTableCell cell : row.getTableCells()) {
                if (paragraphsContainCjk(cell.getParagraphs())) {
                    return true;
                }
                for (XWPFTable nested : cell.getTables()) {
                    if (tableContainsCjk(nested)) {
                        return true;
                    }
                }
            }
        }
        return false;
    }

    private static boolean paragraphsContainCjk(java.util.List<XWPFParagraph> paragraphs) {
        if (paragraphs == null) {
            return false;
        }
        for (XWPFParagraph p : paragraphs) {
            String text = p.getText();
            if (text != null) {
                for (int i = 0; i < text.length(); i++) {
                    char c = text.charAt(i);
                    if ((c >= '\u2E80' && c <= '\u9FFF')
                            || (c >= '\uAC00' && c <= '\uD7AF')
                            || (c >= '\uF900' && c <= '\uFAFF')
                            || (c >= '\uFF00' && c <= '\uFFEF')) {
                        return true;
                    }
                }
            }
        }
        return false;
    }
}
