package com.sismics.docs.core.util.plugin.openproject;

import org.junit.Assert;
import org.junit.Test;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.List;

/**
 * Unit tests for {@link PerennialCalendarGenerator}.
 */
public class TestPerennialCalendarGenerator {

    @Test
    public void testCurrentPeriodForWeek2Of2026() {
        // 2026-01-07 is Wednesday of ISO Week 2
        LocalDate ref = LocalDate.of(2026, 1, 7);

        PerennialCalendarGenerator.GeneratedTask weekly = PerennialCalendarGenerator.generateCurrentPeriod("WEEKLY", "", "", ref);
        Assert.assertEquals("2026-W02", weekly.getSubject());
        Assert.assertEquals(LocalDate.of(2026, 1, 5), weekly.getStartDate());
        Assert.assertEquals(DayOfWeek.MONDAY, weekly.getStartDate().getDayOfWeek());
        Assert.assertEquals(LocalDate.of(2026, 1, 10), weekly.getDueDate());
        Assert.assertEquals(DayOfWeek.SATURDAY, weekly.getDueDate().getDayOfWeek());
        Assert.assertEquals("", weekly.getDescription());
        Assert.assertEquals("2026-W", PerennialCalendarGenerator.subjectPrefix(2026, "WEEKLY"));
        Assert.assertEquals("2026-M", PerennialCalendarGenerator.subjectPrefix(2026, "MONTHLY"));
        Assert.assertEquals("2026-Q", PerennialCalendarGenerator.subjectPrefix(2026, "QUARTERLY"));
        Assert.assertEquals("Y2026", PerennialCalendarGenerator.subjectPrefix(2026, "YEARLY"));
        Assert.assertEquals("2026 年度例行清單看板", PerennialCalendarGenerator.formatYearlyBoardName("年度例行清單看板", 2026));
        Assert.assertEquals("2027年 例行看板", PerennialCalendarGenerator.formatYearlyBoardName("{year}年 例行看板", 2027));

        PerennialCalendarGenerator.GeneratedTask monthly = PerennialCalendarGenerator.generateCurrentPeriod("MONTHLY", "備份檢查", "", ref);
        Assert.assertEquals("2026-M01 備份檢查", monthly.getSubject());
        Assert.assertEquals(LocalDate.of(2026, 1, 1), monthly.getStartDate());
        Assert.assertEquals(LocalDate.of(2026, 1, 31), monthly.getDueDate());

        PerennialCalendarGenerator.GeneratedTask quarterly = PerennialCalendarGenerator.generateCurrentPeriod("QUARTERLY", "", "", ref);
        Assert.assertEquals("2026-Q01", quarterly.getSubject());
        Assert.assertEquals(LocalDate.of(2026, 1, 1), quarterly.getStartDate());
        Assert.assertEquals(LocalDate.of(2026, 3, 31), quarterly.getDueDate());

        PerennialCalendarGenerator.GeneratedTask yearly = PerennialCalendarGenerator.generateCurrentPeriod("YEARLY", "", "", ref);
        Assert.assertEquals("Y2026", yearly.getSubject());
        Assert.assertEquals(LocalDate.of(2026, 1, 1), yearly.getStartDate());
        Assert.assertEquals(LocalDate.of(2026, 12, 31), yearly.getDueDate());
    }

    @Test
    public void testIso53WeeksAndLeapYear() {
        // 2026 has 53 ISO weeks
        List<PerennialCalendarGenerator.GeneratedTask> w2026 = PerennialCalendarGenerator.generateFullYear("WEEKLY", "", "", 2026);
        Assert.assertEquals(53, w2026.size());
        Assert.assertEquals("2026-W01", w2026.get(0).getSubject());
        Assert.assertEquals("2026-W53", w2026.get(52).getSubject());
        for (PerennialCalendarGenerator.GeneratedTask t : w2026) {
            Assert.assertEquals(DayOfWeek.MONDAY, t.getStartDate().getDayOfWeek());
            Assert.assertEquals(DayOfWeek.SATURDAY, t.getDueDate().getDayOfWeek());
        }

        // 2028 is a leap year (Feb has 29 days)
        List<PerennialCalendarGenerator.GeneratedTask> m2028 = PerennialCalendarGenerator.generateFullYear("MONTHLY", "", "", 2028);
        Assert.assertEquals(12, m2028.size());
        Assert.assertEquals(LocalDate.of(2028, 2, 29), m2028.get(1).getDueDate());
    }
}
