package com.sismics.docs.core.util;

import com.google.common.base.Strings;
import com.google.common.io.ByteStreams;
import com.google.common.io.Closer;
import com.google.common.io.Resources;
import com.lowagie.text.FontFactory;
import com.lowagie.text.pdf.BaseFont;
import com.sismics.docs.core.constant.Constants;
import com.sismics.docs.core.dao.dto.DocumentDto;
import com.sismics.docs.core.model.jpa.File;
import com.sismics.docs.core.model.jpa.User;
import com.sismics.util.mime.MimeType;
import com.sismics.docs.core.util.format.FormatHandler;
import com.sismics.docs.core.util.format.FormatHandlerUtil;
import com.sismics.docs.core.util.pdf.PdfPage;
import fr.opensagres.xdocreport.itext.extension.font.IFontProvider;
import org.apache.pdfbox.io.MemoryUsageSetting;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.font.PDFont;
import org.apache.pdfbox.pdmodel.font.PDType0Font;
import org.apache.pdfbox.pdmodel.font.DocsPDType1Font;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.awt.Color;
import java.awt.Font;
import java.awt.GraphicsEnvironment;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.file.Files;
import java.nio.file.Path;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.List;

/**
 * PDF utilities.
 * 
 * @author bgamard
 */
public class PdfUtil {
    /**
     * Logger.
     */
    private static final Logger log = LoggerFactory.getLogger(PdfUtil.class);

    /**
     * Bundled Pan-CJK + Vietnamese + Latin font family name.
     */
    public static final String BUNDLED_CJK_FONT_FAMILY = "Noto Sans CJK TC";

    /**
     * Classpath resource of the bundled TrueType-outline Pan-CJK font.
     * TrueType (glyf) outlines are required so that iText 2.1.7 subsets the font as
     * CIDFontType2/FontFile2 (fully compatible with Adobe Acrobat) and PDFBox can embed it.
     */
    public static final String BUNDLED_CJK_FONT_RESOURCE = "fonts/NotoSansCJKtc-Regular.ttf";

    /**
     * Extracted on-disk path of the bundled Pan-CJK font (for PDFBox embedding).
     */
    private static volatile Path bundledCjkFontFile = null;

    /**
     * Flag to ensure fonts are registered only once.
     */
    private static volatile boolean fontsRegistered = false;

    /**
     * Convert a document and its files to a merged PDF file.
     * 
     * @param documentDto Document DTO
     * @param fileList List of files
     * @param fitImageToPage Fit images to the page
     * @param metadata Add a page with metadata
     * @param margin Margins in millimeters
     * @param outputStream Output stream to write to, will be closed
     */
    public static void convertToPdf(DocumentDto documentDto, List<File> fileList,
            boolean fitImageToPage, boolean metadata, int margin, OutputStream outputStream) throws Exception {
        // Setup PDFBox
        Closer closer = Closer.create();
        MemoryUsageSetting memUsageSettings = MemoryUsageSetting.setupMixed(1000000); // 1MB max memory usage
        memUsageSettings.setTempDir(new java.io.File(System.getProperty("java.io.tmpdir"))); // To OS temp

        // Create a blank PDF
        try (PDDocument doc = new PDDocument(memUsageSettings)) {
            // Add metadata
            if (metadata) {
                PDPage page = new PDPage();
                doc.addPage(page);
                PDFont cjkFont = loadBundledCjkFont(doc);
                PDFont regularFont = cjkFont != null ? cjkFont : DocsPDType1Font.HELVETICA;
                PDFont boldFont = cjkFont != null ? cjkFont : DocsPDType1Font.HELVETICA_BOLD;
                try (PdfPage pdfPage = new PdfPage(doc, page, margin * Constants.MM_PER_INCH, regularFont, 12)) {
                    SimpleDateFormat dateFormat = new SimpleDateFormat("yyyy-MM-dd");
                    pdfPage.addText(documentDto.getTitle(), true, boldFont, 16)
                        .newLine()
                        .addText("Created by " + documentDto.getCreator()
                            + " on " + dateFormat.format(new Date(documentDto.getCreateTimestamp())), true)
                        .newLine()
                        .addText(documentDto.getDescription())
                        .newLine();
                    if (!Strings.isNullOrEmpty(documentDto.getSubject())) {
                        pdfPage.addText("Subject: " + documentDto.getSubject());
                    }
                    if (!Strings.isNullOrEmpty(documentDto.getIdentifier())) {
                        pdfPage.addText("Identifier: " + documentDto.getIdentifier());
                    }
                    if (!Strings.isNullOrEmpty(documentDto.getPublisher())) {
                        pdfPage.addText("Publisher: " + documentDto.getPublisher());
                    }
                    if (!Strings.isNullOrEmpty(documentDto.getFormat())) {
                        pdfPage.addText("Format: " + documentDto.getFormat());
                    }
                    if (!Strings.isNullOrEmpty(documentDto.getSource())) {
                        pdfPage.addText("Source: " + documentDto.getSource());
                    }
                    if (!Strings.isNullOrEmpty(documentDto.getType())) {
                        pdfPage.addText("Type: " + documentDto.getType());
                    }
                    if (!Strings.isNullOrEmpty(documentDto.getCoverage())) {
                        pdfPage.addText("Coverage: " + documentDto.getCoverage());
                    }
                    if (!Strings.isNullOrEmpty(documentDto.getRights())) {
                        pdfPage.addText("Rights: " + documentDto.getRights());
                    }
                    pdfPage.addText("Language: " + documentDto.getLanguage())
                        .newLine()
                        .addText("Files in this document : " + fileList.size(), false, boldFont, 12);
                }
            }
            
            // Add files
            for (File file : fileList) {
                Path storedFile = DirectoryUtil.getStorageDirectory(file).resolve(file.getName());

                // Decrypt the file to a temporary file
                Path unencryptedFile = EncryptionUtil.decryptFile(storedFile, file.getPrivateKey());
                FormatHandler formatHandler = FormatHandlerUtil.find(file.getMimeType());
                if (formatHandler != null) {
                    formatHandler.appendToPdf(unencryptedFile, doc, fitImageToPage, margin, memUsageSettings, closer);
                }
            }
            
            doc.save(outputStream); // Write to the output stream
            closer.close(); // Close all remaining opened PDF
        }
    }

