package com.sismics.docs.core.util;

import com.google.common.base.Strings;

import jakarta.json.*;
import java.io.StringReader;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.*;

/**
 * Pure evaluator & validator for workflow conditional routing rules (step_condition and target_rules).
 * Supports AND/OR multi-clause groups, numeric BigDecimal comparison, DATE_RANGE/DATETIME_RANGE
 * automatic inclusive day-count calculation, string/select/checkbox/array matching, and empty checks.
 */
public final class WorkflowRoutingRuleEvaluator {
    public static final Set<String> VALID_OPERATORS = Collections.unmodifiableSet(new HashSet<>(Arrays.asList(
            "EQ", "NEQ", "GT", "GTE", "LT", "LTE", "CONTAINS", "NOT_CONTAINS", "IS_EMPTY", "IS_NOT_EMPTY"
    )));

    public static final Set<String> VALID_LOGICS = Collections.unmodifiableSet(new HashSet<>(Arrays.asList(
            "AND", "OR"
    )));

    private WorkflowRoutingRuleEvaluator() {
    }

    /**
     * Validates and normalizes a condition group JSON object ({ logic: "AND"|"OR", clauses: [...] }).
     * Returns null if group is null or has no clauses.
     */
    public static JsonObject validateAndNormalizeConditionGroup(JsonObject group) {
        if (group == null || !group.containsKey("clauses") || group.isNull("clauses")) {
            return null;
        }
        if (group.get("clauses").getValueType() != JsonValue.ValueType.ARRAY) {
            throw new IllegalArgumentException("Condition clauses must be a JSON array");
        }
        JsonArray rawClauses = group.getJsonArray("clauses");
        if (rawClauses.isEmpty()) {
            return null;
        }
        if (rawClauses.size() > 20) {
            throw new IllegalArgumentException("Condition group cannot exceed 20 clauses");
        }
        String logic = group.getString("logic", "AND").trim().toUpperCase(Locale.ROOT);
        if (!VALID_LOGICS.contains(logic)) {
            throw new IllegalArgumentException("Invalid condition logic: " + logic);
        }
        JsonArrayBuilder outClauses = Json.createArrayBuilder();
        for (int i = 0; i < rawClauses.size(); i++) {
            if (rawClauses.get(i).getValueType() != JsonValue.ValueType.OBJECT) {
                throw new IllegalArgumentException("Each condition clause must be a JSON object");
            }
            JsonObject c = rawClauses.getJsonObject(i);
            String field = c.getString("field", "").trim();
            if (field.isEmpty() || field.length() > 64) {
                throw new IllegalArgumentException("Condition clause field is required (1..64 chars)");
            }
            String op = c.getString("operator", "").trim().toUpperCase(Locale.ROOT);
            if (!VALID_OPERATORS.contains(op)) {
                throw new IllegalArgumentException("Unsupported condition operator: " + op);
            }
            String val = "";
            if (c.containsKey("value") && !c.isNull("value")) {
                JsonValue jv = c.get("value");
                if (jv.getValueType() == JsonValue.ValueType.STRING) {
                    val = ((JsonString) jv).getString().trim();
                } else {
                    val = jv.toString().trim();
                }
            }
            if (!"IS_EMPTY".equals(op) && !"IS_NOT_EMPTY".equals(op) && val.isEmpty()) {
                throw new IllegalArgumentException("Condition clause value is required for operator " + op);
            }
            if (val.length() > 200) {
                val = val.substring(0, 200);
            }
            outClauses.add(Json.createObjectBuilder()
                    .add("field", field)
                    .add("operator", op)
                    .add("value", val));
        }
        return Json.createObjectBuilder()
                .add("logic", logic)
                .add("clauses", outClauses)
                .build();
    }

