package com.sismics.docs.core.util;

import jakarta.json.Json;
import jakarta.json.JsonArray;
import jakarta.json.JsonObject;
import org.junit.Assert;
import org.junit.Test;

import java.util.Arrays;
import java.util.Collections;

/**
 * Unit tests for {@link WorkflowRoutingRuleEvaluator}.
 */
public class TestWorkflowRoutingRuleEvaluator {

    @Test
    public void testNumericAndStringOperators() {
        JsonObject data = Json.createObjectBuilder()
                .add("amount", 50000)
                .add("doc_type", "ISO13485")
                .add("urgent", true)
                .add("notes", "Medical device SOP")
                .build();

        JsonObject gteTrue = group("AND", clause("amount", "GTE", "50000"));
        JsonObject gtFalse = group("AND", clause("amount", "GT", "50000"));
        JsonObject eqStr = group("AND", clause("doc_type", "EQ", "iso13485"));
        JsonObject containsStr = group("AND", clause("notes", "CONTAINS", "device"));
        JsonObject boolTrue = group("AND", clause("urgent", "EQ", "true"));

        Assert.assertTrue(WorkflowRoutingRuleEvaluator.evaluateConditionGroup(gteTrue, data));
        Assert.assertFalse(WorkflowRoutingRuleEvaluator.evaluateConditionGroup(gtFalse, data));
        Assert.assertTrue(WorkflowRoutingRuleEvaluator.evaluateConditionGroup(eqStr, data));
        Assert.assertTrue(WorkflowRoutingRuleEvaluator.evaluateConditionGroup(containsStr, data));
        Assert.assertTrue(WorkflowRoutingRuleEvaluator.evaluateConditionGroup(boolTrue, data));
    }

    @Test
    public void testAndOrCombinators() {
        JsonObject data = Json.createObjectBuilder()
                .add("doc_type", "ISO13485")
                .add("amount", 30000)
                .build();

        JsonObject andFail = group("AND",
                clause("doc_type", "EQ", "ISO13485"),
                clause("amount", "GTE", "50000"));
        JsonObject orPass = group("OR",
                clause("doc_type", "EQ", "ISO13485"),
                clause("amount", "GTE", "50000"));

        Assert.assertFalse(WorkflowRoutingRuleEvaluator.evaluateConditionGroup(andFail, data));
        Assert.assertTrue(WorkflowRoutingRuleEvaluator.evaluateConditionGroup(orPass, data));
    }

    @Test
    public void testDateRangeAutoDayCount() {
        JsonObject data = Json.createObjectBuilder()
                .add("leave_dates", Json.createObjectBuilder()
                        .add("start", "2026-12-01")
                        .add("end", "2026-12-05"))
                .build();

        // Inclusive days: Dec 1..Dec 5 = 5 days
        Assert.assertTrue(WorkflowRoutingRuleEvaluator.evaluateConditionGroup(group("AND", clause("leave_dates", "EQ", "5")), data));
        Assert.assertTrue(WorkflowRoutingRuleEvaluator.evaluateConditionGroup(group("AND", clause("leave_dates", "GT", "3")), data));
        Assert.assertFalse(WorkflowRoutingRuleEvaluator.evaluateConditionGroup(group("AND", clause("leave_dates", "GT", "5")), data));
    }