    /**
     * Register bundled and system fonts for Java 2D (AWT) and iText PDF generation.
     */
    public static synchronized void registerFonts() {
        if (fontsRegistered) {
            return;
        }
        try {
            registerBundledFont("fonts/LiberationMono-Regular.ttf", "sismics_docs_font_mono", ".ttf", "LiberationMono-Regular");
            bundledCjkFontFile = registerBundledFont(BUNDLED_CJK_FONT_RESOURCE, "teedy_ng_font_cjk", ".ttf", BUNDLED_CJK_FONT_FAMILY);
            FontFactory.registerDirectories();
            fontsRegistered = true;
        } catch (Exception e) {
            log.error("Error loading bundled fonts", e);
        }
    }

    /**
     * Loads the bundled Pan-CJK TrueType font as an embedded (subsetted) PDFBox Type0 font.
     *
     * @param doc Target PDF document
     * @return Embedded font, or null if unavailable
     */
    public static PDFont loadBundledCjkFont(PDDocument doc) {
        registerFonts();
        Path fontFile = bundledCjkFontFile;
        if (fontFile == null || !Files.exists(fontFile)) {
            return null;
        }
        try {
            return PDType0Font.load(doc, fontFile.toFile());
        } catch (Exception e) {
            log.warn("Unable to embed bundled CJK font in PDF", e);
            return null;
        }
    }

    private static Path registerBundledFont(String resourcePath, String tempPrefix, String tempSuffix, String alias) throws Exception {
        URL url = Resources.getResource(resourcePath);
        try (InputStream is = url.openStream()) {
            Path file = Files.createTempFile(tempPrefix, tempSuffix);
            file.toFile().deleteOnExit();
            try (OutputStream os = Files.newOutputStream(file)) {
                ByteStreams.copy(is, os);
            }
            try {
                Font awtFont = Font.createFont(Font.TRUETYPE_FONT, file.toFile());
                GraphicsEnvironment.getLocalGraphicsEnvironment().registerFont(awtFont);
            } catch (Throwable t) {
                // AWT may be unavailable on minimal headless Linux/Docker images (e.g. missing fontconfig);
                // PDF generation through iText/PDFBox must keep working regardless.
                log.warn("Unable to register font " + alias + " with Java 2D: " + t.getMessage());
            }
            FontFactory.register(file.toAbsolutePath().toString(), alias);
            return file;
        }
    }

    /**
     * Returns an iText font provider that falls back to the bundled Pan-CJK font
     * whenever the requested font is unavailable or lacks CJK glyphs.
     *
     * @return IFontProvider
     */
    public static IFontProvider getFontProvider() {
        return getFontProvider(true);
    }