    /**
     * Merges initiation form_data JSON with completed step form_data JSONs (later steps override earlier keys).
     */
    public static JsonObject mergeFormData(String initFormDataJson, List<String> completedStepFormDataJsons) {
        Map<String, JsonValue> merged = new LinkedHashMap<>();
        putJsonObjectFields(merged, initFormDataJson);
        if (completedStepFormDataJsons != null) {
            for (String stepJson : completedStepFormDataJsons) {
                putJsonObjectFields(merged, stepJson);
            }
        }
        JsonObjectBuilder b = Json.createObjectBuilder();
        for (Map.Entry<String, JsonValue> entry : merged.entrySet()) {
            b.add(entry.getKey(), entry.getValue());
        }
        return b.build();
    }

    private static void putJsonObjectFields(Map<String, JsonValue> target, String rawJson) {
        if (Strings.isNullOrEmpty(rawJson) || rawJson.trim().isEmpty()) {
            return;
        }
        try (JsonReader r = Json.createReader(new StringReader(rawJson))) {
            JsonObject obj = r.readObject();
            for (Map.Entry<String, JsonValue> e : obj.entrySet()) {
                if (e.getValue() != null && e.getValue().getValueType() != JsonValue.ValueType.NULL) {
                    target.put(e.getKey(), e.getValue());
                }
            }
        } catch (Exception ignored) {
        }
    }

    /**
     * Extracts all field keys referenced by a step_condition and/or target_rules array.
     */
    public static Set<String> extractReferencedFields(JsonObject stepCondition, JsonArray targetRules) {
        Set<String> fields = new LinkedHashSet<>();
        collectFieldsFromGroup(fields, stepCondition);
        if (targetRules != null) {
            for (int i = 0; i < targetRules.size(); i++) {
                if (targetRules.get(i).getValueType() == JsonValue.ValueType.OBJECT) {
                    JsonObject rule = targetRules.getJsonObject(i);
                    if (rule.containsKey("condition") && !rule.isNull("condition")) {
                        collectFieldsFromGroup(fields, rule.getJsonObject("condition"));
                    }
                }
            }
        }
        return fields;
    }

    private static void collectFieldsFromGroup(Set<String> out, JsonObject group) {
        if (group == null || !group.containsKey("clauses") || group.isNull("clauses")) {
            return;
        }
        JsonArray clauses = group.getJsonArray("clauses");
        for (int i = 0; i < clauses.size(); i++) {
            JsonObject c = clauses.getJsonObject(i);
            String f = c.getString("field", "").trim();
            if (!f.isEmpty()) {
                out.add(f);
            }
        }
    }

    /**
     * Evaluates a condition group against the merged form data context.
     * Null or empty condition group always evaluates to true.
     */
    public static boolean evaluateConditionGroup(JsonObject group, JsonObject mergedFormData) {
        if (group == null || !group.containsKey("clauses") || group.isNull("clauses")) {
            return true;
        }
        JsonArray clauses = group.getJsonArray("clauses");
        if (clauses.isEmpty()) {
            return true;
        }
        String logic = group.getString("logic", "AND").trim().toUpperCase(Locale.ROOT);
        boolean isOr = "OR".equals(logic);
        JsonObject data = mergedFormData != null ? mergedFormData : Json.createObjectBuilder().build();

        for (int i = 0; i < clauses.size(); i++) {
            JsonObject c = clauses.getJsonObject(i);
            boolean matched = evaluateClause(c, data);
            if (isOr && matched) {
                return true;
            }
            if (!isOr && !matched) {
                return false;
            }
        }
        return !isOr;
    }

    /**
     * Evaluates target_rules top-down and returns the first matching rule object, or null if none matched.
     */
    public static JsonObject findFirstMatchingTargetRule(JsonArray targetRules, JsonObject mergedFormData) {
        if (targetRules == null || targetRules.isEmpty()) {
            return null;
        }
        for (int i = 0; i < targetRules.size(); i++) {
            if (targetRules.get(i).getValueType() != JsonValue.ValueType.OBJECT) {
                continue;
            }
            JsonObject rule = targetRules.getJsonObject(i);
            JsonObject cond = rule.containsKey("condition") && !rule.isNull("condition")
                    ? rule.getJsonObject("condition") : null;
            if (cond != null && evaluateConditionGroup(cond, mergedFormData)) {
                return rule;
            }
        }
        return null;
    }