    @Test
    public void testArrayAndEmptyOperators() {
        JsonObject data = Json.createObjectBuilder()
                .add("tags", Json.createArrayBuilder().add("HR").add("IT"))
                .add("recipients", Json.createArrayBuilder()
                        .add(Json.createObjectBuilder().add("type", "GROUP").add("name", "RD"))
                        .add(Json.createObjectBuilder().add("type", "USER").add("name", "alice")))
                .add("blank_field", "")
                .build();

        Assert.assertTrue(WorkflowRoutingRuleEvaluator.evaluateConditionGroup(group("AND", clause("tags", "CONTAINS", "it")), data));
        Assert.assertTrue(WorkflowRoutingRuleEvaluator.evaluateConditionGroup(group("AND", clause("tags", "NOT_CONTAINS", "finance")), data));
        Assert.assertTrue(WorkflowRoutingRuleEvaluator.evaluateConditionGroup(group("AND", clause("recipients", "CONTAINS", "RD")), data));
        Assert.assertTrue(WorkflowRoutingRuleEvaluator.evaluateConditionGroup(group("AND", clause("recipients", "CONTAINS", "USER:alice")), data));
        Assert.assertTrue(WorkflowRoutingRuleEvaluator.evaluateConditionGroup(group("AND", clause("blank_field", "IS_EMPTY", "")), data));
        Assert.assertTrue(WorkflowRoutingRuleEvaluator.evaluateConditionGroup(group("AND", clause("missing_field", "IS_EMPTY", "")), data));
        Assert.assertTrue(WorkflowRoutingRuleEvaluator.evaluateConditionGroup(group("AND", clause("tags", "IS_NOT_EMPTY", "")), data));
    }

    @Test
    public void testMergeFormDataAndFirstMatchingRule() {
        JsonObject merged = WorkflowRoutingRuleEvaluator.mergeFormData(
                "{\"doc_type\":\"ISO13485\",\"amount\":10000}",
                Arrays.asList("{\"quoted_price\":250000}", "{\"amount\":120000}"));
        Assert.assertEquals(120000, merged.getInt("amount"));
        Assert.assertEquals(250000, merged.getInt("quoted_price"));

        JsonArray rules = Json.createArrayBuilder()
                .add(Json.createObjectBuilder()
                        .add("condition", group("AND", clause("quoted_price", "GTE", "300000")))
                        .add("target", Json.createObjectBuilder().add("type", "ORG_MANAGER").add("name", "4")))
                .add(Json.createObjectBuilder()
                        .add("condition", group("AND", clause("quoted_price", "GTE", "200000")))
                        .add("target", Json.createObjectBuilder().add("type", "ORG_MANAGER").add("name", "3")))
                .build();
        JsonObject matched = WorkflowRoutingRuleEvaluator.findFirstMatchingTargetRule(rules, merged);
        Assert.assertNotNull(matched);
        Assert.assertEquals("3", matched.getJsonObject("target").getString("name"));
    }

    @Test(expected = IllegalArgumentException.class)
    public void testInvalidOperatorRejected() {
        WorkflowRoutingRuleEvaluator.validateAndNormalizeConditionGroup(group("AND", clause("amount", "INVALID_OP", "10")));
    }

    @Test
    public void testExtractReferencedFields() {
        JsonObject sc = group("AND", clause("amount", "GTE", "1000"));
        JsonArray tr = Json.createArrayBuilder()
                .add(Json.createObjectBuilder()
                        .add("condition", group("OR", clause("doc_type", "EQ", "ISO"), clause("quoted_price", "GT", "500"))))
                .build();
        Assert.assertEquals(
                new java.util.LinkedHashSet<>(Arrays.asList("amount", "doc_type", "quoted_price")),
                WorkflowRoutingRuleEvaluator.extractReferencedFields(sc, tr));
        Assert.assertTrue(WorkflowRoutingRuleEvaluator.extractReferencedFields(null, Json.createArrayBuilder().build()).isEmpty());
        Assert.assertEquals(0, WorkflowRoutingRuleEvaluator.mergeFormData(null, Collections.emptyList()).size());
    }

    private static JsonObject clause(String field, String op, String val) {
        return Json.createObjectBuilder()
                .add("field", field)
                .add("operator", op)
                .add("value", val)
                .build();
    }

    private static JsonObject group(String logic, JsonObject... clauses) {
        var ab = Json.createArrayBuilder();
        for (JsonObject c : clauses) {
            ab.add(c);
        }
        return Json.createObjectBuilder()
                .add("logic", logic)
                .add("clauses", ab)
                .build();
    }
}
