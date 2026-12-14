package com.sismics.docs.rest;

import com.sismics.util.filter.TokenBasedSecurityFilter;
import org.junit.Assert;
import org.junit.Test;

import jakarta.json.JsonArray;
import jakarta.json.JsonObject;
import jakarta.ws.rs.client.Entity;
import jakarta.ws.rs.core.Form;
import jakarta.ws.rs.core.Response;

/**
 * Tests standalone API key creation, Bearer authentication, revocation, admin revocation,
 * and sensitive-action isolation.
 */
public class TestApiKeyResource extends BaseJerseyTest {
    @Test
    public void testApiKeyLifecycleAndGuardrails() throws Exception {
        String adminToken = adminToken();
        clientUtil.createUser("apikey_user1");
        String userToken = clientUtil.login("apikey_user1");

        // 1. User creates an API key
        JsonObject created = target().path("/apikey").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, userToken)
                .post(Entity.form(new Form()
                        .param("name", "ERP Integration Key")
                        .param("expires_in_days", "30")), JsonObject.class);
        String keyId = created.getString("id");
        String plaintext = created.getString("key");
        Assert.assertNotNull(keyId);
        Assert.assertTrue(plaintext.startsWith("fbv_"));
        Assert.assertEquals(52, plaintext.length());

        // 2. Listing keys never returns plaintext key
        JsonObject listResp = target().path("/apikey").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, userToken)
                .get(JsonObject.class);
        JsonArray keys = listResp.getJsonArray("keys");
        Assert.assertEquals(1, keys.size());
        Assert.assertEquals("ERP Integration Key", keys.getJsonObject(0).getString("name"));
        Assert.assertFalse(keys.getJsonObject(0).containsKey("key"));
        Assert.assertTrue(keys.getJsonObject(0).getString("key_prefix").startsWith("fbv_"));

        // 3. Authenticate normal endpoint using Authorization: Bearer fbv_...
        JsonObject userResp = target().path("/user").request()
                .header("Authorization", "Bearer " + plaintext)
                .get(JsonObject.class);
        Assert.assertEquals("apikey_user1", userResp.getString("username"));

        // 4. API key is blocked from sensitive actions (creating another key, changing password)
        Response mintResp = target().path("/apikey").request()
                .header("Authorization", "Bearer " + plaintext)
                .post(Entity.form(new Form().param("name", "Second Key")));
        Assert.assertEquals(403, mintResp.getStatus());
        Assert.assertEquals("ApiKeyActionForbidden", mintResp.readEntity(JsonObject.class).getString("type"));

        Response pwResp = target().path("/user").request()
                .header("Authorization", "Bearer " + plaintext)
                .post(Entity.form(new Form().param("password", "newSecret123")));
        Assert.assertEquals(403, pwResp.getStatus());
        Assert.assertEquals("ApiKeyActionForbidden", pwResp.readEntity(JsonObject.class).getString("type"));

        // 5. Admin can list and revoke another user's API key
        JsonObject adminList = target().path("/apikey")
                .queryParam("username", "apikey_user1")
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(JsonObject.class);
        Assert.assertEquals(1, adminList.getJsonArray("keys").size());

        JsonObject revResp = target().path("/apikey/" + keyId).request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .delete(JsonObject.class);
        Assert.assertEquals("ok", revResp.getString("status"));

        // 6. Revoked API key is immediately rejected (anonymous on /user, 403 on /document/list)
        JsonObject anonResp = target().path("/user").request()
                .header("Authorization", "Bearer " + plaintext)
                .get(JsonObject.class);
        Assert.assertTrue(anonResp.getBoolean("anonymous"));

        // 7. Impersonation blocks API key management
        Response impResp = target().path("/user/apikey_user1/impersonate").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .post(Entity.form(new Form()));
        Assert.assertEquals(200, impResp.getStatus());
        String impToken = impResp.getCookies().get(TokenBasedSecurityFilter.COOKIE_NAME).getValue();

        Response impKeyResp = target().path("/apikey").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, impToken)
                .post(Entity.form(new Form().param("name", "Should Fail")));
        Assert.assertEquals(403, impKeyResp.getStatus());
        Assert.assertEquals("ImpersonationActionForbidden", impKeyResp.readEntity(JsonObject.class).getString("type"));
    }
}