    /**
     * Returns an iText font provider aware of whether the document requires CJK glyphs.
     *
     * @param requireCjk true if the document contains CJK characters (zh/ja/ko)
     * @return IFontProvider
     */
    public static IFontProvider getFontProvider(boolean requireCjk) {
        registerFonts();
        final String[] nonCjkFallbacks = {"DejaVu Sans", "Liberation Sans", "Arial", BUNDLED_CJK_FONT_FAMILY};
        return (String familyName, String encoding, float size, int style, Color color) -> {
            float effectiveSize = size > 0 ? size : 11f;
            if (familyName != null && !familyName.isBlank()) {
                try {
                    com.lowagie.text.Font font = FontFactory.getFont(familyName, BaseFont.IDENTITY_H, BaseFont.EMBEDDED, effectiveSize, style, color);
                    if (font != null && font.getBaseFont() != null
                            && (!requireCjk || supportsCjk(font.getBaseFont()))) {
                        return font;
                    }
                } catch (Exception e) {
                    // Ignore and fall back below
                }
            }
            if (!requireCjk) {
                for (String fallback : nonCjkFallbacks) {
                    try {
                        com.lowagie.text.Font font = FontFactory.getFont(fallback, BaseFont.IDENTITY_H, BaseFont.EMBEDDED, effectiveSize, style, color);
                        if (font != null && font.getBaseFont() != null) {
                            return font;
                        }
                    } catch (Exception ignored) {
                    }
                }
            }
            return FontFactory.getFont(BUNDLED_CJK_FONT_FAMILY, BaseFont.IDENTITY_H, BaseFont.EMBEDDED, effectiveSize, style, color);
        };
    }

    private static boolean supportsCjk(BaseFont baseFont) {
        return baseFont.charExists('\u4e2d') && baseFont.charExists('\u6587');
    }

    /**
     * Converts a single file (DOCX, PPTX, ODT) to a PDF file if needed and caches it.
     *
     * @param file File entity
     * @param user Owner user (for private key decryption)
     * @return Path to the stored or cached PDF file, or null if not convertible
     * @throws Exception If an error occurs during conversion
     */
    public static Path getOrCreatePdfFile(File file, User user) throws Exception {
        Path storageDir = DirectoryUtil.getStorageDirectory(file);
        
        // If it's already a native PDF, return the original stored file
        if (MimeType.APPLICATION_PDF.equals(file.getMimeType())) {
            return storageDir.resolve(file.getName());
        }

        // Check if converted PDF cache already exists
        Path cachedPdfFile = storageDir.resolve(file.getName() + "_pdf");
        if (Files.exists(cachedPdfFile)) {
            return cachedPdfFile;
        }

        // Find format handler
        FormatHandler formatHandler = FormatHandlerUtil.find(file.getMimeType());
        if (formatHandler == null) {
            return null;
        }

        Path storedFile = storageDir.resolve(file.getName());
        if (!Files.exists(storedFile)) {
            return null;
        }

        // Decrypt to temp file if encrypted
        Path unencryptedFile = ConfigUtil.isFileEncrypt() ?
                EncryptionUtil.decryptFile(storedFile, user.getPrivateKey()) : storedFile;

        // Convert to PDF using mixed memory (50MB RAM + temporary disk scratch file)
        Path tempPdf = Files.createTempFile("converted_", ".pdf");
        MemoryUsageSetting memSetting = MemoryUsageSetting.setupMixed(50L * 1024L * 1024L);
        try (PDDocument doc = new PDDocument(memSetting);
             Closer closer = Closer.create()) {
            formatHandler.appendToPdf(unencryptedFile, doc, false, 0, memSetting, closer);
            try (OutputStream pdfOut = Files.newOutputStream(tempPdf)) {
                doc.save(pdfOut);
            }
        } finally {
            if (ConfigUtil.isFileEncrypt() && unencryptedFile != null && !unencryptedFile.equals(storedFile)) {
                try {
                    Files.deleteIfExists(unencryptedFile);
                } catch (Exception ignored) {
                }
            }
        }

        // Save to cachedPdfFile (encrypting if file encryption is enabled)
        try (InputStream pdfIn = Files.newInputStream(tempPdf);
             OutputStream cachedOut = ConfigUtil.isFileEncrypt() ?
                     EncryptionUtil.encryptOutputStream(Files.newOutputStream(cachedPdfFile), user.getPrivateKey()) :
                     Files.newOutputStream(cachedPdfFile)) {
            ByteStreams.copy(pdfIn, cachedOut);
        } finally {
            try {
                Files.deleteIfExists(tempPdf);
            } catch (Exception ignored) {
            }
        }

        return cachedPdfFile;
    }
}
