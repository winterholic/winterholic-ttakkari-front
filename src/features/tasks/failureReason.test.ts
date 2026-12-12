import { expect, it } from "vitest";
import { failureReason } from "./failureReason";

it("한도·시간 초과·실행 파일 없음을 한국어 원인으로 분류하고 원문은 보조로 남긴다", () => {
  expect(failureReason("429 rate limit exceeded", 1)).toEqual({ summary: "사용량 한도에 걸렸어요", raw: "429 rate limit exceeded" });
  expect(failureReason("시간 초과: 응답을 받지 못했습니다", 1).summary).toBe("응답 시간이 초과됐어요");
  expect(failureReason("Error: spawn claude ENOENT", null).summary).toBe("실행 파일이나 경로를 찾지 못했어요");
});

it("분류 못 한 오류는 종료 코드나 일반 문구로 말한다", () => {
  expect(failureReason("something odd", 2).summary).toBe("종료 코드 2 로 실패했어요");
  expect(failureReason("something odd", null).summary).toBe("실행 중 오류가 났어요");
});

it("원문이 없으면 종료 코드를 mono 보조로 두고, 둘 다 없으면 기록 없음", () => {
  expect(failureReason(null, 2)).toEqual({ summary: "종료 코드 2 로 실패했어요", raw: "exit 2" });
  expect(failureReason("  ", null)).toEqual({ summary: "실패 이유가 기록되지 않았어요", raw: null });
});

it("긴 원문은 240자에서 자른다", () => {
  expect(failureReason("x".repeat(500), 1).raw?.length).toBe(240);
});
