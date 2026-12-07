package com.sismics.docs.core.util.plugin.openproject;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.IsoFields;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Perennial calendar generator for OpenProject routine task schedules.
 * No workday/holiday shifting:
 * <ul>
 *   <li>WEEKLY: ISO W01..W52/W53, Monday through Saturday</li>
 *   <li>MONTHLY: M01..M12, 1st through end of month (28/29/30/31)</li>
 *   <li>QUARTERLY: Q01..Q04, 1st of quarter through last day of quarter</li>
 *   <li>YEARLY: Y{year}, Jan 1 through Dec 31</li>
 * </ul>
 */
public final class PerennialCalendarGenerator {
    public static final String PERIOD_WEEKLY = "WEEKLY";
    public static final String PERIOD_MONTHLY = "MONTHLY";
    public static final String PERIOD_QUARTERLY = "QUARTERLY";
    public static final String PERIOD_YEARLY = "YEARLY";
    public static final String PERIOD_CUSTOM = "CUSTOM";

    public static final String MARKER_PREFIX = "[OP-SCHED:";

    private PerennialCalendarGenerator() {
    }

    public static final class GeneratedTask {
        private final String periodType;
        private final String periodCode;
        private final String subject;
        private final String description;
        private final LocalDate startDate;
        private final LocalDate dueDate;
        private final String marker;

        public GeneratedTask(String periodType, String periodCode, String subject, String description,
                             LocalDate startDate, LocalDate dueDate, String marker) {
            this.periodType = periodType;
            this.periodCode = periodCode;
            this.subject = subject;
            this.description = description;
            this.startDate = startDate;
            this.dueDate = dueDate;
            this.marker = marker;
        }

        public String getPeriodType() { return periodType; }
        public String getPeriodCode() { return periodCode; }
        public String getSubject() { return subject; }
        public String getDescription() { return description; }
        public LocalDate getStartDate() { return startDate; }
        public LocalDate getDueDate() { return dueDate; }
        public String getMarker() { return marker; }
    }

    public static String periodMarker(String periodType) {
        String norm = normalizePeriodType(periodType);
        return MARKER_PREFIX + norm + "]";
    }

    /**
     * Year-scoped board filter marker, e.g. {@code [OP-SCHED:2026:WEEKLY]}, so each yearly board
     * displays only open tasks belonging to that calendar year.
     */
    public static String periodMarker(int year, String periodType) {
        String norm = normalizePeriodType(periodType);
        return MARKER_PREFIX + year + ":" + norm + "]";
    }

    /**
     * Subject prefix used by native OpenProject Board column filters ({@code subject ~ prefix}),
     * keeping work package descriptions completely clean without hidden markers.
     */
    public static String subjectPrefix(int year, String periodType) {
        String norm = normalizePeriodType(periodType);
        switch (norm) {
            case PERIOD_WEEKLY:
                return year + "-W";
            case PERIOD_MONTHLY:
                return year + "-M";
            case PERIOD_QUARTERLY:
                return year + "-Q";
            case PERIOD_YEARLY:
            default:
                return "Y" + year;
        }
    }

    /**
     * Formats the native OpenProject Board name with a 4-digit year prefix (or replaces {@code {year}}
     * if present in the configured base board name).
     */
    public static String formatYearlyBoardName(String baseBoardName, int year) {
        String base = (baseBoardName == null || baseBoardName.trim().isEmpty())
                ? "年度例行清單看板" : baseBoardName.trim();
        String y = String.valueOf(year);
        if (base.contains("{year}")) {
            return base.replace("{year}", y);
        }
        if (base.contains(y)) {
            return base;
        }
        return y + " " + base;
    }

    public static String normalizePeriodType(String periodType) {
        if (periodType == null) {
            return PERIOD_WEEKLY;
        }
        String u = periodType.trim().toUpperCase(Locale.ROOT);
        switch (u) {
            case PERIOD_WEEKLY:
            case "WEEK":
            case "W":
                return PERIOD_WEEKLY;
            case PERIOD_MONTHLY:
            case "MONTH":
            case "M":
                return PERIOD_MONTHLY;
            case PERIOD_QUARTERLY:
            case "QUARTER":
            case "Q":
                return PERIOD_QUARTERLY;
            case PERIOD_YEARLY:
            case "YEAR":
            case "Y":
                return PERIOD_YEARLY;
            case PERIOD_CUSTOM:
                return PERIOD_CUSTOM;
            default:
                return PERIOD_WEEKLY;
        }
    }

