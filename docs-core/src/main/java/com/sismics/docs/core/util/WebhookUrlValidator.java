package com.sismics.docs.core.util;

import java.net.InetAddress;
import java.net.URI;
import java.net.UnknownHostException;
import java.util.Locale;

/**
 * Validates Webhook target URLs against SSRF vectors (non-http(s), cloud metadata / link-local,
 * multicast, unspecified addresses, and loopback unless explicitly allowed by system config).
 */
public final class WebhookUrlValidator {
    private WebhookUrlValidator() {
    }

    /**
     * Validates the URL syntax and resolved IP addresses.
     *
     * @param rawUrl Target webhook URL
     * @param allowLoopback Whether loopback addresses (localhost / 127.0.0.1 / ::1) are permitted
     * @return Validated URI
     * @throws IllegalArgumentException if the URL is invalid or blocked by SSRF policy
     */
    public static URI validate(String rawUrl, boolean allowLoopback) {
        if (rawUrl == null || rawUrl.trim().isEmpty()) {
            throw new IllegalArgumentException("Webhook URL is required");
        }
        String trimmed = rawUrl.trim();
        if (trimmed.length() > 500) {
            throw new IllegalArgumentException("Webhook URL must be at most 500 characters");
        }
        URI uri;
        try {
            uri = URI.create(trimmed);
        } catch (Exception e) {
            throw new IllegalArgumentException("Invalid Webhook URL format");
        }
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        if (!"http".equals(scheme) && !"https".equals(scheme)) {
            throw new IllegalArgumentException("Webhook URL must use http:// or https://");
        }
        String host = uri.getHost();
        if (host == null || host.isBlank()) {
            throw new IllegalArgumentException("Webhook URL must include a valid host");
        }
        if (uri.getUserInfo() != null && !uri.getUserInfo().isEmpty()) {
            throw new IllegalArgumentException("Webhook URL must not contain embedded credentials");
        }

        // Resolve all DNS A/AAAA records and inspect every address
        InetAddress[] addresses;
        try {
            addresses = InetAddress.getAllByName(host);
        } catch (UnknownHostException e) {
            throw new IllegalArgumentException("Unable to resolve Webhook host: " + host);
        }
        if (addresses == null || addresses.length == 0) {
            throw new IllegalArgumentException("Unable to resolve Webhook host: " + host);
        }

        for (InetAddress addr : addresses) {
            if (addr.isLinkLocalAddress() || addr.isMulticastAddress() || addr.isAnyLocalAddress()) {
                throw new IllegalArgumentException("Webhook target address is blocked (link-local, metadata, multicast, or unspecified): " + host);
            }
            // Extra explicit guard for IPv4 169.254.0.0/16 and 0.0.0.0/8
            byte[] raw = addr.getAddress();
            if (raw != null && raw.length == 4) {
                int b0 = raw[0] & 0xFF;
                int b1 = raw[1] & 0xFF;
                if (b0 == 0 || (b0 == 169 && b1 == 254)) {
                    throw new IllegalArgumentException("Webhook target address is blocked (cloud metadata / unspecified): " + host);
                }
            }
            if (addr.isLoopbackAddress() && !allowLoopback) {
                throw new IllegalArgumentException("Loopback webhook targets (localhost / 127.0.0.1 / ::1) are disabled in System Configuration");
            }
        }
        return uri;
    }
}