    private static boolean evaluateClause(JsonObject clause, JsonObject data) {
        String field = clause.getString("field", "").trim();
        String op = clause.getString("operator", "").trim().toUpperCase(Locale.ROOT);
        String rhs = clause.getString("value", "").trim();
        JsonValue lhsVal = data.containsKey(field) ? data.get(field) : null;

        boolean empty = isEmptyValue(lhsVal);
        if ("IS_EMPTY".equals(op)) {
            return empty;
        }
        if ("IS_NOT_EMPTY".equals(op)) {
            return !empty;
        }
        if (empty) {
            return "NEQ".equals(op) || "NOT_CONTAINS".equals(op);
        }

        // Array values (CHECKBOX_GROUP or TARGET_PICKER)
        if (lhsVal.getValueType() == JsonValue.ValueType.ARRAY) {
            JsonArray arr = (JsonArray) lhsVal;
            boolean contains = arrayContains(arr, rhs);
            switch (op) {
                case "CONTAINS":
                    return contains;
                case "NOT_CONTAINS":
                    return !contains;
                case "EQ":
                    return arr.size() == 1 && contains;
                case "NEQ":
                    return !(arr.size() == 1 && contains);
                default:
                    // Numeric comparison against array size if RHS is numeric (e.g. number of selected items)
                    BigDecimal rhsNum = tryParseNumber(rhs);
                    if (rhsNum != null) {
                        return compareNumbers(BigDecimal.valueOf(arr.size()), rhsNum, op);
                    }
                    return false;
            }
        }

        // Date/DateTime range object: { start: "...", end: "..." } -> inclusive day count
        if (lhsVal.getValueType() == JsonValue.ValueType.OBJECT) {
            JsonObject obj = (JsonObject) lhsVal;
            BigDecimal days = tryComputeRangeDays(obj);
            BigDecimal rhsNum = tryParseNumber(rhs);
            if (days != null && rhsNum != null) {
                return compareNumbers(days, rhsNum, op);
            }
            String text = obj.getString("start", "") + " ~ " + obj.getString("end", "");
            return compareStrings(text, rhs, op);
        }

        // Scalar values (NUMBER, TRUE, FALSE, STRING)
        String lhsStr = scalarToString(lhsVal);
        BigDecimal lhsNum = tryParseNumber(lhsStr);
        BigDecimal rhsNum = tryParseNumber(rhs);
        if (lhsNum != null && rhsNum != null && isNumericOp(op)) {
            return compareNumbers(lhsNum, rhsNum, op);
        }
        if ("GT".equals(op) || "GTE".equals(op) || "LT".equals(op) || "LTE".equals(op)) {
            // ISO date string comparison fallback (YYYY-MM-DD)
            LocalDate ld1 = tryParseDate(lhsStr);
            LocalDate ld2 = tryParseDate(rhs);
            if (ld1 != null && ld2 != null) {
                int cmp = ld1.compareTo(ld2);
                return evalCompareResult(cmp, op);
            }
            return false;
        }
        return compareStrings(lhsStr, rhs, op);
    }

    private static boolean isEmptyValue(JsonValue val) {
        if (val == null || val.getValueType() == JsonValue.ValueType.NULL) {
            return true;
        }
        if (val.getValueType() == JsonValue.ValueType.STRING) {
            return ((JsonString) val).getString().trim().isEmpty();
        }
        if (val.getValueType() == JsonValue.ValueType.ARRAY) {
            return ((JsonArray) val).isEmpty();
        }
        if (val.getValueType() == JsonValue.ValueType.OBJECT) {
            JsonObject obj = (JsonObject) val;
            if (obj.isEmpty()) {
                return true;
            }
            if (obj.containsKey("start") || obj.containsKey("end")) {
                return obj.getString("start", "").trim().isEmpty() && obj.getString("end", "").trim().isEmpty();
            }
        }
        return false;
    }

