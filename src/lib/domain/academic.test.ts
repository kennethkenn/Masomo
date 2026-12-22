import { describe, expect, it } from "vitest";
import {
    assessmentCategoryScores,
    weightedSubjectScore,
} from "@/lib/domain/academic";

describe("weightedSubjectScore", () => {
    const weights = [
        { key: "CAT", weight: 20 },
        { key: "MID_TERM", weight: 20 },
        { key: "END_TERM", weight: 60 },
        { key: "MOCK", weight: 0 },
    ];

    it("normalizes marks and averages exams within each assessment category", () => {
        const score = weightedSubjectScore(
            [
                { score: 15, absent: false, maxMarks: 20, examType: "CAT" },
                { score: 100, absent: false, maxMarks: 100, examType: "CAT" },
                { score: 40, absent: false, maxMarks: 50, examType: "END_TERM" },
            ],
            weights,
        );

        expect(score).toBe(81.875);
    });

    it("renormalizes over categories with valid marks and skips absent or zero-weight marks", () => {
        const score = weightedSubjectScore(
            [
                { score: 50, absent: false, maxMarks: 100, examType: "CAT" },
                { score: 90, absent: true, maxMarks: 100, examType: "MID_TERM" },
                { score: 80, absent: false, maxMarks: 100, examType: "MOCK" },
            ],
            weights,
        );

        expect(score).toBe(50);
    });

    it("returns null when no mark contributes to a configured weight", () => {
        expect(
            weightedSubjectScore(
                [{ score: null, absent: false, maxMarks: 100, examType: "CAT" }],
                weights,
            ),
        ).toBeNull();
    });

    it("returns numeric normalized averages for each weighted exam category", () => {
        const categoryScores = assessmentCategoryScores(
            [
                { score: 15, absent: false, maxMarks: 20, examType: "CAT" },
                { score: 100, absent: false, maxMarks: 100, examType: "CAT" },
                { score: 40, absent: false, maxMarks: 50, examType: "END_TERM" },
            ],
            weights,
        );

        expect(categoryScores).toEqual([
            { key: "CAT", score: 87.5 },
            { key: "END_TERM", score: 80 },
        ]);
    });

});
