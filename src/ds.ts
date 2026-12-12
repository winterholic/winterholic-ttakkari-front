// 디자인 시스템 CSS 진입점. 운영 빌드에서 독립 묶음(ds)으로 떨어져 화면 CSS 보다 먼저 링크된다.
// main.tsx 에서 직접 import 하면 엔트리 CSS 에 섞여 공유 묶음 CSS 뒤에 오고, 같은 우선순위의 화면 재정의가 무시된다.
import "./vendor/ttakkari/tokens.css";
import "./vendor/ttakkari/typography.css";
import "./vendor/ttakkari/components.css";
import "./vendor/ttakkari/prose.css";
