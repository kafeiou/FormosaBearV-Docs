package com.sismics.docs.rest;

import com.sismics.docs.core.util.ConfigUtil;
import com.sismics.docs.core.util.ManualSeedService;
import com.sismics.docs.core.util.TransactionUtil;
import com.sismics.util.filter.TokenBasedSecurityFilter;
import jakarta.json.JsonArray;
import jakarta.json.JsonObject;
import jakarta.ws.rs.client.Entity;
import jakarta.ws.rs.core.Form;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.Response.Status;
import org.junit.Assert;
import org.junit.Test;

import java.util.HashSet;
import java.util.Set;

/**
 * Integration test for default {@code common} group and bundled multi-language manuals seeding.
 */
public class TestManualSeedResource extends BaseJerseyTest {

    @Test
    public void testCommonGroupAndManualSeed() throws Exception {
        String adminToken = adminToken();

        // 1. Ensure common group exists and is protected from rename/delete
        Response commonGroupResp = target().path("/group/common").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get();
        Assert.assertEquals(Status.OK, Status.fromStatusCode(commonGroupResp.getStatus()));

        Response renameResp = target().path("/group/common").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .post(Entity.form(new Form().param("name", "common_renamed")));
        Assert.assertEquals(Status.BAD_REQUEST, Status.fromStatusCode(renameResp.getStatus()));

        Response deleteResp = target().path("/group/common").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .delete();
        Assert.assertEquals(Status.BAD_REQUEST, Status.fromStatusCode(deleteResp.getStatus()));

        // 2. Create a brand-new regular user and verify automatic membership in common group
        clientUtil.createUser("manual_reader_user");
        String readerToken = clientUtil.login("manual_reader_user");

        JsonObject userInfo = target().path("/user").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, readerToken)
                .get(JsonObject.class);
        JsonArray groups = userInfo.getJsonArray("groups");
        boolean inCommon = false;
        for (int i = 0; i < groups.size(); i++) {
            if ("common".equals(groups.getString(i))) {
                inCommon = true;
                break;
            }
        }
        Assert.assertTrue("Newly created user must automatically belong to common group", inCommon);

        // 3. Lock encryption mode and trigger manual seeding
        TransactionUtil.handle(() -> ConfigUtil.lockFileEncrypt(false));
        ManualSeedService.seedBundledManuals();

        // 4. Regular user must see the visible 'manuals' tag
        JsonObject tagListJson = target().path("/tag/list").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, readerToken)
                .get(JsonObject.class);
        JsonArray tags = tagListJson.getJsonArray("tags");
        String manualsTagId = null;
        for (int i = 0; i < tags.size(); i++) {
            JsonObject t = tags.getJsonObject(i);
            if ("manuals".equals(t.getString("name"))) {
                manualsTagId = t.getString("id");
                Assert.assertFalse("manuals tag must be visible (not hidden)", t.getBoolean("hidden", false));
                break;
            }
        }
        Assert.assertNotNull("Regular user in common group must see the manuals tag", manualsTagId);

        // 5. Regular user must see the 'User Manual / 使用手冊' document under 'manuals' and all 16 PDFs
        JsonObject docsJson = target().path("/tag/" + manualsTagId + "/documents").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, readerToken)
                .get(JsonObject.class);
        JsonArray docs = docsJson.getJsonArray("documents");
        Assert.assertEquals(1, docs.size());
        String manualDocId = docs.getJsonObject(0).getString("id");
        Assert.assertEquals(ManualSeedService.MANUALS_DOC_TITLE, docs.getJsonObject(0).getString("title"));

        JsonObject filesJson = target().path("/file/list")
                .queryParam("id", manualDocId)
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, readerToken)
                .get(JsonObject.class);
        JsonArray files = filesJson.getJsonArray("files");
        Assert.assertEquals("All 16 language manual PDFs must be attached", 16, files.size());

        Set<String> fileNames = new HashSet<>();
        for (int i = 0; i < files.size(); i++) {
            fileNames.add(files.getJsonObject(i).getString("name"));
        }
        Assert.assertTrue(fileNames.contains("繁體使用手冊.pdf"));
        Assert.assertTrue(fileNames.contains("User Manual.pdf"));
        Assert.assertTrue(fileNames.contains("日本語ユーザーマニュアル.pdf"));
        Assert.assertTrue(fileNames.contains("Корисничко упутство.pdf"));

        // 6. Calling seedBundledManuals() again must be idempotent (still 16 files)
        ManualSeedService.seedBundledManuals();
        filesJson = target().path("/file/list")
                .queryParam("id", manualDocId)
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, readerToken)
                .get(JsonObject.class);
        Assert.assertEquals(16, filesJson.getJsonArray("files").size());
    }
}
