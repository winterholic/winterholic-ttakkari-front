import { PageHeader } from "../shell/PageHeader";
import { moreFeatures } from "../shell/features";
import { FeatureDirectory } from "../shell/FeatureDirectory";

/** 모바일 더보기는 하단 탭에 없는 기능을 검색 가능한 디렉터리로 제공한다. */
export function MorePage() {
  return (
    <div className="tk-screen">
      <PageHeader title="더보기" />
      <div className="tk-screen__body">
        <div className="tk-container tk-container--md">
          <FeatureDirectory features={moreFeatures()} label="더보기 메뉴" />
        </div>
      </div>
    </div>
  );
}
