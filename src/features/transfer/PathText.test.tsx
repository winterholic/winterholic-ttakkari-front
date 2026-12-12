import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { PathText, shortPath } from "./TransferPanel";

afterEach(cleanup);

describe("PathText", () => {
  it("글자는 원래 경로 그대로이고 줄바꿈 자리는 '/' 앞에만 둔다", () => {
    const { container } = render(<PathText path="~/ttakkari/inbox/2026-12" />);
    expect(container.textContent).toBe("~/ttakkari/inbox/2026-12");
    expect(container.querySelectorAll("wbr")).toHaveLength(3);
    expect(container.firstElementChild?.classList.contains("tk-mono")).toBe(true);
  });

  it("홈 폴더는 ~ 로 줄여 보인다", () => {
    expect(shortPath("/Users/me/docs/inbox")).toBe("~/docs/inbox");
  });
});
