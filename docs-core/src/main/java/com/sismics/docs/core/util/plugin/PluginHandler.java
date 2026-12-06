package com.sismics.docs.core.util.plugin;

import java.util.Optional;

/**
 * SPI interface for backend plugin handlers.
 */
public interface PluginHandler {
    /**
     * Handler identifier referenced by plugin.json "handler".
     */
    String getId();

    /**
     * Handles an action invoked via /api/plugin/{pluginId}/action/{action}.
     */
    PluginResult handleAction(String method, String action, PluginContext context) throws Exception;

    /**
     * Checks whether this enabled plugin should be visible in navigation for the given user.
     * Defaults to {@code true} (visible to all authenticated users).
     */
    default boolean isVisibleTo(PluginContext context) {
        return true;
    }

    /**
     * Checks whether the given tagId is actively referenced by this plugin's data.
     * Returns a human-readable reason if deletion of the tag should be blocked.
     */
    default Optional<String> findTagReferenceReason(String tagId) {
        return Optional.empty();
    }

    /**
     * Invoked when the plugin is enabled by an administrator.
     */
    default void onEnabled(String installerUserId) throws Exception {
    }

    /**
     * Invoked when the plugin is disabled by an administrator.
     */
    default void onDisabled(String actorUserId) throws Exception {
    }

    /**
     * Invoked when an already-installed official plugin is manually upgraded to a newer bundled version.
     */
    default void onUpgraded(String fromVersion, String toVersion, String actorUserId) throws Exception {
    }
}