    private static boolean arrayContains(JsonArray arr, String rhs) {
        String rhsLower = rhs.toLowerCase(Locale.ROOT);
        for (int i = 0; i < arr.size(); i++) {
            JsonValue item = arr.get(i);
            if (item.getValueType() == JsonValue.ValueType.STRING) {
                if (((JsonString) item).getString().trim().toLowerCase(Locale.ROOT).equals(rhsLower)) {
                    return true;
                }
            } else if (item.getValueType() == JsonValue.ValueType.OBJECT) {
                JsonObject obj = (JsonObject) item;
                String name = obj.getString("name", "").trim().toLowerCase(Locale.ROOT);
                String type = obj.getString("type", "").trim().toLowerCase(Locale.ROOT);
                if (name.equals(rhsLower) || (type + ":" + name).equals(rhsLower)) {
                    return true;
                }
            }
        }
        return false;
    }

    private static String scalarToString(JsonValue val) {
        if (val.getValueType() == JsonValue.ValueType.STRING) {
            return ((JsonString) val).getString().trim();
        }
        if (val.getValueType() == JsonValue.ValueType.TRUE) {
            return "true";
        }
        if (val.getValueType() == JsonValue.ValueType.FALSE) {
            return "false";
        }
        return val.toString().trim();
    }

    private static boolean isNumericOp(String op) {
        return "EQ".equals(op) || "NEQ".equals(op) || "GT".equals(op) || "GTE".equals(op)
                || "LT".equals(op) || "LTE".equals(op);
    }

    private static BigDecimal tryParseNumber(String s) {
        if (Strings.isNullOrEmpty(s)) {
            return null;
        }
        try {
            return new BigDecimal(s.trim().replace(",", ""));
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static LocalDate tryParseDate(String s) {
        if (Strings.isNullOrEmpty(s)) {
            return null;
        }
        String t = s.trim();
        try {
            if (t.length() >= 16 && t.contains("T")) {
                return LocalDateTime.parse(t.substring(0, 16)).toLocalDate();
            }
            if (t.length() >= 10) {
                return LocalDate.parse(t.substring(0, 10));
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    private static BigDecimal tryComputeRangeDays(JsonObject obj) {
        String start = obj.getString("start", "").trim();
        String end = obj.getString("end", "").trim();
        LocalDate s = tryParseDate(start);
        LocalDate e = tryParseDate(end);
        if (s == null || e == null) {
            return null;
        }
        long days = ChronoUnit.DAYS.between(s, e) + 1;
        return BigDecimal.valueOf(days);
    }

    private static boolean compareNumbers(BigDecimal lhs, BigDecimal rhs, String op) {
        return evalCompareResult(lhs.compareTo(rhs), op);
    }

    private static boolean evalCompareResult(int cmp, String op) {
        switch (op) {
            case "EQ":
                return cmp == 0;
            case "NEQ":
                return cmp != 0;
            case "GT":
                return cmp > 0;
            case "GTE":
                return cmp >= 0;
            case "LT":
                return cmp < 0;
            case "LTE":
                return cmp <= 0;
            default:
                return false;
        }
    }

    private static boolean compareStrings(String lhs, String rhs, String op) {
        String l = lhs == null ? "" : lhs.trim().toLowerCase(Locale.ROOT);
        String r = rhs == null ? "" : rhs.trim().toLowerCase(Locale.ROOT);
        switch (op) {
            case "EQ":
                return l.equals(r);
            case "NEQ":
                return !l.equals(r);
            case "CONTAINS":
                return l.contains(r);
            case "NOT_CONTAINS":
                return !l.contains(r);
            default:
                return false;
        }
    }
}
