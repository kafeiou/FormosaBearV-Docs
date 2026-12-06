package com.sismics.docs.core.util.plugin;

import jakarta.json.JsonObject;

/**
 * Result returned by a {@link PluginHandler} action (either JSON or binary download).
 */
public class PluginResult {
    private final int statusCode;
    private final JsonObject json;
    private final byte[] binaryData;
    private final String htmlContent;
    private final String contentType;
    private final String fileName;

    private PluginResult(int statusCode, JsonObject json, byte[] binaryData, String htmlContent, String contentType, String fileName) {
        this.statusCode = statusCode;
        this.json = json;
        this.binaryData = binaryData;
        this.htmlContent = htmlContent;
        this.contentType = contentType;
        this.fileName = fileName;
    }

    public static PluginResult ok(JsonObject json) {
        return new PluginResult(200, json, null, null, "application/json", null);
    }

    public static PluginResult binary(byte[] bytes, String contentType, String fileName) {
        return new PluginResult(200, null, bytes, null, contentType, fileName);
    }

    public static PluginResult html(String html) {
        return new PluginResult(200, null, null, html, "text/html; charset=UTF-8", null);
    }

    public static PluginResult error(int statusCode, JsonObject json) {
        return new PluginResult(statusCode, json, null, null, "application/json", null);
    }

    public int getStatusCode() { return statusCode; }
    public JsonObject getJson() { return json; }
    public byte[] getBinaryData() { return binaryData; }
    public String getHtmlContent() { return htmlContent; }
    public String getContentType() { return contentType; }
    public String getFileName() { return fileName; }
    public boolean isBinary() { return binaryData != null; }
    public boolean isHtml() { return htmlContent != null; }
}
