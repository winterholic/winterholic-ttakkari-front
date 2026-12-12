import { GhApiError, ghReadme } from "../../../api/githubClient";
import { useGhQuery } from "../data";
import { useGh } from "../GithubContext";
import { GhMarkdown } from "../GhMarkdown";
import { GhErrorState, GhSkeleton } from "../state/StateView";
import { useRepo, useRepoParams } from "./useRepo";

// README 가 없거나 빈 저장소인 것은 흔하다. 오류로 보이지 않고 조용히 건너뛴다.
const SILENT = new Set(["readme_not_found", "gh_empty_repository"]);

/** 저장소 첫 화면: 코드·PR·이슈·Actions 이동은 위 탭 줄이 맡으므로 여기에는 README 만 둔다. */
export function RepoOverview() {
  const { owner, repo } = useRepoParams();
  const { account } = useGh();
  const repoQuery = useRepo(owner, repo);
  const defaultBranch = repoQuery.data?.data.default_branch;
  const readme = useGhQuery(account, ["readme", owner, repo, ""], () => ghReadme(account, owner, repo, {}));
  const readmeFile = readme.data?.data.file ?? null;
  return (
    <>
      {defaultBranch && <p className="gh-note">기본 브랜치 {defaultBranch} 기준이에요. 다른 브랜치는 코드 화면에서 바꿔요.</p>}
      {readme.isPending && <GhSkeleton kind="card" label="README 를 불러오는 중" />}
      {readme.isError && !(readme.error instanceof GhApiError && SILENT.has(readme.error.code)) && <GhErrorState compact error={readme.error} onRetry={() => void readme.refetch()} />}
      {readme.isSuccess && readmeFile && typeof readmeFile.text === "string" && (
        <section className="gh-section" aria-label="README">
          <h2 className="gh-section__title">{readmeFile.name}</h2>
          {(readmeFile.truncated || readmeFile.too_large) && <p className="gh-note">README 가 길어 앞부분만 보여 줘요.</p>}
          <GhMarkdown base={{ owner, repo, file: readmeFile.path }}>{readmeFile.text}</GhMarkdown>
        </section>
      )}
    </>
  );
}