    /**
     * Generates the single current-period task for {@code today} given a template's period type,
     * optional custom title suffix, and optional description.
     */
    public static GeneratedTask generateCurrentPeriod(String periodType, String customName,
                                                      String customDescription, LocalDate today) {
        String norm = normalizePeriodType(periodType);
        LocalDate ref = today != null ? today : LocalDate.now();
        String code;
        LocalDate start;
        LocalDate due;

        switch (norm) {
            case PERIOD_WEEKLY: {
                int weekYear = ref.get(IsoFields.WEEK_BASED_YEAR);
                int week = ref.get(IsoFields.WEEK_OF_WEEK_BASED_YEAR);
                code = String.format(Locale.ROOT, "%d-W%02d", weekYear, week);
                start = ref.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
                due = start.plusDays(5); // Monday to Saturday
                break;
            }
            case PERIOD_MONTHLY: {
                int month = ref.getMonthValue();
                code = String.format(Locale.ROOT, "%d-M%02d", ref.getYear(), month);
                YearMonth ym = YearMonth.of(ref.getYear(), month);
                start = ym.atDay(1);
                due = ym.atEndOfMonth();
                break;
            }
            case PERIOD_QUARTERLY: {
                int quarter = ((ref.getMonthValue() - 1) / 3) + 1;
                code = String.format(Locale.ROOT, "%d-Q%02d", ref.getYear(), quarter);
                int startMonth = (quarter - 1) * 3 + 1;
                int endMonth = startMonth + 2;
                start = LocalDate.of(ref.getYear(), startMonth, 1);
                due = YearMonth.of(ref.getYear(), endMonth).atEndOfMonth();
                break;
            }
            case PERIOD_YEARLY:
            default: {
                int year = ref.getYear();
                code = "Y" + year;
                start = LocalDate.of(year, 1, 1);
                due = LocalDate.of(year, 12, 31);
                norm = PERIOD_YEARLY;
                break;
            }
        }

        String trimmedName = customName == null ? "" : customName.trim();
        String subject = trimmedName.isEmpty() ? code : (code + " " + trimmedName);
        String prefix = subjectPrefix(ref.getYear(), norm);
        String desc = customDescription == null ? "" : customDescription.trim();
        return new GeneratedTask(norm, code, subject, desc, start, due, prefix);
    }

    /**
     * Generates all tasks for an entire year (used for calendar verification and tests).
     * Weekly expands to actual ISO weeks (52 or 53).
     */
    public static List<GeneratedTask> generateFullYear(String periodType, String customName,
                                                       String customDescription, int year) {
        String norm = normalizePeriodType(periodType);
        List<GeneratedTask> out = new ArrayList<>();
        String trimmedName = customName == null ? "" : customName.trim();
        String marker = subjectPrefix(year, norm);
        String desc = customDescription == null ? "" : customDescription.trim();

        switch (norm) {
            case PERIOD_WEEKLY: {
                int totalWeeks = isoWeeksInYear(year);
                // ISO week 1 always contains Jan 4
                LocalDate jan4 = LocalDate.of(year, 1, 4);
                LocalDate week1Monday = jan4.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
                for (int w = 1; w <= totalWeeks; w++) {
                    LocalDate start = week1Monday.plusWeeks(w - 1L);
                    LocalDate due = start.plusDays(5); // Monday to Saturday
                    String code = String.format(Locale.ROOT, "%d-W%02d", year, w);
                    String subject = trimmedName.isEmpty() ? code : (code + " " + trimmedName);
                    out.add(new GeneratedTask(PERIOD_WEEKLY, code, subject, desc, start, due, marker));
                }
                break;
            }
            case PERIOD_MONTHLY: {
                for (int m = 1; m <= 12; m++) {
                    YearMonth ym = YearMonth.of(year, m);
                    String code = String.format(Locale.ROOT, "%d-M%02d", year, m);
                    String subject = trimmedName.isEmpty() ? code : (code + " " + trimmedName);
                    out.add(new GeneratedTask(PERIOD_MONTHLY, code, subject, desc, ym.atDay(1), ym.atEndOfMonth(), marker));
                }
                break;
            }
            case PERIOD_QUARTERLY: {
                for (int q = 1; q <= 4; q++) {
                    int sm = (q - 1) * 3 + 1;
                    int em = sm + 2;
                    String code = String.format(Locale.ROOT, "%d-Q%02d", year, q);
                    String subject = trimmedName.isEmpty() ? code : (code + " " + trimmedName);
                    out.add(new GeneratedTask(PERIOD_QUARTERLY, code, subject, desc,
                            LocalDate.of(year, sm, 1), YearMonth.of(year, em).atEndOfMonth(), marker));
                }
                break;
            }
            case PERIOD_YEARLY:
            default: {
                String code = "Y" + year;
                String subject = trimmedName.isEmpty() ? code : (code + " " + trimmedName);
                out.add(new GeneratedTask(PERIOD_YEARLY, code, subject, desc,
                        LocalDate.of(year, 1, 1), LocalDate.of(year, 12, 31), marker));
                break;
            }
        }
        return out;
    }

    public static int isoWeeksInYear(int year) {
        // Dec 28 is always in the last ISO week of its year
        return LocalDate.of(year, 12, 28).get(IsoFields.WEEK_OF_WEEK_BASED_YEAR);
    }

    public static String buildDescriptionWithMarker(String customDescription, String marker) {
        String d = customDescription == null ? "" : customDescription.trim();
        if (d.isEmpty()) {
            return marker;
        }
        if (d.contains(marker)) {
            return d;
        }
        return d + "\n\n" + marker;
    }
}
