import { useEffect, useRef, useState } from "react";
import type { ArtifactOut } from "../../api/types";
import { Icon, KIND_GLYPH } from "../../ui/Icon";
import type { IconName } from "../../ui/Icon";
import { useBlobUrl } from "./hooks";

/** 목록 썸네일은 원본 이미지를 그대로 받는다(축소본 API 가 없다). 큰 파일까지 받으면 목록이 느려져 상한을 둔다. */
const THUMB_MAX_BYTES = 3_000_000;

/** 화면에 들어왔을 때만 true. 한 번 들어오면 계속 true 라 스크롤로 다시 받지 않는다. IntersectionObserver 가 없으면 받지 않는다. */
function useSeen(ref: React.RefObject<Element | null>): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setSeen(true);
        io.disconnect();
      }
    }, { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, seen]);
  return seen;
}

/** 결과물 한 줄의 앞 타일. 실제 이미지만 썸네일이고, 문서·영상·표는 종류 아이콘이다(영상은 정지 화면을 받을 경로가 없다). */
export function ArtifactGlyph({ a }: { a: Pick<ArtifactOut, "id" | "kind" | "export_policy" | "size_bytes"> }) {
  const g = KIND_GLYPH[a.kind] ?? KIND_GLYPH.other;
  const icon: IconName = a.kind === "html" ? "globe" : g.icon;
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useSeen(ref);
  const wantThumb = a.kind === "image" && a.export_policy === "allow" && a.size_bytes <= THUMB_MAX_BYTES;
  const { url } = useBlobUrl(a.id, "original", wantThumb && seen);
  // 받은 바이트가 이미지가 아니면(손상·형식 불일치) 깨진 그림 대신 종류 아이콘으로 돌린다.
  const [broken, setBroken] = useState<string | null>(null);
  const shown = url && broken !== url ? url : null;
  return (
    <span ref={ref} className="tk-glyph artifact-glyph" data-type={g.type} data-thumb={shown ? "" : undefined}>
      {shown ? <img src={shown} alt="" decoding="async" draggable={false} onError={() => setBroken(shown)} /> : <Icon name={icon} />}
    </span>
  );
}
